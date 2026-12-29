"""Acceso con Google para Sales Academy V1 (versión B).

Mismo diseño que el piloto A (PR #3): el navegador obtiene un ID token con
Google Identity Services y lo manda aquí junto con un nonce de un solo uso; el
servidor lo verifica con google-auth y entrega el mismo token Bearer que el
acceso con contraseña.

Diferencia con A (decisión de Roger, 10-dic-2026): en B el registro es abierto,
así que Google también CREA cuentas nuevas con el mismo rol y plan que el
registro con correo (roles ["sales_rep"], plan "gratis"). Si el correo ya
existe, se vincula esa cuenta a la identidad de Google (por `sub`).

Solo se usa el Client ID público; no hay client secret. Sin GOOGLE_CLIENT_ID
todo queda apagado: /api/auth/config devuelve null y los endpoints de Google
responden 404.
"""
from __future__ import annotations

import hashlib
import os
import secrets
import time
from datetime import datetime
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from backend.app import access, course_cms, persistence

router = APIRouter()

PROVIDER = "google"
ISSUERS = {"accounts.google.com", "https://accounts.google.com"}
# Google solo es autoritativo para Gmail y para cuentas de Workspace (claim hd).
GOOGLE_AUTHORITATIVE_DOMAINS = ("@gmail.com", "@googlemail.com")
NONCE_TTL_SECONDS = 300
MAX_LIVE_NONCES = 5000
FAILURE_WINDOW_SECONDS = 900
MAX_FAILURES_PER_IP = 30
DEFAULT_ROLES = ["sales_rep"]
DEFAULT_PLAN = "gratis"

nonce_limiter = access.Limiter(limit=30, window=60)


class InvalidGoogleToken(Exception):
    """Cualquier motivo para rechazar un ID token. El motivo nunca se devuelve al cliente."""


class GoogleLoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    credential: str = Field(min_length=20, max_length=4096)
    nonce: str = Field(min_length=16, max_length=128)
    # Solo cuenta para crear una cuenta nueva (igual que /api/auth/register).
    accept_privacy: bool = False


def fail(status: int, code: str, message: str) -> None:
    raise HTTPException(status_code=status, detail={"code": code, "message": message})


def envelope(data: Any) -> dict[str, Any]:
    return {"success": True, "data": data, "message": None}


def client_ids() -> list[str]:
    """GOOGLE_CLIENT_ID admite varios IDs separados por coma (web primero)."""
    return [value.strip() for value in os.environ.get("GOOGLE_CLIENT_ID", "").split(",") if value.strip()]


