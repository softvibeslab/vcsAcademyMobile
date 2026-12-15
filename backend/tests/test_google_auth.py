"""Acceso con Google en V1 (B): mismo diseño que A, más alta de cuentas nuevas."""
import os
from pathlib import Path
import secrets
import sys
import tempfile
import time
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
TEMP = tempfile.TemporaryDirectory()
os.environ["VCSA_DB_PATH"] = str(Path(TEMP.name) / "academy.sqlite3")
os.environ["VCSA_SMART_AGENT_PROVIDER"] = "local"
from fastapi.testclient import TestClient
from backend.app import access, course_cms, google_auth, persistence
from backend.app.main import app

CLIENT_ID = "test-client.apps.googleusercontent.com"


class GoogleAuthB(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.password = secrets.token_urlsafe(16)
        cls.original_fetch = google_auth.fetch_claims

    @classmethod
    def tearDownClass(cls):
        google_auth.fetch_claims = cls.original_fetch
        os.environ.pop("GOOGLE_CLIENT_ID", None)

    def setUp(self):
        os.environ["GOOGLE_CLIENT_ID"] = CLIENT_ID + ",ios-client.apps.googleusercontent.com"
        access.limiter.hits.clear()
        google_auth.nonce_limiter.hits.clear()
        with persistence.connect() as db:
            db.execute("DELETE FROM auth_google_failures")
        self.claims = {}
        google_auth.fetch_claims = lambda credential: dict(self.claims)

    def nonce(self):
        response = self.client.get("/api/auth/google/nonce")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["data"]["nonce"]

    def google(self, sub, email, nonce=None, claims=None, accept=True, name="Ana Google"):
        nonce = nonce or self.nonce()
        self.claims = {"aud": CLIENT_ID, "iss": "https://accounts.google.com", "exp": time.time() + 600, "email_verified": True,
                       "email": email, "sub": sub, "nonce": nonce, "name": name, **(claims or {})}
        return self.client.post("/api/auth/google", json={"credential": "x" * 40, "nonce": nonce, "accept_privacy": accept})

    def register(self, email):
        response = self.client.post("/api/auth/register", json={"display_name": "Reg", "email": email, "password": self.password, "accept_privacy": True})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["data"]["user"]

    def test_disabled_without_client_id(self):
        os.environ.pop("GOOGLE_CLIENT_ID")
        self.assertIsNone(self.client.get("/api/auth/config").json()["data"]["googleClientId"])
        self.assertEqual(self.client.get("/api/auth/google/nonce").status_code, 404)
        response = self.client.post("/api/auth/google", json={"credential": "x" * 40, "nonce": "n" * 32})
        self.assertEqual(response.status_code, 404)

    def test_config_publishes_first_client_id(self):
        self.assertEqual(self.client.get("/api/auth/config").json()["data"]["googleClientId"], CLIENT_ID)

    def test_creates_new_account_like_open_registration(self):
        refused = self.google("sub-new-1", "nueva@gmail.com", accept=False)
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(refused.json()["detail"]["code"], "privacy_consent_required")
        self.assertIsNone(persistence.get_user_by_email("nueva@gmail.com"))
        response = self.google("sub-new-1", "nueva@gmail.com")
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()["data"]
        self.assertTrue(data["created"])
        self.assertEqual(data["user"]["roles"], ["sales_rep"])
        self.assertEqual(data["user"]["plan"], "gratis")
        self.assertEqual(data["user"]["display_name"], "Ana Google")
        me = self.client.get("/api/mobile/me", headers={"Authorization": "Bearer " + data["token"]})
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["data"]["user"]["email"], "nueva@gmail.com")
        again = self.google("sub-new-1", "nueva@gmail.com", accept=False).json()["data"]
        self.assertFalse(again["created"])
        self.assertFalse(again["linked"])
        self.assertEqual(again["user"]["id"], data["user"]["id"])

    def test_links_existing_account_and_identifies_by_sub(self):
        user = self.register("existente@gmail.com")
        data = self.google("sub-link-1", "existente@gmail.com", accept=False).json()["data"]
        self.assertEqual((data["user"]["id"], data["created"], data["linked"]), (user["id"], False, True))
        # El correo de Google cambia, pero el sub sigue apuntando a la misma cuenta.
        moved = self.google("sub-link-1", "otro-correo@gmail.com").json()["data"]
        self.assertEqual(moved["user"]["id"], user["id"])
        self.assertIsNone(persistence.get_user_by_email("otro-correo@gmail.com"))
        # Otra cuenta de Google con el mismo correo no se puede ligar.
        self.assertEqual(self.google("sub-link-2", "existente@gmail.com").status_code, 403)
        # La contraseña sigue funcionando.
        login = self.client.post("/api/auth/login", json={"email": "existente@gmail.com", "password": self.password})
        self.assertEqual(login.status_code, 200)

    def test_nonce_is_single_use_and_must_exist(self):
        nonce = self.nonce()
        self.assertEqual(self.google("sub-nonce", "nonce@gmail.com", nonce=nonce).status_code, 200)
        self.assertEqual(self.google("sub-nonce", "nonce@gmail.com", nonce=nonce).status_code, 401)
        self.assertEqual(self.google("sub-nonce", "nonce@gmail.com", nonce="z" * 40).status_code, 401)

    def test_rejects_invalid_claims(self):
        cases = [
            {"aud": "otro.apps.googleusercontent.com"},
            {"iss": "https://evil.example"},
            {"exp": time.time() - 5},
            {"email_verified": False},
            {"email": "persona@empresa.com"},
            {"nonce": "otro-nonce-distinto-123"},
            {"sub": ""},
        ]
        for index, override in enumerate(cases):
            with self.subTest(override=override):
                response = self.google(f"sub-bad-{index}", f"malo{index}@gmail.com", claims=override)
                self.assertEqual(response.status_code, 401, response.text)
                self.assertEqual(response.json()["detail"]["code"], "google_token_invalid")
        def broken(credential):
            raise ValueError("bad signature")
        google_auth.fetch_claims = broken
        self.assertEqual(self.client.post("/api/auth/google", json={"credential": "x" * 40, "nonce": self.nonce()}).status_code, 401)

    def test_workspace_domain_with_hd_is_accepted(self):
        response = self.google("sub-hd", "asesor@empresa.com", claims={"hd": "empresa.com"})
        self.assertEqual(response.status_code, 200, response.text)

    def test_blocks_cms_demo_and_inactive_accounts(self):
        editor = self.register("editor-google@gmail.com")
        course_cms.provision_account(editor["id"], role="editor")
        self.assertEqual(self.google("sub-cms", "editor-google@gmail.com").status_code, 403)
        demo = next(u for u in persistence.list_users() if u["id"].startswith("user_demo_"))
        self.assertEqual(self.google("sub-demo", demo["email"], claims={"hd": "demo"}).status_code, 403)
        inactive = self.register("inactiva@gmail.com")
        persistence.set_user_status(inactive["id"], "inactive")
        self.assertEqual(self.google("sub-inactive", "inactiva@gmail.com").status_code, 403)

    def test_failures_are_rate_limited_per_ip(self):
        for _ in range(google_auth.MAX_FAILURES_PER_IP):
            self.client.post("/api/auth/google", json={"credential": "x" * 40, "nonce": "q" * 32})
        self.assertEqual(self.client.post("/api/auth/google", json={"credential": "x" * 40, "nonce": "q" * 32}).status_code, 429)


if __name__ == "__main__":
    unittest.main()
