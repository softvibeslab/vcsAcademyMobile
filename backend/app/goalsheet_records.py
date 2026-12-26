"""Varios tours de Goal Sheet por día.

La tabla vieja `goalsheet_entries` no se modifica: la migración copia cada fila
como el registro 1 de su día y se puede repetir. Un registro nuevo es un tour
con como máximo una venta (`number_of_sales` 1 o 0). Los registros migrados
conservan un `number_of_sales` mayor que 1 si así estaban; las métricas cuentan
ese registro como una sola venta y suman su volumen una vez.
"""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from backend.app import persistence

CANCUN = ZoneInfo("America/Cancun")
DAILY_CAP = 30
CHANNELS = {"agency", "partners"}
OUTCOMES = {"qualified", "close_today", "not_qualified", "no_tour"}
REQUEST_RE = re.compile(r"^[A-Za-z0-9_-]{8,80}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

MIGRATE_SQL = """
INSERT OR IGNORE INTO goalsheet_records (
    id, user_id, entry_date, seq, payload_json, request_id, created_at, updated_at, deleted_at
)
SELECT id, user_id, entry_date, 1, payload_json, NULL, created_at, updated_at, NULL
FROM goalsheet_entries
"""


def cancun_today() -> date:
    return datetime.now(CANCUN).date()


def parse_entry_date(value: Any, *, reject_future: bool = True) -> str:
    if not isinstance(value, str) or not DATE_RE.match(value):
        raise HTTPException(status_code=400, detail="La fecha no es válida.")
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        raise HTTPException(status_code=400, detail="La fecha no es válida.") from None
    if parsed.isoformat() != value:
        raise HTTPException(status_code=400, detail="La fecha no es válida.")
    if reject_future and parsed > cancun_today():
        raise HTTPException(status_code=400, detail="No puedes registrar una fecha futura.")
    return parsed.isoformat()


def clean_request_id(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    if not REQUEST_RE.match(text):
        raise HTTPException(status_code=400, detail="El identificador de envío no es válido.")
    return text


def channel_of(entry: dict[str, Any]) -> str | None:
    value = entry.get("channel")
    return value if value in CHANNELS else None


def has_sale(entry: dict[str, Any]) -> bool:
    """Una venta por registro. Un número antiguo mayor que 1 sigue siendo una venta."""
    if entry.get("tour_outcome") == "no_tour":
        return False
    if entry.get("sales_outcome") == "sold":
        return True
    try:
        return int(entry.get("number_of_sales") or 0) > 0
    except (TypeError, ValueError):
        return False


def is_qualified(entry: dict[str, Any]) -> bool:
    outcome = entry.get("tour_outcome")
    if outcome in {"qualified", "close_today"}:
        return True
    return outcome == "not_qualified" and has_sale(entry)


def volume_of(entry: dict[str, Any]) -> float:
    if not has_sale(entry):
        return 0.0
    try:
        return float(entry.get("sales_volume") or 0)
    except (TypeError, ValueError):
        return 0.0


def _bucket(rows: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "qualified_tours": sum(1 for entry in rows if is_qualified(entry)),
        "sales_count": sum(1 for entry in rows if has_sale(entry)),
        "volume": sum(volume_of(entry) for entry in rows),
    }


def _num(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def calculate_metrics(entries: list[dict[str, Any]]) -> dict[str, Any]:
    qualified = sum(1 for entry in entries if is_qualified(entry))
    sales = sum(1 for entry in entries if has_sale(entry))
    volume = sum(volume_of(entry) for entry in entries)
    q_tours = sum(1 for entry in entries if entry.get("tour_outcome") == "qualified")
    ct_tours = sum(1 for entry in entries if entry.get("tour_outcome") == "close_today")
    nq_tours = sum(1 for entry in entries if entry.get("tour_outcome") == "not_qualified")
    no_tour_count = sum(1 for entry in entries if entry.get("tour_outcome") == "no_tour")
    total_tours = sum(1 for entry in entries if entry.get("tour_outcome") != "no_tour")
    down_payments = [
        _num(entry.get("down_payment_pct"))
        for entry in entries
        if has_sale(entry) and entry.get("down_payment_pct") is not None
    ]
    avg_down_payment_pct = round(sum(down_payments) / len(down_payments), 1) if down_payments else 0.0
    spp_total = round(sum(_num(entry.get("spp_amount")) for entry in entries if has_sale(entry)), 2)
    spiff_total = round(sum(_num(entry.get("spiff_amount")) for entry in entries if has_sale(entry)), 2)
    channels = {
        "agency": _bucket([entry for entry in entries if channel_of(entry) == "agency"]),
        "partners": _bucket([entry for entry in entries if channel_of(entry) == "partners"]),
    }
    unassigned = [
        entry for entry in entries if channel_of(entry) is None and entry.get("tour_outcome") != "no_tour"
    ]
    if unassigned:
        channels["unassigned"] = _bucket(unassigned)
    return {
        "qualified_tours": qualified,
        "total_tours": total_tours,
        "q_tours": q_tours,
        "ct_tours": ct_tours,
        "nq_tours": nq_tours,
        "no_tour_count": no_tour_count,
        "sales_count": sales,
        "volume": volume,
        "closing_percent": 0 if qualified == 0 else round((sales / qualified) * 100),
        "vpg": 0 if qualified == 0 else round(volume / qualified),
        "avg_down_payment_pct": avg_down_payment_pct,
        "spp_total": spp_total,
        "spiff_total": spiff_total,
        "records": len(entries),
        "channels": channels,
    }


def prepare_entry(data: dict[str, Any]) -> dict[str, Any]:
    """Acepta `number_of_sales` de un cliente viejo y lo deja en 1 si hubo venta."""
    outcome = data.get("tour_outcome")
    sales = data.get("sales_outcome")
    if outcome not in OUTCOMES:
        raise HTTPException(status_code=400, detail="El tipo de tour no es válido.")
    if sales not in {"sold", "no_sale"}:
        raise HTTPException(status_code=400, detail="Indica si hubo venta.")
    try:
        volume = float(data.get("sales_volume") or 0)
        count = int(data.get("number_of_sales") or 0)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="El volumen y el número de ventas no pueden ser negativos.") from None
    if volume < 0 or count < 0:
        raise HTTPException(status_code=400, detail="El volumen y el número de ventas no pueden ser negativos.")
    if count > 0 and sales != "sold":
        raise HTTPException(status_code=400, detail="Si hay ventas, el resultado tiene que ser venta.")
    channel = data.get("channel")
    if channel in ("", None):
        channel = None
    elif channel not in CHANNELS:
        raise HTTPException(status_code=400, detail="El canal debe ser Agencia o Socios.")
    follow_ups = data.get("follow_ups") or []
    if not isinstance(follow_ups, list):
        raise HTTPException(status_code=400, detail="Los seguimientos no son válidos.")
    sold = sales == "sold"
    prepared = {
        "date": parse_entry_date(data.get("date")),
        "tour_outcome": outcome,
        "sales_outcome": sales,
        "sales_volume": round(volume, 2) if sold else 0.0,
        "number_of_sales": 1 if sold else 0,
        "channel": channel,
        "manager_to_name": data.get("manager_to_name") or None,
        "no_sale_reason": None if sold else (data.get("no_sale_reason") or None),
        "notes": data.get("notes") or "",
        "follow_ups": follow_ups,
    }
    if data.get("smart_agent_insight"):
        prepared["smart_agent_insight"] = data["smart_agent_insight"]
    return prepared


def _fingerprint(data: dict[str, Any]) -> str:
    canonical = {
        "date": data.get("date"),
        "tour_outcome": data.get("tour_outcome"),
        "sales_outcome": data.get("sales_outcome"),
        "sales_volume": round(float(data.get("sales_volume") or 0), 2),
        "number_of_sales": int(data.get("number_of_sales") or 0),
        "channel": channel_of(data),
        "manager_to_name": data.get("manager_to_name") or None,
        "no_sale_reason": data.get("no_sale_reason") or None,
        "notes": data.get("notes") or "",
        "follow_ups": data.get("follow_ups") or [],
    }
    return persistence.json_dumps(canonical)


def public_entry(row: Any) -> dict[str, Any]:
    payload = persistence.json_loads(row["payload_json"], {})
    if not isinstance(payload, dict):
        payload = {}
    payload["id"] = row["id"]
    payload["user_id"] = row["user_id"]
    payload["date"] = row["entry_date"]
    payload["seq"] = row["seq"]
    payload["updated_at"] = row["updated_at"]
    payload["channel"] = channel_of(payload)
    return payload


def migrate_goalsheet_records() -> dict[str, int]:
    """Copia filas viejas sin pisarlas ni borrar la tabla de origen."""
    with persistence.connect() as db:
        source = db.execute("SELECT COUNT(*) AS n FROM goalsheet_entries").fetchone()["n"]
        db.execute(MIGRATE_SQL)
        migrated = db.execute(
            "SELECT COUNT(*) AS n FROM goalsheet_records WHERE id IN (SELECT id FROM goalsheet_entries)"
        ).fetchone()["n"]
        source_after = db.execute("SELECT COUNT(*) AS n FROM goalsheet_entries").fetchone()["n"]
    return {"source_rows": source, "migrated_rows": migrated, "source_rows_after": source_after}


def _transaction(fn):
    db = persistence.connect()
    try:
        db.execute("BEGIN IMMEDIATE")
        result = fn(db)
        db.commit()
        return result
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def _active(db, user_id: str, entry_date: str):
    return db.execute(
        """
        SELECT * FROM goalsheet_records
        WHERE user_id = ? AND entry_date = ? AND deleted_at IS NULL
        ORDER BY seq ASC
        """,
        (user_id, entry_date),
    ).fetchall()


def _assert_room(db, user_id: str, entry_date: str, outcome: str, ignore_id: str | None = None) -> None:
    rows = [row for row in _active(db, user_id, entry_date) if row["id"] != ignore_id]
    if outcome == "no_tour" and rows:
        raise HTTPException(status_code=400, detail="Sin tour solo puede usarse cuando ese día no tiene otros tours.")
    for row in rows:
        if persistence.json_loads(row["payload_json"], {}).get("tour_outcome") == "no_tour":
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "day_marked_no_tour",
                    "message": "Este día está marcado como Sin tour. Quítalo para registrar un tour.",
                    "entry_id": row["id"],
                },
            )
    if len(rows) >= DAILY_CAP:
        raise HTTPException(status_code=400, detail="Este día ya tiene 30 tours. Elimina uno para registrar otro.")


