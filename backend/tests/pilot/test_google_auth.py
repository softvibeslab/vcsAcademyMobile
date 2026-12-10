import os
import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend.app import persistence
from backend.app.pilot import bootstrap, db, google_auth
from backend.app.pilot.app import app

CLIENT_ID = "test-web-client.apps.googleusercontent.com"
TOKEN = "header.payload.signature-of-a-simulated-google-id-token"


class GoogleAuthTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {"VCSA_DB_PATH": self.tmp.name + "/pilot.sqlite", "PILOT_ORIGIN": "http://testserver",
                                           "PILOT_SECURE_COOKIE": "false", "GOOGLE_CLIENT_ID": CLIENT_ID})
        self.env.start()
        bootstrap.initialize()
        with db.transaction() as conn:
            conn.execute("INSERT INTO pilot_organizations(id,slug,name,app_name,welcome_title_en,created_at,updated_at) VALUES ('org','org','Academy','Academy','Welcome',?,?)", (db.now(), db.now()))
            for uid, email, temporary in (("rep", "rep@gmail.com", 0), ("new", "new.rep@gmail.com", 1)):
                conn.execute("INSERT INTO users(id,email,display_name,password_hash,created_at,updated_at,organization_id,pilot_role,must_change_password,password_expires_at) VALUES (?,?,?,?,?,?,'org','representative',?,?)",
                             (uid, email, uid, persistence.hash_password("TestPassword123!"), db.now(), db.now(), temporary, time.time() + 1000 if temporary else None))
                conn.execute("INSERT INTO pilot_allowed_emails(id,organization_id,email_normalized,role,user_id,created_at,updated_at) VALUES (?,?,?,'representative',?,?,?)",
                             ("allow-" + uid, "org", email, uid, db.now(), db.now()))
        self.claims = {}
        self.fetch = patch.object(google_auth, "fetch_claims", side_effect=lambda credential: dict(self.claims))
        self.fetch.start()
        self.client = TestClient(app, headers={"Origin": "http://testserver"})

    def tearDown(self):
        self.client.close()
        self.fetch.stop()
        self.env.stop()
        self.tmp.cleanup()

    def nonce(self):
        response = self.client.get("/api/auth/google/nonce")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["data"]["nonce"]

    def sign_in(self, email="rep@gmail.com", sub="google-sub-rep", **overrides):
        nonce = overrides.pop("nonce", None) or self.nonce()
        self.claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": sub, "email": email,
                       "email_verified": True, "exp": time.time() + 600, "nonce": nonce} | overrides
        return self.client.post("/api/auth/google", json={"credential": TOKEN, "nonce": nonce}), nonce

    def test_config_exposes_only_public_client_id(self):
        self.assertEqual(self.client.get("/api/auth/config").json()["data"], {"googleClientId": CLIENT_ID})
        with patch.dict(os.environ, {"GOOGLE_CLIENT_ID": ""}):
            self.assertEqual(self.client.get("/api/auth/config").json()["data"], {"googleClientId": None})
            self.assertEqual(self.client.get("/api/auth/google/nonce").status_code, 404)
            self.assertEqual(self.client.post("/api/auth/google", json={"credential": TOKEN, "nonce": "x" * 32}).status_code, 404)

    def test_valid_token_issues_session_cookie_and_links_sub(self):
        response, _ = self.sign_in()
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()["data"]
        self.assertEqual(data["user"]["email"], "rep@gmail.com")
        self.assertIn("csrf_token", data)
        self.assertNotIn("token", data)
        self.assertIn("httponly", response.headers["set-cookie"].lower())
        self.assertEqual(self.client.get("/api/mobile/me").status_code, 200)
        # CSRF still applies to writes made with the Google session.
        self.assertEqual(self.client.patch("/api/pilot/me/preferences", json={"locale": "es"}).status_code, 403)
        with db.read() as conn:
            link = conn.execute("SELECT user_id,email_at_link FROM pilot_identities WHERE provider='google' AND subject='google-sub-rep'").fetchone()
            actions = [r[0] for r in conn.execute("SELECT action FROM pilot_audit")]
        self.assertEqual(tuple(link), ("rep", "rep@gmail.com"))
        self.assertIn("login_google", actions)
        # Later logins follow the sub even if the Google address changes.
        again, _ = self.sign_in(email="renamed@gmail.com")
        self.assertEqual(again.status_code, 200, again.text)
        self.assertEqual(again.json()["data"]["user"]["id"], "rep")

    def test_wrong_audience_is_rejected(self):
        response, _ = self.sign_in(aud="someone-else.apps.googleusercontent.com")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"]["code"], "google_token_invalid")
        self.assertNotIn("set-cookie", response.headers)

    def test_other_claim_failures_are_rejected(self):
        for overrides in ({"iss": "https://evil.example"}, {"email_verified": False}, {"exp": time.time() - 5},
                          {"email": "rep@example.com"}, {"nonce": "a-different-nonce-value-0000"}):
            response, _ = self.sign_in(**{k: v for k, v in overrides.items() if k != "nonce"}) if "nonce" not in overrides else self._mismatched_nonce()
            self.assertEqual(response.status_code, 401, overrides)
            self.assertEqual(response.json()["error"]["code"], "google_token_invalid", overrides)
        with patch.object(google_auth, "fetch_claims", side_effect=ValueError("bad signature")):
            nonce = self.nonce()
            response = self.client.post("/api/auth/google", json={"credential": TOKEN, "nonce": nonce})
        self.assertEqual(response.status_code, 401)

    def _mismatched_nonce(self):
        nonce = self.nonce()
        self.claims = {"iss": "accounts.google.com", "aud": CLIENT_ID, "sub": "s", "email": "rep@gmail.com",
                       "email_verified": True, "exp": time.time() + 600, "nonce": "a-different-nonce-value-0000"}
        return self.client.post("/api/auth/google", json={"credential": TOKEN, "nonce": nonce}), nonce

    def test_workspace_account_with_hd_is_accepted(self):
        with db.transaction() as conn:
            conn.execute("UPDATE users SET email='rep@softvibes.pro' WHERE id='rep'")
            conn.execute("UPDATE pilot_allowed_emails SET email_normalized='rep@softvibes.pro' WHERE user_id='rep'")
        response, _ = self.sign_in(email="rep@softvibes.pro", hd="softvibes.pro")
        self.assertEqual(response.status_code, 200, response.text)

    def test_email_not_on_allowlist_is_rejected(self):
        response, _ = self.sign_in(email="stranger@gmail.com", sub="google-sub-stranger")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"]["code"], "access_not_available")
        with db.transaction() as conn:
            conn.execute("UPDATE pilot_allowed_emails SET status='revoked' WHERE user_id='rep'")
        revoked, _ = self.sign_in()
        self.assertEqual(revoked.json()["error"]["code"], "access_not_available")
        with db.read() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM pilot_identities").fetchone()[0], 0)

    def test_nonce_cannot_be_reused(self):
        first, nonce = self.sign_in()
        self.assertEqual(first.status_code, 200, first.text)
        replay, _ = self.sign_in(nonce=nonce)
        self.assertEqual(replay.status_code, 401)
        self.assertEqual(replay.json()["error"]["code"], "google_token_invalid")
        unknown = self.client.post("/api/auth/google", json={"credential": TOKEN, "nonce": "n" * 43})
        self.assertEqual(unknown.status_code, 401)

    def test_temporary_account_is_activated(self):
        with db.transaction() as conn:
            conn.execute("UPDATE users SET password_expires_at=? WHERE id='new'", (time.time() - 10,))  # already expired
        response, _ = self.sign_in(email="new.rep@gmail.com", sub="google-sub-new")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertFalse(response.json()["data"]["must_change_password"])
        self.assertEqual(self.client.get("/api/pilot/lessons").status_code, 200)
        with db.read() as conn:
            row = conn.execute("SELECT must_change_password,password_expires_at FROM users WHERE id='new'").fetchone()
            actions = [r[0] for r in conn.execute("SELECT action FROM pilot_audit")]
        self.assertEqual(tuple(row), (0, None))
        self.assertIn("account_activated_google", actions)
        # The temporary password no longer works.
        old = self.client.post("/api/auth/login", json={"email": "new.rep@gmail.com", "password": "TestPassword123!"})
        self.assertEqual(old.status_code, 401)

    def test_account_bound_to_another_google_account_is_refused(self):
        self.assertEqual(self.sign_in()[0].status_code, 200)
        other, _ = self.sign_in(sub="google-sub-intruder")
        self.assertEqual(other.status_code, 401)
        self.assertEqual(other.json()["error"]["code"], "access_not_available")

    def test_foreign_origin_is_rejected(self):
        nonce = self.nonce()
        response = self.client.post("/api/auth/google", json={"credential": TOKEN, "nonce": nonce}, headers={"Origin": "https://evil.example"})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "origin_not_allowed")

    def test_failures_count_towards_rate_limit(self):
        with db.transaction() as conn:
            scope = google_auth.fingerprint("ip:testclient")
            for _ in range(google_auth.MAX_FAILURES_PER_IP):
                conn.execute("INSERT INTO pilot_login_failures VALUES (?,?)", (scope, time.time()))
        response, _ = self.sign_in()
        self.assertEqual(response.status_code, 429)

    def test_password_login_is_unchanged(self):
        response = self.client.post("/api/auth/login", json={"email": "rep@gmail.com", "password": "TestPassword123!"})
        self.assertEqual(response.status_code, 200, response.text)


