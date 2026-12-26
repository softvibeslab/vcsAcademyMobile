"""Private V1 visit records. The model never writes this repository directly."""
from __future__ import annotations

import base64
import hashlib
import json
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.app import persistence

CANCUN = ZoneInfo("America/Cancun")
LEASE_SECONDS = 60
SUMMARY_FIELDS = ("id", "title", "status", "event_date", "scheduled_at", "started_at", "completed_at", "cancelled_at", "revision")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def stamp(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat(timespec="microseconds")


def problem(status: int, code: str, message: str):
    raise HTTPException(status_code=status, detail={"code": code, "message": message})


def invalid(message="Los campos no corresponden a esta acción."):
    problem(422, "invalid_visit", message)


class StrictInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="before")
    @classmethod
    def valid_unicode(cls, values):
        def inspect(value):
            if isinstance(value, str):
                try:
                    value.encode("utf-8")
                except UnicodeEncodeError:
                    # Do not include an unencodable input in Pydantic's error
                    # response: even serializing that response would fail.
                    invalid("El texto debe contener caracteres Unicode válidos.")
            elif isinstance(value, dict):
                for key, item in value.items():
                    inspect(key)
                    inspect(item)
            elif isinstance(value, list):
                for item in value:
                    inspect(item)
        inspect(values)
        return values


DIARY_MONTHS = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre")
NO_SALE_REASON_PROMPT = {
    "enganche": "el freno fue el enganche. No repitas el mismo número: pregunta qué monto sí podrían apartar y practica esa alternativa antes de volver a pedir la decisión.",
    "uso": "el freno fue el uso. Pregunta en qué sí lo usarían y escucha esa frase antes de explicar el producto otra vez.",
    "desconfianza": "la duda fue de confianza. Reconoce la duda, muestra una prueba concreta y deja una pregunta abierta en lugar de un discurso.",
}
TOUR_TYPE_LABEL = {"Q": "Q", "CT": "CT", "NQ": "NQ", "sin_tour": "Sin tour"}
CHANNEL_LABEL = {"agency": "Agencia", "partners": "Socios"}
NO_SALE_REASON_LABEL = {"enganche": "Enganche", "uso": "Uso", "desconfianza": "Desconfianza"}

NO_SALE_PROMPT = {
    "enganche": {
        "pensar": "el freno fue el enganche y pidieron pensarlo. Lleva dos caminos claros de enganche, confirma cuál les deja tranquilos y cierra con una pregunta de decisión.",
        "directo": "dijeron que no por el enganche. No repitas el mismo número. Pregunta qué monto sí podrían apartar y practica esa alternativa antes de volver a pedir la decisión.",
    },
    "uso": {
        "pensar": "el freno fue el uso y quieren pensarlo. Haz que describan cómo lo usarían este año y ata ese uso a una fecha concreta.",
        "directo": "dijeron que no por el uso. Pregunta en qué sí lo usarían y escucha esa frase antes de explicar el producto otra vez.",
    },
    "desconfianza": {
        "pensar": "la duda fue de confianza y quieren pensarlo. Lleva una sola prueba verificable y pide que te digan qué les faltó creer.",
        "directo": "dijeron que no por desconfianza. Reconoce la duda, muestra una prueba concreta y deja una pregunta abierta en lugar de un discurso.",
    },
}


def diary_day_label(value: date) -> str:
    return f"{value.day} de {DIARY_MONTHS[value.month - 1]} de {value.year}"


def build_diary_prompt(diary: "SmartDiary") -> str:
    name = diary.client_last_name.strip()
    intro = f"Para tu próxima visita con la familia {name} ({diary_day_label(diary.event_date)}): " if name else f"Para tu próxima visita ({diary_day_label(diary.event_date)}): "
    if diary.sold:
        follow = f" Tu follow up es el {diary_day_label(diary.follow_up_date)}: confírmalo antes de ese día." if diary.follow_up_date else ""
        return intro + "repite lo que sí cerró la venta. Abre confirmando el valor que ya aceptaron y pide un siguiente paso concreto antes de despedirte." + follow + _learned_suffix(diary)
    if diary.client_reply:
        detail = NO_SALE_PROMPT[diary.no_sale_reason][diary.client_reply]
    else:
        # Cuestionario bifurcado: ya no se pregunta si pidió pensarlo o dijo un no directo.
        detail = NO_SALE_REASON_PROMPT[diary.no_sale_reason]
    return f"{intro}{detail} Tu lectura: {diary.seller_why.strip()} Úsala como la primera frase que vas a practicar.{_learned_suffix(diary)}"


def _learned_suffix(diary: "SmartDiary") -> str:
    learned = diary.learned.strip()
    if not learned:
        return ""
    if learned[-1] not in ".!?…":
        learned += "."
    return f" Lo que aprendiste hoy: {learned} Llévalo contigo."