def fingerprint(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def client_ip(request: Request) -> str:
    # nginx fija X-Real-IP con la IP real (mismo criterio que main.client_key).
    real_ip = request.headers.get("x-real-ip", "").strip()
    return real_ip or (request.client.host if request.client else "unknown")


def now_iso() -> str:
    return datetime.utcnow().isoformat(timespec="seconds") + "Z"


def init_schema() -> None:
    with persistence.connect() as db:
        db.execute(
            """CREATE TABLE IF NOT EXISTS auth_identities (
                provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL,
                email_at_link TEXT NOT NULL, created_at TEXT NOT NULL, last_login_at TEXT NOT NULL,
                PRIMARY KEY(provider, subject), UNIQUE(provider, user_id))"""
        )
        db.execute("CREATE TABLE IF NOT EXISTS auth_google_nonces (nonce_hash TEXT PRIMARY KEY, expires_at REAL NOT NULL)")
        db.execute("CREATE TABLE IF NOT EXISTS auth_google_failures (scope_hash TEXT NOT NULL, occurred_at REAL NOT NULL)")
        db.execute("CREATE INDEX IF NOT EXISTS auth_google_failures_window ON auth_google_failures(scope_hash, occurred_at)")


_transport = None


def google_transport():
    """Transporte HTTP que cachea las llaves públicas de Google según su Cache-Control."""
    global _transport
    if _transport is None:
        import requests
        from cachecontrol import CacheControl
        from google.auth.transport.requests import Request as GoogleRequest

        _transport = GoogleRequest(session=CacheControl(requests.session()))
    return _transport


def fetch_claims(credential: str) -> dict[str, Any]:
    """Verifica firma, vigencia y emisor con google-auth. Las pruebas reemplazan esta función."""
    from google.oauth2 import id_token

    return id_token.verify_oauth2_token(credential, google_transport(), audience=None, clock_skew_in_seconds=10)


def verify_identity(credential: str, nonce: str) -> dict[str, str]:
    try:
        claims = fetch_claims(credential)
    except Exception as exc:  # firma, formato, vencimiento, emisor o falla al bajar llaves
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
    if not email or len(email) > 120 or not (email.endswith(GOOGLE_AUTHORITATIVE_DOMAINS) or claims.get("hd")):
        raise InvalidGoogleToken("email_not_authoritative")
    if not secrets.compare_digest(str(claims.get("nonce") or ""), nonce):
        raise InvalidGoogleToken("nonce")
    subject = str(claims.get("sub") or "")
    if not subject or len(subject) > 255:
        raise InvalidGoogleToken("subject")
    name = " ".join(str(claims.get("name") or "").split())[:80] or email.split("@")[0][:80]
    return {"sub": subject, "email": email, "name": name}


def require_enabled() -> None:
    if not client_ids():
        fail(404, "google_login_disabled", "El acceso con Google no está habilitado.")


def record_failure(scope: str) -> None:
    with persistence.connect() as db:
        db.execute("INSERT INTO auth_google_failures VALUES (?, ?)", (scope, time.time()))


def audit(user: dict[str, Any], action: str, metadata: dict[str, Any] | None = None) -> None:
    persistence.add_audit_event({
        "id": f"audit_{uuid4().hex[:12]}", "actor_user_id": user["id"], "action": action, "target_type": "user",
        "target_id": user["id"], "timestamp": datetime.utcnow().isoformat(), "outcome": "success", "metadata": metadata or {},
    })


def google_blocked(user: dict[str, Any]) -> bool:
    """Cuentas que no pueden entrar con Google: demo y editoriales del CMS (se administran aparte)."""
    return user["id"].startswith("user_demo_") or course_cms.protected_account(user["id"])


@router.get("/api/auth/config")
def auth_config() -> dict[str, Any]:
    ids = client_ids()
    return envelope({"googleClientId": ids[0] if ids else None})


@router.get("/api/auth/google/nonce")
def google_nonce(request: Request) -> dict[str, Any]:
    require_enabled()
    if not nonce_limiter.allow("google_nonce:" + client_ip(request)):
        fail(429, "login_rate_limited", "Demasiados intentos. Espera un minuto.")
    nonce = secrets.token_urlsafe(32)
    epoch = time.time()
    with persistence.connect() as db:
        db.execute("DELETE FROM auth_google_nonces WHERE expires_at<=?", (epoch,))
        if db.execute("SELECT count(*) FROM auth_google_nonces").fetchone()[0] >= MAX_LIVE_NONCES:
            fail(429, "login_rate_limited", "Demasiados intentos. Espera un minuto.")
        db.execute("INSERT INTO auth_google_nonces VALUES (?, ?)", (fingerprint(nonce), epoch + NONCE_TTL_SECONDS))
    return envelope({"nonce": nonce, "expires_in": NONCE_TTL_SECONDS})


def _invalid(scope: str) -> None:
    record_failure(scope)
    fail(401, "google_token_invalid", "No pudimos confirmar el acceso con Google. Inténtalo de nuevo.")


@router.post("/api/auth/google")
def google_login(payload: GoogleLoginIn, request: Request, response: Response) -> dict[str, Any]:
    require_enabled()
    scope = fingerprint("ip:" + client_ip(request))
    epoch = time.time()
    with persistence.connect() as db:
        db.execute("DELETE FROM auth_google_failures WHERE occurred_at<?", (epoch - FAILURE_WINDOW_SECONDS,))
        if db.execute("SELECT count(*) FROM auth_google_failures WHERE scope_hash=?", (scope,)).fetchone()[0] >= MAX_FAILURES_PER_IP:
            fail(429, "login_rate_limited", "Demasiados intentos. Espera unos minutos.")
        db.execute("DELETE FROM auth_google_nonces WHERE expires_at<=?", (epoch,))
        # Un solo uso: el nonce se quema antes de revisar el token, pase lo que pase.
        consumed = db.execute("DELETE FROM auth_google_nonces WHERE nonce_hash=?", (fingerprint(payload.nonce),)).rowcount == 1
    if not consumed:
        _invalid(scope)
    try:
        identity = verify_identity(payload.credential, payload.nonce)
    except InvalidGoogleToken:
        _invalid(scope)

    created = False
    with persistence.connect() as db:
        linked = db.execute(
            "SELECT user_id FROM auth_identities WHERE provider=? AND subject=?", (PROVIDER, identity["sub"])
        ).fetchone()
    if linked:
        user = persistence.get_user(linked["user_id"])
        if not user or user.get("status") != "active" or google_blocked(user):
            record_failure(scope)
            fail(403, "access_not_available", "Esta cuenta no puede entrar con Google. Usa tu correo y contraseña.")
        with persistence.connect() as db:
            db.execute(
                "UPDATE auth_identities SET last_login_at=? WHERE provider=? AND subject=?", (now_iso(), PROVIDER, identity["sub"])
            )
    else:
        user = persistence.get_user_by_email(identity["email"])
        if user:
            with persistence.connect() as db:
                other = db.execute("SELECT 1 FROM auth_identities WHERE provider=? AND user_id=?", (PROVIDER, user["id"])).fetchone()
            # Ya ligada a otra cuenta de Google, inactiva, demo o editorial: no se re-liga.
            if other or user.get("status") != "active" or google_blocked(user):
                record_failure(scope)
                fail(403, "access_not_available", "Esta cuenta no puede entrar con Google. Usa tu correo y contraseña.")
        else:
            if not payload.accept_privacy:
                # No es un fallo de seguridad: falta el consentimiento para crear la cuenta.
                fail(400, "privacy_consent_required", "Acepta el aviso de privacidad para crear tu cuenta con Google.")
            if not access.limiter.allow("register:" + client_ip(request)):
                fail(429, "login_rate_limited", "Demasiados intentos. Espera un minuto.")
            # Misma alta que el registro abierto; la contraseña es aleatoria e irrecuperable
            # (la persona puede definir una con «¿Olvidaste tu contraseña?»).
            user = persistence.save_user(
                {"email": identity["email"], "display_name": identity["name"], "roles": list(DEFAULT_ROLES),
                 "team_id": None, "permissions": [], "status": "active"},
                password=secrets.token_urlsafe(32),
            )
            user = access.set_plan(user["id"], DEFAULT_PLAN, None)
            created = True
        try:
            with persistence.connect() as db:
                db.execute(
                    "INSERT INTO auth_identities VALUES (?, ?, ?, ?, ?, ?)",
                    (PROVIDER, identity["sub"], user["id"], identity["email"], now_iso(), now_iso()),
                )
        except Exception:  # carrera: otra petición ligó la misma cuenta o el mismo sub
            record_failure(scope)
            fail(409, "access_not_available", "Esta cuenta no puede entrar con Google. Usa tu correo y contraseña.")
    if created:
        audit(user, "auth_register", {"plan": DEFAULT_PLAN, "provider": PROVIDER})
    elif not linked:
        audit(user, "auth_google_linked")
    session = persistence.create_session(user["id"])
    audit(user, "auth_login", {"provider": PROVIDER})
    response.set_cookie(key="vcsa_session", value=session["token"], httponly=True, secure=False, samesite="lax", max_age=7 * 24 * 60 * 60)
    return envelope({
        "user": access.plan_view(user),
        "token": session["token"],
        "expires_at": session["expires_at"],
        "created": created,
        "linked": not linked,
    })
