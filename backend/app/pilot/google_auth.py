"""Sign in with Google for the private pilot.

The browser obtains a Google ID token with Google Identity Services and posts it here.
The server verifies it and issues the same session cookie as the password login.
Only the public OAuth client ID is used; there is no client secret.
Without GOOGLE_CLIENT_ID the feature is off: /api/auth/config returns null and the
Google endpoints answer 404, so nothing changes for password users.
"""
import os
import secrets
import time

from fastapi import APIRouter, Request, Response
from pydantic import Field

from backend.app.persistence import hash_password
from . import db
from .auth import StrictModel, check_origin, client_ip, create_session, eligible, fingerprint
from .errors import fail, ok

router = APIRouter()

PROVIDER = "google"
ISSUERS = {"accounts.google.com", "https://accounts.google.com"}
GOOGLE_AUTHORITATIVE_DOMAINS = ("@gmail.com", "@googlemail.com")
NONCE_TTL_SECONDS = 300
MAX_LIVE_NONCES = 5000
FAILURE_WINDOW_SECONDS = 900
MAX_FAILURES_PER_IP = 30


class InvalidGoogleToken(Exception):
    """Any reason to reject an ID token. The reason is logged by tests, never returned to clients."""


class GoogleLogin(StrictModel):
    credential: str = Field(min_length=20, max_length=4096)
    nonce: str = Field(min_length=16, max_length=128)


def client_ids():
    """GOOGLE_CLIENT_ID may hold several comma-separated IDs (web first; native clients later)."""
    return [value.strip() for value in os.environ.get("GOOGLE_CLIENT_ID", "").split(",") if value.strip()]


_transport = None


def google_transport():
    """HTTP transport that caches Google's public signing keys according to their Cache-Control header."""
    global _transport
    if _transport is None:
        import requests
        from cachecontrol import CacheControl
        from google.auth.transport.requests import Request as GoogleRequest
        _transport = GoogleRequest(session=CacheControl(requests.session()))
    return _transport


def fetch_claims(credential):
    """Verify signature, expiry and issuer with google-auth. Tests replace this function."""
    from google.oauth2 import id_token
    return id_token.verify_oauth2_token(credential, google_transport(), audience=None, clock_skew_in_seconds=10)


def verify_identity(credential, nonce):
    try:
        claims = fetch_claims(credential)
    except Exception as exc:  # bad signature, malformed token, expired, wrong issuer, key fetch failure
        raise InvalidGoogleToken("verification_failed") from exc
    if claims.get("aud") not in client_ids():
        raise InvalidGoogleToken("audience")
    if claims.get("iss") not in ISSUERS:
        raise InvalidGoogleToken("issuer")
    try:
        expires = float(claims.get("exp"))
    except (TypeError, ValueError):
        raise InvalidGoogleToken("expiry") from None
    if expires <= time.time():
        raise InvalidGoogleToken("expiry")
    if claims.get("email_verified") is not True:
        raise InvalidGoogleToken("email_not_verified")
    email = str(claims.get("email") or "").strip().lower()
    # Google is only authoritative for Gmail addresses and Workspace accounts (hd claim).
    if not email or not (email.endswith(GOOGLE_AUTHORITATIVE_DOMAINS) or claims.get("hd")):
        raise InvalidGoogleToken("email_not_authoritative")
    if not secrets.compare_digest(str(claims.get("nonce") or ""), nonce):
        raise InvalidGoogleToken("nonce")
    subject = str(claims.get("sub") or "")
    if not subject or len(subject) > 255:
        raise InvalidGoogleToken("subject")
    return {"sub": subject, "email": email}


def require_enabled():
    if not client_ids():
        fail(404, "google_login_disabled")


def record_failure(scope):
    with db.transaction() as conn:
        conn.execute("INSERT INTO pilot_login_failures VALUES (?,?)", (scope, time.time()))


USER_COLUMNS = """SELECT u.*,a.status AS allow_status,a.role AS allowed_role,o.status AS org_status FROM users u
    LEFT JOIN pilot_allowed_emails a ON a.user_id=u.id AND a.organization_id=u.organization_id
    LEFT JOIN pilot_organizations o ON o.id=u.organization_id"""