class SmartDiary(StrictInput):
    event_date: date
    client_last_name: str = Field(default="", max_length=80, strict=True)
    sold: bool
    no_sale_reason: Literal["enganche", "uso", "desconfianza"] | None = None
    client_reply: Literal["pensar", "directo"] | None = None
    seller_why: str = Field(default="", max_length=2000, strict=True)
    # Cuestionario único (A + B), 24-dic-2026: todos opcionales. Se siguen aceptando para no romper registros anteriores.
    title: str = Field(default="", max_length=120, strict=True)
    happened: str = Field(default="", max_length=4000, strict=True)
    worked: str = Field(default="", max_length=2000, strict=True)
    improve_next: str = Field(default="", max_length=2000, strict=True)
    learned: str = Field(default="", max_length=2000, strict=True)
    extra: str = Field(default="", max_length=2000, strict=True)
    # Cuestionario bifurcado (Roger, 25-dic-2026). Si viene tour_type, es el formulario nuevo y se exigen sus obligatorios.
    tour_type: Literal["Q", "CT", "NQ", "sin_tour"] | None = None
    channel: Literal["agency", "partners"] | None = None
    volume_usd: float | None = Field(default=None, ge=0, le=1_000_000_000, allow_inf_nan=False)
    down_payment_pct: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    manager: str = Field(default="", max_length=120, strict=True)
    follow_up_date: date | None = None
    spp_enabled: bool | None = Field(default=None, strict=True)
    spp_amount: float | None = Field(default=None, ge=0, le=1_000_000_000, allow_inf_nan=False)
    spiff_enabled: bool | None = Field(default=None, strict=True)
    spiff_amount: float | None = Field(default=None, ge=0, le=1_000_000_000, allow_inf_nan=False)
    notes: str = Field(default="", max_length=2000, strict=True)
    # Nombre del rep junto a Manager, sólo en Venta (Roger, 25-dic-2026): un solo rep, opcional, hasta 120 caracteres.
    rep_name: str = Field(default="", max_length=120, strict=True)
    # Alias aceptado para «¿Por qué crees que no vendiste?»; se guarda en seller_why.
    why_no_sale: str | None = Field(default=None, max_length=2000, strict=True)

    @property
    def branched(self) -> bool:
        if self.tour_type is not None:
            return True
        # Venta del cuestionario bifurcado: ya no manda tipo de tour (es Q en automático).
        if not self.sold:
            return False
        return bool(self.manager or self.notes) or any(value is not None for value in (
            self.channel, self.volume_usd, self.down_payment_pct, self.follow_up_date,
            self.spp_enabled, self.spp_amount, self.spiff_enabled, self.spiff_amount,
        )) or bool(self.rep_name)

    @field_validator("title", "happened", "worked", "improve_next", "learned", "extra", "manager", "notes", "rep_name")
    @classmethod
    def optional_text(cls, value):
        return value.strip()

    @field_validator("client_last_name")
    @classmethod
    def last_name(cls, value):
        return value.strip()

    @field_validator("seller_why")
    @classmethod
    def why_text(cls, value):
        return value.strip()

    @model_validator(mode="after")
    def outcome_rules(self):
        if self.why_no_sale is not None and not self.seller_why.strip():
            self.seller_why = self.why_no_sale.strip()
        sale_only = {
            "channel": self.channel, "volume_usd": self.volume_usd, "down_payment_pct": self.down_payment_pct,
            "follow_up_date": self.follow_up_date, "spp_enabled": self.spp_enabled, "spp_amount": self.spp_amount,
            "spiff_enabled": self.spiff_enabled, "spiff_amount": self.spiff_amount,
        }
        if self.sold:
            if self.no_sale_reason or self.client_reply or self.seller_why.strip():
                raise ValueError("Si vendiste, no captures motivo de no venta.")
            if self.branched:
                missing = [name for name, value in (("canal", self.channel), ("volumen USD", self.volume_usd), ("% de enganche", self.down_payment_pct), ("manager", self.manager), ("día de follow up", self.follow_up_date)) if value is None or value == ""]
                if missing:
                    raise ValueError("Si fue venta, captura " + ", ".join(missing) + ".")
                # Roger, 25-dic-2026: «si es venta es Q en automático».
                self.tour_type = "Q"
                for label, enabled, amount in (("SPP", self.spp_enabled, self.spp_amount), ("Spiff", self.spiff_enabled, self.spiff_amount)):
                    if enabled is True and amount is None:
                        raise ValueError(f"Indica cuánto fue de {label}.")
                    if enabled is not True and amount is not None:
                        raise ValueError(f"El monto de {label} sólo se captura si marcaste Sí.")
        else:
            if any(value is not None for value in sale_only.values()) or self.manager or self.rep_name:
                raise ValueError("Si no fue venta, no captures los datos de la venta.")
            if self.branched:
                if self.tour_type == "sin_tour":
                    raise ValueError("Si no fue venta, el tipo de tour es Q, CT o NQ.")
                if not self.no_sale_reason or not self.seller_why.strip():
                    raise ValueError("Si no fue venta, indica el motivo y por qué crees que no vendiste.")
            elif not self.no_sale_reason or not self.client_reply or not self.seller_why.strip():
                raise ValueError("Si no vendiste, indica el motivo, si pidió pensarlo y por qué crees que no vendiste.")
        return self


class Feedback(StrictInput):
    happened: str = Field(min_length=1, max_length=4000, strict=True)
    worked: str = Field(default="", max_length=2000, strict=True)
    improve_next: str = Field(default="", max_length=2000, strict=True)

    @field_validator("happened")
    @classmethod
    def meaningful(cls, value):
        if not value.strip():
            raise ValueError("Cuéntanos qué pasó.")
        return value