def _insert(db, user_id: str, prepared: dict[str, Any], request_id: str | None, preferred_id: str | None = None) -> dict[str, Any]:
    now = datetime.utcnow().isoformat()
    seq = db.execute(
        "SELECT COALESCE(MAX(seq), 0) AS n FROM goalsheet_records WHERE user_id = ? AND entry_date = ?",
        (user_id, prepared["date"]),
    ).fetchone()["n"] + 1
    entry_id = preferred_id or f"gs_{uuid4().hex}"
    if db.execute("SELECT 1 FROM goalsheet_records WHERE id = ?", (entry_id,)).fetchone():
        entry_id = f"gs_{uuid4().hex}"
    payload = {**prepared, "id": entry_id, "user_id": user_id, "seq": seq, "updated_at": now}
    db.execute(
        """
        INSERT INTO goalsheet_records (
            id, user_id, entry_date, seq, payload_json, request_id, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
        """,
        (entry_id, user_id, prepared["date"], seq, persistence.json_dumps(payload), request_id, now, now),
    )
    return payload


def _update_row(db, row, prepared: dict[str, Any]) -> dict[str, Any]:
    now = datetime.utcnow().isoformat()
    seq = row["seq"]
    if row["entry_date"] != prepared["date"]:
        seq = db.execute(
            "SELECT COALESCE(MAX(seq), 0) AS n FROM goalsheet_records WHERE user_id = ? AND entry_date = ?",
            (row["user_id"], prepared["date"]),
        ).fetchone()["n"] + 1
    payload = {**prepared, "id": row["id"], "user_id": row["user_id"], "seq": seq, "updated_at": now}
    db.execute(
        """
        UPDATE goalsheet_records
        SET entry_date = ?, seq = ?, payload_json = ?, updated_at = ?
        WHERE id = ?
        """,
        (prepared["date"], seq, persistence.json_dumps(payload), now, row["id"]),
    )
    return payload