class RealSignatureTests(unittest.TestCase):
    """Runs the real google-auth verification against a locally generated key (no network)."""

    @classmethod
    def setUpClass(cls):
        import datetime
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.x509.oid import NameOID
        from google.auth import crypt

        def make():
            key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
            name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "test-signer")])
            now = datetime.datetime.now(datetime.timezone.utc)
            cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
                    .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(days=1))
                    .not_valid_after(now + datetime.timedelta(days=1)).sign(key, hashes.SHA256()))
            pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
            return crypt.RSASigner.from_string(pem, key_id="kid-1"), cert.public_bytes(serialization.Encoding.PEM)

        cls.signer, cls.cert = make()
        cls.foreign_signer, _ = make()

    def token(self, signer=None, **overrides):
        from google.auth import jwt
        now = int(time.time())
        claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "s-1", "email": "rep@gmail.com",
                  "email_verified": True, "iat": now, "exp": now + 600, "nonce": "n" * 43} | overrides
        return jwt.encode(signer or self.signer, claims).decode()

    def verify(self, token):
        with patch.dict(os.environ, {"GOOGLE_CLIENT_ID": CLIENT_ID}), \
             patch("google.oauth2.id_token._fetch_certs", return_value={"kid-1": self.cert}):
            return google_auth.verify_identity(token, "n" * 43)

    def test_genuine_signature_passes(self):
        self.assertEqual(self.verify(self.token()), {"sub": "s-1", "email": "rep@gmail.com"})

    def test_forged_signature_expired_and_bad_issuer_fail(self):
        now = int(time.time())
        for token in (self.token(signer=self.foreign_signer), self.token(iat=now - 7200, exp=now - 3600),
                      self.token(iss="https://evil.example"), self.token(aud="other-client")):
            with self.assertRaises(google_auth.InvalidGoogleToken):
                self.verify(token)


if __name__ == "__main__":
    unittest.main()