@router.get("/api/auth/config")
def auth_config():
    ids = client_ids()
    return ok({"googleClientId": ids[0] if ids else None})


@router.get("/api/auth/google/nonce")
def google_nonce():
    require_enabled()
    nonce = secrets.token_urlsafe(32)
    epoch = time.time()
    with db.transaction() as conn:
        conn.execute("DELETE FROM pilot_google_nonces WHERE expires_at<=?", (epoch,))
        if conn.execute("SELECT count(*) FROM pilot_google_nonces").fetchone()[0] >= MAX_LIVE_NONCES:
            fail(429, "login_rate_limited")
        conn.execute("INSERT INTO pilot_google_nonces VALUES (?,?)", (fingerprint(nonce), epoch + NONCE_TTL_SECONDS))
    return ok({"nonce": nonce, "expires_in": NONCE_TTL_SECONDS})


@router.post("/api/auth/google")
def google_login(payload: GoogleLogin, request: Request, response: Response):
    check_origin(request)
    require_enabled()
    scope = fingerprint("ip:" + client_ip(request))
    epoch = time.time()
    with db.transaction() as conn:
        conn.execute("DELETE FROM pilot_login_failures WHERE occurred_at<?", (epoch - FAILURE_WINDOW_SECONDS,))
        if conn.execute("SELECT count(*) FROM pilot_login_failures WHERE scope_hash=?", (scope,)).fetchone()[0] >= MAX_FAILURES_PER_IP:
            fail(429, "login_rate_limited")
        conn.execute("DELETE FROM pilot_google_nonces WHERE expires_at<=?", (epoch,))
        # Single use: the nonce is burned before the token is checked, whatever the outcome.
        consumed = conn.execute("DELETE FROM pilot_google_nonces WHERE nonce_hash=?", (fingerprint(payload.nonce),)).rowcount == 1
    if not consumed:
        record_failure(scope)
        fail(401, "google_token_invalid")
    try:
        identity = verify_identity(payload.credential, payload.nonce)
    except InvalidGoogleToken:
        record_failure(scope)
        fail(401, "google_token_invalid")

    error, data = None, None
    with db.transaction() as conn:
        row = conn.execute(USER_COLUMNS + " JOIN pilot_identities i ON i.user_id=u.id WHERE i.provider=? AND i.subject=?",
                           (PROVIDER, identity["sub"])).fetchone()
        linked = row is not None
        if not linked:
            row = conn.execute(USER_COLUMNS + " WHERE lower(u.email)=?", (identity["email"],)).fetchone()
        if not eligible(row):
            error = "access_not_available"
        elif not linked and conn.execute("SELECT 1 FROM pilot_identities WHERE provider=? AND user_id=?", (PROVIDER, row["id"])).fetchone():
            # The account is already bound to another Google account; refuse instead of re-linking.
            error = "access_not_available"
        else:
            user = dict(row)
            if linked:
                conn.execute("UPDATE pilot_identities SET last_login_at=? WHERE provider=? AND subject=?", (db.now(), PROVIDER, identity["sub"]))
            else:
                conn.execute("INSERT INTO pilot_identities VALUES (?,?,?,?,?,?)",
                             (PROVIDER, identity["sub"], user["id"], identity["email"], db.now(), db.now()))
                db.audit(conn, user, "google_linked", "user", user["id"])
            if user["must_change_password"]:
                # Google proved ownership of the allowlisted address: activate the account and
                # retire the temporary password. Admins can still issue a new one with
                # pilot-account-reset-password.
                conn.execute("""UPDATE users SET must_change_password=0,password_expires_at=NULL,password_hash=?,
                    session_version=session_version+1,updated_at=? WHERE id=?""",
                             (hash_password(secrets.token_urlsafe(32)), db.now(), user["id"]))
                conn.execute("UPDATE pilot_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL", (time.time(), user["id"]))
                user = dict(conn.execute(USER_COLUMNS + " WHERE u.id=?", (user["id"],)).fetchone())
                db.audit(conn, user, "account_activated_google", "user", user["id"])
            data = create_session(conn, user, response)
            db.audit(conn, user, "login_google", "user", user["id"])
    if error:
        record_failure(scope)
        fail(401, error)
    return ok(data)
