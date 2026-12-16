"""Plan gratis / lead magnet (Roger, 16-dic-2026).

Guarda el WhatsApp y la aceptacion del aviso de privacidad de cada cuenta, lleva el contador
de mensajes gratis del AI Coach por usuario y exporta los leads en CSV para administracion.
Migracion idempotente: solo agrega columnas a users si faltan.
"""
from __future__ import annotations

import csv
import io
import json
import os
import re
from datetime import datetime
from typing import Any

from backend.app import access, persistence

# Mensajes gratis del AI Coach al empezar. Se puede ajustar con VCSA_COACH_FREE_CREDITS.
COACH_FREE_CREDITS = int(os.environ.get("VCSA_COACH_FREE_CREDITS", "20"))

LEAD_COLUMNS = {
    "whatsapp": "TEXT",
    "whatsapp_country_code": "TEXT",
    "privacy_accepted_at": "TEXT",
    "privacy_notice_url": "TEXT",
    "lead_source": "TEXT",
    "coach_credits_used": "INTEGER NOT NULL DEFAULT 0",
}

# Ladas conocidas con su rango de digitos nacionales (igual que el front). Otras ladas: E.164 general.
COUNTRY_RULES = {
    "+52": (10, 10), "+1": (10, 10), "+502": (8, 8), "+503": (8, 8), "+504": (8, 8), "+505": (8, 8),
    "+506": (8, 8), "+507": (7, 8), "+501": (7, 7), "+53": (8, 8), "+1809": (7, 7), "+57": (10, 10),
    "+58": (10, 10), "+51": (9, 9), "+56": (9, 9), "+54": (10, 11), "+55": (10, 11), "+593": (9, 9),
    "+591": (8, 8), "+34": (9, 9),
}


def init_schema() -> None:
    with persistence.connect() as db:
        cols = access._columns(db, "users")
        for name, definition in LEAD_COLUMNS.items():
            if name not in cols:
                db.execute(f"ALTER TABLE users ADD COLUMN {name} {definition}")


def normalize_whatsapp(value: str | None, country_code: str | None = None) -> str | None:
    """Devuelve el WhatsApp en formato E.164 (+52XXXXXXXXXX) o lanza ValueError."""
    if value is None:
        return None
    raw = str(value).strip()
    digits = re.sub(r"\D", "", raw)
    if not digits:
        raise ValueError("Escribe tu numero de WhatsApp.")
    code = (country_code or "").strip()
    if code and not code.startswith("+"):
        code = "+" + code
    if not raw.startswith("+") and code:
        national = digits
        dial = code.lstrip("+")
        rule = COUNTRY_RULES.get(code)
        if rule and len(national) > rule[1] and national.startswith(dial):
            national = national[len(dial):]
        full = "+" + dial + national
    else:
        full = "+" + digits
    if not re.fullmatch(r"\+[1-9]\d{7,14}", full):
        raise ValueError("Revisa tu numero de WhatsApp.")
    detected = code if code and full.startswith(code) else next(
        (c for c in sorted(COUNTRY_RULES, key=len, reverse=True) if full.startswith(c)), None
    )
    if detected in COUNTRY_RULES:
        low, high = COUNTRY_RULES[detected]
        if detected == "+52" and len(full) - 3 == 11 and full[3] == "1":
            full = "+52" + full[4:]
        national_len = len(full) - len(detected)
        if not low <= national_len <= high:
            raise ValueError("El numero de WhatsApp no tiene el largo correcto para su lada.")
    return full


def save_contact(user_id: str, whatsapp: str | None, country_code: str | None, accept_privacy: bool,
                 privacy_notice_url: str | None = None, source: str | None = None) -> dict[str, Any] | None:
    normalized = normalize_whatsapp(whatsapp, country_code) if whatsapp else None
    now = datetime.utcnow().isoformat()
    with persistence.connect() as db:
        if normalized:
            db.execute(
                "UPDATE users SET whatsapp=?, whatsapp_country_code=?, lead_source=COALESCE(?, lead_source), updated_at=? WHERE id=?",
                (normalized, country_code or None, source, now, user_id),
            )
        if accept_privacy:
            db.execute(
                "UPDATE users SET privacy_accepted_at=COALESCE(privacy_accepted_at, ?), privacy_notice_url=COALESCE(?, privacy_notice_url) WHERE id=?",
                (now, privacy_notice_url, user_id),
            )
    return persistence.get_user(user_id)


def credits_view(user: dict[str, Any]) -> dict[str, Any]:
    unlimited = access.tier(user) in ("premium", "staff")
    used = int(user.get("coach_credits_used") or 0)
    remaining = None if unlimited else max(0, COACH_FREE_CREDITS - used)
    return {
        "unlimited": unlimited,
        "total": COACH_FREE_CREDITS,
        "used": used,
        "remaining": remaining,
        "exhausted": (not unlimited) and remaining == 0,
    }


def consume_coach_credit(user_id: str) -> None:
    with persistence.connect() as db:
        db.execute("UPDATE users SET coach_credits_used = COALESCE(coach_credits_used, 0) + 1 WHERE id=?", (user_id,))


def _safe(value: Any) -> str:
    text = "" if value is None else str(value)
    # Evita formulas al abrir el CSV en Excel/Sheets.
    return "'" + text if text[:1] in ("=", "-", "@", "\t") else text


def leads_csv() -> str:
    with persistence.connect() as db:
        rows = db.execute(
            "SELECT id, display_name, email, whatsapp, whatsapp_country_code, privacy_accepted_at, privacy_notice_url, lead_source, "
            "plan, plan_expires_at, roles_json, status, created_at, coach_credits_used FROM users ORDER BY created_at"
        ).fetchall()
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["id", "nombre", "correo", "whatsapp", "lada", "privacidad_aceptada_en", "aviso_privacidad", "origen",
                     "plan", "plan_vence", "roles", "estado", "creado_en", "coach_mensajes_usados", "nivel"])
    for row in rows:
        roles = json.loads(row["roles_json"] or "[]")
        user = {"plan": row["plan"], "plan_expires_at": row["plan_expires_at"], "roles": roles}
        writer.writerow([
            row["id"], _safe(row["display_name"]), _safe(row["email"]), row["whatsapp"] or "", row["whatsapp_country_code"] or "",
            row["privacy_accepted_at"] or "", row["privacy_notice_url"] or "", row["lead_source"] or "", row["plan"] or "gratis",
            row["plan_expires_at"] or "", " ".join(roles), row["status"], row["created_at"],
            row["coach_credits_used"] or 0, access.tier(user),
        ])
    return "\ufeff" + out.getvalue()