class VisitFields(StrictInput):
    title: str | None = Field(default=None, max_length=120, strict=True)
    context: str | None = Field(default=None, max_length=6000, strict=True)
    scheduled_at: datetime | None = None
    feedback: Feedback | None = None
    diary: SmartDiary | None = None

    @field_validator("scheduled_at", mode="before")
    @classmethod
    def iso_time(cls, value):
        if value is not None and not isinstance(value, (str, datetime)):
            raise ValueError("Usa una fecha ISO8601 con zona horaria.")
        if isinstance(value, str):
            try:
                datetime.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError:
                raise ValueError("Usa una fecha ISO8601 con zona horaria.") from None
        return value

    @field_validator("scheduled_at")
    @classmethod
    def aware_time(cls, value):
        if value is not None and (value.tzinfo is None or value.utcoffset() is None):
            raise ValueError("La fecha debe incluir su zona horaria.")
        return value


class CreateVisit(VisitFields):
    request_id: UUID
    intent: Literal["start", "schedule", "reflect"]
    context: str = Field(default="", max_length=6000, strict=True)


class Mutation(StrictInput):
    request_id: UUID
    expected_revision: int = Field(ge=1, strict=True)


class UpdateVisit(VisitFields):
    request_id: UUID
    expected_revision: int = Field(ge=1, strict=True)
    action: Literal["edit", "start", "reflect", "cancel"]
    completed_at: datetime | None = None

    @field_validator("completed_at", mode="before")
    @classmethod
    def iso_completion(cls, value):
        return VisitFields.iso_time(value)

    @field_validator("completed_at")
    @classmethod
    def aware_completion(cls, value):
        return VisitFields.aware_time(value)