def _owned(db, user_id: str, record_id: str):
    row = db.execute("SELECT * FROM goalsheet_records WHERE id = ?", (record_id,)).fetchone()
    if not row or row["user_id"] != user_id or row["deleted_at"]:
        raise HTTPException(status_code=404, detail="No encontramos ese tour.")
    return row


def create_record(user_id: str, data: dict[str, Any], request_id: Any) -> tuple[dict[str, Any], bool]:
    request_id = clean_request_id(request_id)
    if not request_id:
        raise HTTPException(status_code=400, detail="El identificador de envío no es válido.")
    prepared = prepare_entry(data)

    def work(db):
        existing = db.execute(
            "SELECT * FROM goalsheet_records WHERE user_id = ? AND request_id = ?",
            (user_id, request_id),
        ).fetchone()
        if existing:
            current = public_entry(existing)
            if _fingerprint(current) != _fingerprint(prepared):
                raise HTTPException(status_code=409, detail="Ese envío ya se usó con otros datos.")
            return current, False
        _assert_room(db, user_id, prepared["date"], prepared["tour_outcome"])
        return _insert(db, user_id, prepared, request_id), True

    return _transaction(work)


def update_record(user_id: str, record_id: str, data: dict[str, Any]) -> dict[str, Any]:
    prepared = prepare_entry(data)

    def work(db):
        row = _owned(db, user_id, record_id)
        _assert_room(db, user_id, prepared["date"], prepared["tour_outcome"], ignore_id=record_id)
        return _update_row(db, row, prepared)

    return _transaction(work)


def delete_record(user_id: str, record_id: str) -> dict[str, Any]:
    def work(db):
        row = _owned(db, user_id, record_id)
        now = datetime.utcnow().isoformat()
        db.execute(
            "UPDATE goalsheet_records SET deleted_at = ?, updated_at = ? WHERE id = ?",
            (now, now, record_id),
        )
        return public_entry(row)

    return _transaction(work)


def legacy_save(user_id: str, data: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """Sin id ni request_id: día vacío crea el primero; un solo registro se reemplaza; varios actualizan el primero."""
    prepared = prepare_entry(data)

    def work(db):
        rows = _active(db, user_id, prepared["date"])
        if not rows:
            saved = _insert(db, user_id, prepared, None, f"gs_{user_id}_{prepared['date']}")
            return saved, False
        _assert_room(db, user_id, prepared["date"], prepared["tour_outcome"], ignore_id=rows[0]["id"])
        return _update_row(db, rows[0], prepared), len(rows) > 1

    return _transaction(work)


def create_batch(user_id: str, request_id: Any, entries: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], bool]:
    request_id = clean_request_id(request_id)
    if not request_id:
        raise HTTPException(status_code=400, detail="El identificador de envío no es válido.")
    if not entries or len(entries) > 100:
        raise HTTPException(status_code=400, detail="El lote debe tener entre 1 y 100 tours.")
    prepared = [prepare_entry(item) for item in entries]
    fingerprint = persistence.json_dumps([_fingerprint(item) for item in prepared])

    def work(db):
        existing = db.execute(
            "SELECT * FROM goalsheet_batches WHERE user_id = ? AND request_id = ?",
            (user_id, request_id),
        ).fetchone()
        if existing:
            if existing["fingerprint"] != fingerprint:
                raise HTTPException(status_code=409, detail="Ese envío ya se usó con otros datos.")
            records = []
            for entry_id in persistence.json_loads(existing["record_ids_json"], []):
                row = db.execute(
                    "SELECT * FROM goalsheet_records WHERE id = ? AND user_id = ? AND deleted_at IS NULL",
                    (entry_id, user_id),
                ).fetchone()
                if row:
                    records.append(public_entry(row))
            return records, True
        grouped: dict[str, list[dict[str, Any]]] = {}
        for item in prepared:
            grouped.setdefault(item["date"], []).append(item)
        for entry_date, items in grouped.items():
            rows = _active(db, user_id, entry_date)
            outcomes = [persistence.json_loads(row["payload_json"], {}).get("tour_outcome") for row in rows]
            new_outcomes = [item["tour_outcome"] for item in items]
            if "no_tour" in outcomes + new_outcomes and len(rows) + len(items) > 1:
                blocker = next((row for row in rows if persistence.json_loads(row["payload_json"], {}).get("tour_outcome") == "no_tour"), None)
                if blocker and any(item != "no_tour" for item in new_outcomes):
                    raise HTTPException(
                        status_code=409,
                        detail={
                            "code": "day_marked_no_tour",
                            "message": "Este día está marcado como Sin tour. Quítalo para registrar un tour.",
                            "entry_id": blocker["id"],
                        },
                    )
                raise HTTPException(status_code=400, detail="Sin tour solo puede usarse cuando ese día no tiene otros tours.")
            if len(rows) + len(items) > DAILY_CAP:
                raise HTTPException(status_code=400, detail="Este día ya tiene 30 tours. Elimina uno para registrar otro.")
        created = [
            _insert(db, user_id, item, f"{request_id}:{index}")
            for index, item in enumerate(prepared)
        ]
        db.execute(
            """
            INSERT INTO goalsheet_batches (user_id, request_id, fingerprint, record_ids_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (user_id, request_id, fingerprint, persistence.json_dumps([item["id"] for item in created]), datetime.utcnow().isoformat()),
        )
        return created, False

    return _transaction(work)


def list_records(user_id: str, start: str | None = None, end: str | None = None) -> list[dict[str, Any]]:
    sql = "SELECT * FROM goalsheet_records WHERE user_id = ? AND deleted_at IS NULL"
    params: list[Any] = [user_id]
    if start:
        sql += " AND entry_date >= ?"
        params.append(start)
    if end:
        sql += " AND entry_date <= ?"
        params.append(end)
    sql += " ORDER BY entry_date DESC, seq ASC"
    with persistence.connect() as db:
        return [public_entry(row) for row in db.execute(sql, params).fetchall()]


def list_day(user_id: str, entry_date: str) -> list[dict[str, Any]]:
    with persistence.connect() as db:
        return [public_entry(row) for row in _active(db, user_id, entry_date)]


def first_of_day(user_id: str, entry_date: str) -> dict[str, Any] | None:
    rows = list_day(user_id, entry_date)
    return rows[0] if rows else None


def list_all_records() -> list[dict[str, Any]]:
    with persistence.connect() as db:
        rows = db.execute(
            "SELECT * FROM goalsheet_records WHERE deleted_at IS NULL ORDER BY entry_date DESC, seq ASC"
        ).fetchall()
        return [public_entry(row) for row in rows]