def init_schema() -> None:
    # Called by the legacy main only; the pilot/V5 initializer remains unchanged.
    with persistence.connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS tour_visits (
            id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL,
            status TEXT NOT NULL, scheduled_at TEXT, started_at TEXT,
            completed_at TEXT, cancelled_at TEXT, event_date TEXT NOT NULL,
            context TEXT NOT NULL, feedback_json TEXT, revision INTEGER NOT NULL,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL, expires_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tour_visits_owner_date ON tour_visits(user_id,event_date,id);
        CREATE INDEX IF NOT EXISTS idx_tour_visits_expiry ON tour_visits(expires_at);
        CREATE TABLE IF NOT EXISTS tour_visit_analyses (
            visit_id TEXT NOT NULL, context_revision INTEGER NOT NULL,
            status TEXT NOT NULL, payload_json TEXT, lease_id TEXT,
            lease_until TEXT, PRIMARY KEY(visit_id,context_revision)
        );
        CREATE TABLE IF NOT EXISTS tour_visit_requests (
            user_id TEXT NOT NULL, request_id TEXT NOT NULL, operation TEXT NOT NULL,
            input_hash TEXT NOT NULL, visit_id TEXT, revision INTEGER,
            status TEXT NOT NULL, lease_id TEXT, lease_until TEXT, expires_at TEXT,
            PRIMARY KEY(user_id,request_id)
        );
        CREATE INDEX IF NOT EXISTS idx_tour_requests_visit ON tour_visit_requests(visit_id);
        """)
        columns = {row[1] for row in db.execute("PRAGMA table_info(tour_visits)")}
        for name, definition in (
            ("client_last_name", "TEXT"),
            ("sold", "INTEGER"),
            ("no_sale_reason", "TEXT"),
            ("client_reply", "TEXT"),
            ("seller_why", "TEXT"),
            ("diary_prompt", "TEXT"),
            ("diary_answers_json", "TEXT"),
        ):
            if name not in columns:
                db.execute(f"ALTER TABLE tour_visits ADD COLUMN {name} {definition}")


def _empty_analysis(revision, status):
    return {"context_revision": revision, "status": status, "summary": "", "strengths": "", "improvement": "", "next_practice": "", "recommended_steps": [], "provider": "hermes", "generated_at": None}


def _analysis(db, visit_id):
    row = db.execute("SELECT * FROM tour_visit_analyses WHERE visit_id=? ORDER BY context_revision DESC LIMIT 1", (visit_id,)).fetchone()
    if not row:
        return None
    result = json.loads(row["payload_json"]) if row["payload_json"] else _empty_analysis(row["context_revision"], row["status"])
    result["status"] = row["status"]
    return result


def _view(db, row, detail=True):
    result = {field: row[field] for field in SUMMARY_FIELDS}
    analysis = _analysis(db, row["id"])
    result["analysis_status"] = analysis["status"] if analysis else None
    if detail:
        result.update({field: row[field] for field in ("context", "created_at", "updated_at", "expires_at")})
        result["feedback"] = json.loads(row["feedback_json"]) if row["feedback_json"] else None
        result["analysis"] = analysis
        keys = row.keys()
        if "client_last_name" in keys:
            result["client_last_name"] = row["client_last_name"]
            result["sold"] = None if row["sold"] is None else bool(row["sold"])
            result["no_sale_reason"] = row["no_sale_reason"]
            result["client_reply"] = row["client_reply"]
            result["seller_why"] = row["seller_why"]
            result["diary_prompt"] = row["diary_prompt"]
        if "diary_answers_json" in keys:
            result["diary_answers"] = json.loads(row["diary_answers_json"]) if row["diary_answers_json"] else None
    return result


def _owned(db, user_id, visit_id, now):
    row = db.execute("SELECT * FROM tour_visits WHERE id=? AND user_id=? AND expires_at>?", (visit_id, user_id, stamp(now))).fetchone()
    if not row:
        problem(404, "visit_not_found", "La visita no existe o ya no está disponible.")
    return row


def get_visit(user_id: str, visit_id: str):
    with persistence.connect() as db:
        return _view(db, _owned(db, user_id, visit_id, utcnow()))


def _hash(payload):
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def _request(db, user_id, request_id, operation, payload, now):
    previous = db.execute("SELECT * FROM tour_visit_requests WHERE user_id=? AND request_id=?", (user_id, request_id)).fetchone()
    digest = _hash(payload)
    if previous and previous["status"] == "deleted" and previous["expires_at"] <= stamp(now):
        db.execute("DELETE FROM tour_visit_requests WHERE user_id=? AND request_id=?", (user_id, request_id))
        previous = None
    if previous:
        if previous["status"] == "deleted":
            problem(410, "request_deleted", "Esta solicitud pertenece a una visita eliminada.")
        if previous["operation"] != operation or previous["input_hash"] != digest:
            problem(409, "request_conflict", "La solicitud ya se usó con otros datos.")
        if previous["visit_id"]:
            record = db.execute("SELECT expires_at FROM tour_visits WHERE id=? AND user_id=?", (previous["visit_id"], user_id)).fetchone()
            if not record or record["expires_at"] <= stamp(now):
                problem(410, "request_deleted", "Esta solicitud pertenece a una visita eliminada.")
    return previous, digest


def _remember(db, user_id, request_id, operation, digest, visit_id, revision, status="ready", lease_id=None, lease_until=None):
    db.execute("""INSERT INTO tour_visit_requests (user_id,request_id,operation,input_hash,visit_id,revision,status,lease_id,lease_until)
        VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,request_id) DO UPDATE SET
        visit_id=excluded.visit_id, revision=excluded.revision,status=excluded.status,
        lease_id=excluded.lease_id,lease_until=excluded.lease_until""",
        (user_id, request_id, operation, digest, visit_id, revision, status, lease_id, lease_until))


def _validate_content(context, feedback):
    values = [context] + list((feedback or {}).values())
    if sum(len(item) for item in values) > 10000 or sum(len(item.encode("utf-8")) for item in values) > 24000:
        invalid("El contexto y feedback admiten juntos hasta 10000 caracteres y 24000 bytes UTF-8.")


def _past(value, now):
    if value is None or value > now or value <= now - timedelta(days=30):
        invalid("Confirma una fecha pasada dentro de los últimos 30 días.")
    return value


def _future(value, now):
    if value is None or value <= now:
        invalid("Elige una fecha y hora futuras.")
    return value


def _diary_instant(event_date: date, now: datetime, started_at: datetime | None = None) -> datetime:
    today = now.astimezone(CANCUN).date()
    if event_date > today or event_date < today - timedelta(days=30):
        invalid("El día de la visita tiene que ser hoy o de los últimos 30 días.")
    noon = datetime.combine(event_date, time(12, 0), tzinfo=CANCUN).astimezone(timezone.utc)
    instant = noon if noon <= now else now
    if started_at and instant <= started_at:
        if now <= started_at:
            invalid("La visita todavía no termina.")
        instant = now
    return instant


DIARY_ANSWER_LABELS = (
    ("happened", "¿Qué pasó?"),
    ("worked", "¿Qué funcionó?"),
    ("improve_next", "¿Qué mejorarías o harías después?"),
    ("learned", "¿Qué aprendiste hoy?"),
    ("extra", "¿Algo más que quieras aportar?"),
)


def _diary_answers(diary: SmartDiary) -> dict | None:
    if diary.branched:
        answers: dict = {"form": "bifurcado", "tour_type": diary.tour_type}
        if diary.sold:
            answers.update({
                "channel": diary.channel,
                "volume_usd": diary.volume_usd,
                "down_payment_pct": diary.down_payment_pct,
                "manager": diary.manager,
                "follow_up_date": diary.follow_up_date.isoformat() if diary.follow_up_date else None,
            })
            if diary.rep_name:
                answers["rep_name"] = diary.rep_name
            answers.update({
                "spp_enabled": diary.spp_enabled,
                "spp_amount": diary.spp_amount if diary.spp_enabled else None,
                "spiff_enabled": diary.spiff_enabled,
                "spiff_amount": diary.spiff_amount if diary.spiff_enabled else None,
            })
        if diary.notes:
            answers["notes"] = diary.notes
        return answers
    answers = {key: getattr(diary, key).strip() for key, _ in DIARY_ANSWER_LABELS}
    return answers if any(answers.values()) else None


def _money(value: float | None) -> str:
    if value is None:
        return ""
    return f"USD {value:,.2f}".replace(".00", "")


def _diary_feedback(diary: SmartDiary) -> dict:
    name = diary.client_last_name.strip()
    if diary.sold:
        happened = f"Vendí. Familia {name}." if name else "Vendí."
        if diary.branched:
            happened = f"Venta. Tour {TOUR_TYPE_LABEL[diary.tour_type]}, canal {CHANNEL_LABEL[diary.channel]}, volumen {_money(diary.volume_usd)}."
    else:
        happened = diary.seller_why.strip()
    return {"happened": diary.happened.strip() or happened, "worked": diary.worked.strip(), "improve_next": diary.improve_next.strip()}


def _bonus_text(label: str, enabled: bool | None, amount: float | None) -> str:
    if enabled is True:
        return f" {label}: sí" + (f", {_money(amount)}." if amount is not None else ".")
    if enabled is False:
        return f" {label}: no."
    return ""


def _diary_context(diary: SmartDiary) -> str:
    name = diary.client_last_name.strip()
    family = f" Familia {name}." if name else ""
    if diary.branched:
        # Contexto para el Coach y el análisis; la pantalla muestra «Lo que registraste» en lugar de este texto.
        if diary.sold:
            base = (
                f"Smart Diary. Venta. Fecha de venta {diary.event_date.isoformat()}. Tipo de tour: {TOUR_TYPE_LABEL[diary.tour_type]}."
                f" Canal: {CHANNEL_LABEL[diary.channel]}. Volumen: {_money(diary.volume_usd)}. Enganche: {diary.down_payment_pct:g}%."
                f" Manager: {diary.manager}." + (f" Nombre del rep: {diary.rep_name}." if diary.rep_name else "")
                + f" Follow up: {diary.follow_up_date.isoformat()}."
                + _bonus_text("SPP", diary.spp_enabled, diary.spp_amount) + _bonus_text("Spiff", diary.spiff_enabled, diary.spiff_amount)
            )
        else:
            base = (
                f"Smart Diary. No venta. Fecha de tour {diary.event_date.isoformat()}. Tipo de tour: {TOUR_TYPE_LABEL[diary.tour_type]}."
                f" Motivo: {NO_SALE_REASON_LABEL[diary.no_sale_reason]}. {diary.seller_why.strip()}"
            )
        if diary.notes:
            base += f" {'Notas' if diary.sold else 'Nota'}: {diary.notes}"
        return base
    if diary.sold:
        return _with_diary_answers(f"Smart Diary. Vendí.{family} Día {diary.event_date.isoformat()}.", diary)
    base = f"Smart Diary. No vendí.{family} Motivo: {diary.no_sale_reason}. Respuesta: {diary.client_reply}. {diary.seller_why.strip()}"
    return _with_diary_answers(base, diary)


def _with_diary_answers(base: str, diary: SmartDiary) -> str:
    # Lo aprendido y el aporte extra van al contexto para que el Coach y el análisis los lean.
    parts = [base]
    for key in ("learned", "extra"):
        value = getattr(diary, key).strip()
        if value:
            label = dict(DIARY_ANSWER_LABELS)[key]
            parts.append(f"{label} {value}")
    return "\n\n".join(parts)


def _diary_columns(diary: SmartDiary, prompt: str) -> dict:
    return {
        "client_last_name": diary.client_last_name.strip(),
        "sold": 1 if diary.sold else 0,
        "no_sale_reason": None if diary.sold else diary.no_sale_reason,
        "client_reply": None if diary.sold else diary.client_reply,
        "seller_why": "" if diary.sold else diary.seller_why.strip(),
        "diary_prompt": prompt,
        "title": diary.title.strip() or diary.client_last_name.strip() or (("Venta" if diary.sold else "No venta") if diary.branched else "Smart Diary"),
        "diary_answers_json": json.dumps(_diary_answers(diary), ensure_ascii=False) if _diary_answers(diary) else None,
    }


def _write(db, record):
    columns = list(record)
    db.execute(f"INSERT INTO tour_visits ({','.join(columns)}) VALUES ({','.join('?' for _ in columns)})", tuple(record.values()))


def create_visit(user_id: str, payload: CreateVisit):
    now = utcnow()
    request_id = str(payload.request_id)
    data = payload.model_dump(mode="json", exclude_unset=True)
    with persistence.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        previous, digest = _request(db, user_id, request_id, "create", data, now)
        if previous:
            return _view(db, _owned(db, user_id, previous["visit_id"], now)), False
        feedback = payload.feedback.model_dump() if payload.feedback else None
        if payload.diary and payload.intent != "reflect":
            invalid()
        if payload.intent == "start":
            if "feedback" in payload.model_fields_set or (payload.scheduled_at and payload.scheduled_at > now):
                invalid()
            event, status = now, "in_progress"
        elif payload.intent == "schedule":
            if "feedback" in payload.model_fields_set:
                invalid()
            event, status = _future(payload.scheduled_at, now), "scheduled"
        else:
            if payload.diary:
                event = _diary_instant(payload.diary.event_date, now)
                feedback = _diary_feedback(payload.diary)
                status = "completed"
            else:
                if feedback is None:
                    invalid("Registra qué pasó en la visita.")
                event, status = _past(payload.scheduled_at, now), "completed"
        context = _diary_context(payload.diary) if payload.diary else payload.context
        _validate_content(context, feedback)
        diary_values = _diary_columns(payload.diary, build_diary_prompt(payload.diary)) if payload.diary else {}
        record = {"id": str(uuid4()), "user_id": user_id, "title": diary_values.get("title") or payload.title or "", "status": status,
            "scheduled_at": stamp(event) if status == "scheduled" else None,
            "started_at": stamp(event) if status == "in_progress" else None,
            "completed_at": stamp(event) if status == "completed" else None, "cancelled_at": None,
            "event_date": payload.diary.event_date.isoformat() if payload.diary else event.astimezone(CANCUN).date().isoformat(), "context": context,
            "feedback_json": json.dumps(feedback, ensure_ascii=False) if feedback else None,
            "revision": 1, "created_at": stamp(now), "updated_at": stamp(now), "expires_at": stamp(event + timedelta(days=30)),
            **{key: value for key, value in diary_values.items() if key != "title"}}
        _write(db, record)
        _remember(db, user_id, request_id, "create", digest, record["id"], 1)
        return _view(db, record), True


def _revision(row, expected):
    if row["revision"] != expected:
        problem(409, "visit_conflict", "La visita cambió. Recarga antes de guardar.")


def update_visit(user_id: str, visit_id: str, payload: UpdateVisit):
    now = utcnow()
    data = payload.model_dump(mode="json", exclude_unset=True)
    operation = "update:" + visit_id
    with persistence.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = _owned(db, user_id, visit_id, now)
        previous, digest = _request(db, user_id, str(payload.request_id), operation, data, now)
        if previous:
            return _view(db, row)
        _revision(row, payload.expected_revision)
        record = dict(row)
        if record["status"] == "cancelled":
            invalid("Una visita cancelada sólo se puede consultar o eliminar.")
        allowed = {"request_id", "expected_revision", "action"}
        if payload.action == "edit":
            allowed.update({"title", "context"})
            if row["status"] == "scheduled":
                allowed.add("scheduled_at")
            if row["status"] == "completed":
                allowed.add("feedback")
        elif payload.action == "reflect":
            allowed.update({"feedback", "completed_at", "diary"})
        if payload.model_fields_set - allowed:
            invalid()
        if any(data.get(field) is None for field in payload.model_fields_set - {"request_id", "expected_revision", "action"}):
            invalid("Los campos enviados no pueden ser nulos.")
        if payload.action == "edit":
            if not payload.model_fields_set - {"request_id", "expected_revision", "action"}:
                invalid("Selecciona qué quieres editar.")
            for key in ("title", "context"):
                if key in payload.model_fields_set:
                    record[key] = getattr(payload, key)
            if "scheduled_at" in payload.model_fields_set:
                event = _future(payload.scheduled_at, now)
                record.update(scheduled_at=stamp(event), event_date=event.astimezone(CANCUN).date().isoformat(), expires_at=stamp(event + timedelta(days=30)))
            if "feedback" in payload.model_fields_set:
                record["feedback_json"] = json.dumps(payload.feedback.model_dump(), ensure_ascii=False)
        elif payload.action == "start":
            if row["status"] != "scheduled":
                invalid("Sólo se puede iniciar una visita programada.")
            record.update(status="in_progress", started_at=stamp(now), event_date=now.astimezone(CANCUN).date().isoformat(), expires_at=stamp(now + timedelta(days=30)))
        elif payload.action == "reflect":
            if payload.diary:
                if row["status"] not in {"scheduled", "in_progress"}:
                    invalid()
                started = datetime.fromisoformat(row["started_at"]) if row["started_at"] else None
                event = _diary_instant(payload.diary.event_date, now, started)
                feedback = _diary_feedback(payload.diary)
                record.update(status="completed", completed_at=stamp(event), feedback_json=json.dumps(feedback, ensure_ascii=False), context=_diary_context(payload.diary), event_date=payload.diary.event_date.isoformat(), expires_at=stamp(event + timedelta(days=30)), **{key: value for key, value in _diary_columns(payload.diary, build_diary_prompt(payload.diary)).items()})
            else:
                if row["status"] not in {"scheduled", "in_progress"} or payload.feedback is None:
                    invalid()
                event = _past(payload.completed_at, now)
                if row["started_at"] and event <= datetime.fromisoformat(row["started_at"]):
                    invalid("La finalización debe ser posterior al inicio.")
                record.update(status="completed", completed_at=stamp(event), feedback_json=json.dumps(payload.feedback.model_dump(), ensure_ascii=False), expires_at=stamp(event + timedelta(days=30)))
                if not row["started_at"]:
                    record["event_date"] = event.astimezone(CANCUN).date().isoformat()
        elif payload.action == "cancel":
            if row["status"] not in {"scheduled", "in_progress"}:
                invalid("Sólo puedes cancelar una visita programada o en curso.")
            record.update(status="cancelled", cancelled_at=stamp(now), expires_at=stamp(now + timedelta(days=30)))
        _validate_content(record["context"], json.loads(record["feedback_json"]) if record["feedback_json"] else None)
        record.update(revision=row["revision"] + 1, updated_at=stamp(now))
        fields = [key for key in record if key not in {"id", "user_id"}]
        db.execute(f"UPDATE tour_visits SET {','.join(key+'=?' for key in fields)} WHERE id=? AND user_id=?", tuple(record[key] for key in fields) + (visit_id, user_id))
        db.execute("UPDATE tour_visit_analyses SET status='stale', lease_id=NULL, lease_until=NULL WHERE visit_id=?", (visit_id,))
        _remember(db, user_id, str(payload.request_id), operation, digest, visit_id, record["revision"])
        return _view(db, record)


def _remove(db, visit_id, now):
    # Explicit transaction covers all children; legacy connections have FK enforcement off.
    db.execute("DELETE FROM tour_visit_analyses WHERE visit_id=?", (visit_id,))
    db.execute("UPDATE tour_visit_requests SET status='deleted',visit_id=NULL,revision=NULL,lease_id=NULL,lease_until=NULL,expires_at=? WHERE visit_id=?", (stamp(now + timedelta(days=31)), visit_id))
    db.execute("DELETE FROM tour_visits WHERE id=?", (visit_id,))


def delete_visit(user_id: str, visit_id: str, payload: Mutation):
    now = utcnow()
    with persistence.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        operation = "delete:" + visit_id
        previous, digest = _request(db, user_id, str(payload.request_id), operation, payload.model_dump(mode="json"), now)
        row = _owned(db, user_id, visit_id, now)
        _revision(row, payload.expected_revision)
        _remember(db, user_id, str(payload.request_id), operation, digest, visit_id, row["revision"])
        _remove(db, visit_id, now)
    return {"deleted": True, "id": visit_id}


def list_visits(user_id: str, start: date, end: date, limit=50, cursor=None):
    if end < start or (end - start).days > 92:
        invalid("El rango debe abarcar de 1 a 93 días.")
    scope = _hash([user_id, start.isoformat(), end.isoformat()])
    after = None
    if cursor:
        try:
            if len(cursor) > 2000:
                raise ValueError()
            token = json.loads(base64.urlsafe_b64decode(cursor.encode()))
            after = token["after"]
            if token["scope"] != scope or not isinstance(after, list) or len(after) != 3 or not all(isinstance(item, str) for item in after):
                raise ValueError()
            date.fromisoformat(after[0])
            datetime.fromisoformat(after[1])
            UUID(after[2])
        except (ValueError, TypeError, KeyError, UnicodeError):
            invalid("El cursor no corresponde a este rango o cuenta.")
    order_time = "COALESCE(started_at,completed_at,scheduled_at,created_at)"
    sql = "SELECT * FROM tour_visits WHERE user_id=? AND event_date>=? AND event_date<=? AND expires_at>?"
    args = [user_id, start.isoformat(), end.isoformat(), stamp(utcnow())]
    if after:
        sql += f" AND (event_date,{order_time},id)>(?,?,?)"
        args.extend(after)
    sql += f" ORDER BY event_date,{order_time},id LIMIT ?"
    args.append(limit + 1)
    with persistence.connect() as db:
        rows = db.execute(sql, args).fetchall()
        page = rows[:limit]
        next_cursor = None
        if len(rows) > limit:
            last = page[-1]
            token = {"scope": scope, "after": [last["event_date"], last["started_at"] or last["completed_at"] or last["scheduled_at"] or last["created_at"], last["id"]]}
            next_cursor = base64.urlsafe_b64encode(json.dumps(token, separators=(",", ":")).encode()).decode()
        return {"visits": [_view(db, row, False) for row in page], "next_cursor": next_cursor}


def begin_analysis(user_id: str, visit_id: str, payload: Mutation):
    now = utcnow()
    with persistence.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = _owned(db, user_id, visit_id, now)
        if row["status"] == "cancelled":
            invalid("Una visita cancelada sólo se puede consultar o eliminar.")
        operation = "analysis:" + visit_id
        previous, digest = _request(db, user_id, str(payload.request_id), operation, payload.model_dump(mode="json"), now)
        _revision(row, payload.expected_revision)
        current = db.execute("SELECT * FROM tour_visit_analyses WHERE visit_id=? AND context_revision=?", (visit_id, row["revision"])).fetchone()
        if previous and previous["status"] == "ready" and current and current["status"] == "ready":
            return _view(db, row), None, _analysis(db, visit_id)
        if current and current["status"] == "pending" and current["lease_until"] > stamp(now):
            problem(429, "coach_busy", "El análisis sigue en curso. Intenta de nuevo en unos segundos.")
        lease_id = str(uuid4())
        lease_until = stamp(now + timedelta(seconds=LEASE_SECONDS))
        db.execute("""INSERT INTO tour_visit_analyses(visit_id,context_revision,status,lease_id,lease_until)
            VALUES(?,?,'pending',?,?) ON CONFLICT(visit_id,context_revision) DO UPDATE SET
            status='pending',payload_json=NULL,lease_id=excluded.lease_id,lease_until=excluded.lease_until""", (visit_id, row["revision"], lease_id, lease_until))
        _remember(db, user_id, str(payload.request_id), operation, digest, visit_id, row["revision"], "pending", lease_id, lease_until)
        return _view(db, row), lease_id, None


def finish_analysis(user_id: str, visit_id: str, revision: int, lease_id: str, analysis: dict | None):
    now = utcnow()
    with persistence.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = _owned(db, user_id, visit_id, now)
        _revision(row, revision)
        current = db.execute("SELECT * FROM tour_visit_analyses WHERE visit_id=? AND context_revision=?", (visit_id, revision)).fetchone()
        if not current or current["lease_id"] != lease_id or current["status"] != "pending":
            problem(409, "visit_conflict", "El análisis ya no corresponde a esta revisión. Intenta de nuevo.")
        status = "ready" if analysis else "failed"
        if analysis:
            analysis = {**analysis, "context_revision": revision, "status": "ready", "provider": "hermes", "generated_at": stamp(now)}
        db.execute("UPDATE tour_visit_analyses SET status=?,payload_json=?,lease_id=NULL,lease_until=NULL WHERE visit_id=? AND context_revision=?", (status, json.dumps(analysis, ensure_ascii=False) if analysis else None, visit_id, revision))
        db.execute("UPDATE tour_visit_requests SET status=?,lease_id=NULL,lease_until=NULL WHERE user_id=? AND lease_id=?", (status, user_id, lease_id))
        return analysis or _empty_analysis(revision, status)


TOUR_TYPE_TO_OUTCOME = {
    "Q": "qualified",
    "CT": "close_today",
    "NQ": "not_qualified",
    "sin_tour": "no_tour",
}


def _visit_metric_entry(row) -> dict | None:
    """Convierte una visita completada de Smart Diary en un registro de actividad para métricas y Home."""
    if row["status"] != "completed":
        return None
    keys = row.keys()
    raw_sold = row["sold"] if "sold" in keys else None
    answers = {}
    if "diary_answers_json" in keys and row["diary_answers_json"]:
        try:
            parsed = json.loads(row["diary_answers_json"])
            if isinstance(parsed, dict):
                answers = parsed
        except (TypeError, ValueError):
            answers = {}
    if raw_sold is None and answers.get("form") != "bifurcado":
        return None
    sold = bool(raw_sold)
    tour_type = answers.get("tour_type") or ("Q" if sold else "Q")
    tour_outcome = "qualified" if sold else TOUR_TYPE_TO_OUTCOME.get(tour_type, "qualified")
    raw_channel = answers.get("channel")
    channel = raw_channel if raw_channel in ("agency", "partners") else None
    try:
        volume = float(answers.get("volume_usd") or 0) if sold else 0.0
    except (TypeError, ValueError):
        volume = 0.0
    down_payment_pct = None
    if sold and answers.get("down_payment_pct") is not None:
        try:
            down_payment_pct = float(answers["down_payment_pct"])
        except (TypeError, ValueError):
            down_payment_pct = None
    spp_amount = 0.0
    if sold and answers.get("spp_enabled") and answers.get("spp_amount") is not None:
        try:
            spp_amount = float(answers["spp_amount"])
        except (TypeError, ValueError):
            spp_amount = 0.0
    spiff_amount = 0.0
    if sold and answers.get("spiff_enabled") and answers.get("spiff_amount") is not None:
        try:
            spiff_amount = float(answers["spiff_amount"])
        except (TypeError, ValueError):
            spiff_amount = 0.0
    follow_ups = []
    fu_date = answers.get("follow_up_date")
    if isinstance(fu_date, str) and len(fu_date) == 10:
        label = (row["title"] or "").strip() or "Venta Smart Diary"
        follow_ups.append({"follow_up_date": fu_date, "note": f"Seguimiento · {label}"})
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "source": "tour_visit",
        "date": row["event_date"],
        "tour_type": tour_type,
        "tour_outcome": tour_outcome,
        "sales_outcome": "sold" if sold else "no_sale",
        "number_of_sales": 1 if sold else 0,
        "sales_volume": volume,
        "channel": channel,
        "down_payment_pct": down_payment_pct,
        "manager_to_name": answers.get("manager") or None,
        "rep_name": answers.get("rep_name") or None,
        "spp_amount": spp_amount,
        "spiff_amount": spiff_amount,
        "no_sale_reason": row["no_sale_reason"] if "no_sale_reason" in keys else None,
        "notes": answers.get("notes") or "",
        "follow_ups": follow_ups,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def metric_entries_for_user(user_id: str, start: str | None = None, end: str | None = None) -> list[dict]:
    now = stamp(utcnow())
    sql = "SELECT * FROM tour_visits WHERE user_id=? AND status='completed' AND expires_at>?"
    params: list = [user_id, now]
    if start:
        sql += " AND event_date>=?"
        params.append(start)
    if end:
        sql += " AND event_date<=?"
        params.append(end)
    sql += " ORDER BY event_date DESC, created_at DESC, id DESC"
    with persistence.connect() as db:
        rows = db.execute(sql, params).fetchall()
    entries = []
    for row in rows:
        item = _visit_metric_entry(row)
        if item is not None:
            entries.append(item)
    return entries


def metric_entries_for_users(user_ids: list[str]) -> list[dict]:
    if not user_ids:
        return []
    now = stamp(utcnow())
    placeholders = ",".join("?" for _ in user_ids)
    sql = f"SELECT * FROM tour_visits WHERE user_id IN ({placeholders}) AND status='completed' AND expires_at>? ORDER BY event_date DESC, created_at DESC, id DESC"
    with persistence.connect() as db:
        rows = db.execute(sql, [*user_ids, now]).fetchall()
    entries = []
    for row in rows:
        item = _visit_metric_entry(row)
        if item is not None:
            entries.append(item)
    return entries


def purge_expired(now: datetime | None = None) -> dict[str, int]:
    now = now or utcnow()
    with persistence.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        rows = db.execute("SELECT id FROM tour_visits WHERE expires_at<=?", (stamp(now),)).fetchall()
        for row in rows:
            _remove(db, row["id"], now)
        requests = db.execute("DELETE FROM tour_visit_requests WHERE status='deleted' AND expires_at<=?", (stamp(now),)).rowcount
    return {"visits_deleted": len(rows), "requests_deleted": requests}


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="V1 visit retention maintenance")
    parser.add_argument("--purge", required=True, action="store_true")
    parser.parse_args()
    print(json.dumps(purge_expired()))
