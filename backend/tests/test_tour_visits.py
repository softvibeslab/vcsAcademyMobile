"""V1 visits: synthetic API contract tests; never connect to a deployed database."""
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
TEMP = tempfile.TemporaryDirectory(prefix="tour-contract-")
os.environ["VCSA_DB_PATH"] = str(Path(TEMP.name) / "academy.sqlite3")
os.environ["VCSA_SMART_AGENT_PROVIDER"] = "local"
from fastapi.testclient import TestClient
from backend.app import access, persistence
from backend.app.main import app


def rid():
    return str(uuid4())


def instant(days=0):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


class TourVisitsContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        access.limiter.limit = 1000
        cls.rep = cls.login("rep@vcsa.local")
        cls.admin = cls.login("admin@vcsa.local")
        registered = cls.client.post("/api/auth/register", json={"display_name": "QA Tours", "email": "tours@example.invalid", "password": "Synthetic123", "accept_privacy": True})
        cls.free = {"Authorization": "Bearer " + registered.json()["data"]["token"]}

    @classmethod
    def login(cls, email):
        result = cls.client.post("/api/auth/login", json={"email": email, "password": "demo123"})
        assert result.status_code == 200
        return {"Authorization": "Bearer " + result.json()["data"]["token"]}

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        TEMP.cleanup()

    def create(self, **fields):
        payload = {"request_id": rid(), "intent": "start", "context": "Contexto sintético de visita", **fields}
        result = self.client.post("/api/tour-visits", headers=self.rep, json=payload)
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()["data"]["visit"], payload

    def edit(self, visit, **fields):
        return self.client.patch("/api/tour-visits/" + visit["id"], headers=self.rep, json={"request_id": rid(), "expected_revision": visit["revision"], "action": "edit", **fields})

    def test_create_replay_conflict_and_multiple_visits_do_not_touch_goalsheet(self):
        before = self.client.get("/api/goalsheet/history", headers=self.rep).json()
        visit, payload = self.create()
        self.assertEqual(visit["status"], "in_progress")
        self.assertEqual(visit["revision"], 1)
        self.assertNotIn("user_id", visit)
        replay = self.client.post("/api/tour-visits", headers=self.rep, json=payload)
        self.assertEqual(replay.status_code, 200)
        self.assertEqual(replay.json()["data"]["visit"]["id"], visit["id"])
        conflict = self.client.post("/api/tour-visits", headers=self.rep, json={**payload, "context": "Otro"})
        self.assertEqual(conflict.status_code, 409)
        second, _ = self.create()
        self.assertNotEqual(second["id"], visit["id"])
        self.assertEqual(before, self.client.get("/api/goalsheet/history", headers=self.rep).json())

    def test_owner_and_permissions_apply_to_every_operation(self):
        visit, _ = self.create()
        path = "/api/tour-visits/" + visit["id"]
        for method, suffix, body in [("get", "", None), ("patch", "", {"action": "edit", "context": " чужое", "expected_revision": 1, "request_id": rid()}), ("delete", "", {"expected_revision": 1, "request_id": rid()}), ("post", "/analysis", {"expected_revision": 1, "request_id": rid()})]:
            response = self.client.request(method, path + suffix, headers=self.admin, **({"json": body} if body else {}))
            self.assertEqual(response.status_code, 404, response.text)
        self.assertEqual(self.client.get(path).status_code, 401)
        self.client.patch("/api/admin/access-items/function:goalsheet", headers=self.admin, json={"level": "premium"})
        try:
            response = self.client.post("/api/tour-visits", headers=self.free, json={"request_id": rid(), "intent": "start", "context": "synthetic"})
            self.assertEqual(response.status_code, 403)
        finally:
            self.client.patch("/api/admin/access-items/function:goalsheet", headers=self.admin, json={"level": "gratis"})

    def test_revision_transition_and_completed_feedback_preserves_date(self):
        visit, _ = self.create(intent="schedule", scheduled_at=instant(2))
        changed = self.edit(visit, context="Preparación nueva")
        self.assertEqual(changed.status_code, 200, changed.text)
        self.assertEqual(self.edit(visit, context="Perdida").status_code, 409)
        visit = changed.json()["data"]["visit"]
        reflected = self.client.patch("/api/tour-visits/" + visit["id"], headers=self.rep, json={"request_id": rid(), "expected_revision": visit["revision"], "action": "reflect", "completed_at": instant(-1), "feedback": {"happened": "Escuché sus prioridades"}})
        self.assertEqual(reflected.status_code, 200, reflected.text)
        completed = reflected.json()["data"]["visit"]
        edited = self.edit(completed, feedback={"happened": "Confirmé las prioridades", "worked": "Escuchar"})
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual(edited.json()["data"]["visit"]["completed_at"], completed["completed_at"])
        self.assertEqual(self.edit(edited.json()["data"]["visit"], scheduled_at=instant(3)).status_code, 422)

    def test_offset_cancun_and_invalid_or_old_times(self):
        from backend.app import tour_visits
        now = datetime(2026, 11, 23, 4, 30, tzinfo=timezone.utc)
        with patch.object(tour_visits, "utcnow", return_value=now):
            visit, _ = self.create()
            self.assertEqual(visit["event_date"], "2026-11-22")
            for intent, value in [("schedule", "2026-11-24T10:00:00"), ("schedule", "2026-11-21T10:00:00-05:00"), ("reflect", "2026-10-01T10:00:00-05:00"), ("reflect", "2026-11-25T10:00:00-05:00")]:
                payload = {"request_id": rid(), "intent": intent, "scheduled_at": value, "context": "synthetic"}
                if intent == "reflect":
                    payload["feedback"] = {"happened": "Aprendí"}
                response = self.client.post("/api/tour-visits", headers=self.rep, json=payload)
                self.assertEqual(response.status_code, 422, response.text)

    def test_payload_limits_and_unapproved_fields(self):
        for extra in [{"user_id": "user_demo_admin"}, {"context": "x" * 6001}, {"title": "x" * 121}, {"feedback": {"happened": "not allowed on start"}}, {"scheduled_at": instant(1)}]:
            result = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "start", "context": "synthetic", **extra})
            self.assertEqual(result.status_code, 422)
        too_large = {"request_id": rid(), "intent": "reflect", "scheduled_at": instant(-1), "context": "x" * 6000, "feedback": {"happened": "y" * 4000, "worked": "z"}}
        self.assertEqual(self.client.post("/api/tour-visits", headers=self.rep, json=too_large).status_code, 422)

    def test_list_cursor_owner_range_and_detail(self):
        visit, _ = self.create()
        self.create()
        query = {"from": visit["event_date"], "to": visit["event_date"], "limit": 1}
        page = self.client.get("/api/tour-visits", headers=self.rep, params=query)
        self.assertEqual(page.status_code, 200, page.text)
        data = page.json()["data"]
        self.assertEqual(len(data["visits"]), 1)
        self.assertNotIn("context", data["visits"][0])
        self.assertTrue(data["next_cursor"])
        second = self.client.get("/api/tour-visits", headers=self.rep, params={**query, "cursor": data["next_cursor"]}).json()["data"]
        self.assertNotEqual(data["visits"][0]["id"], second["visits"][0]["id"])
        self.assertEqual(self.client.get("/api/tour-visits", headers=self.admin, params={**query, "cursor": data["next_cursor"]}).status_code, 422)
        detail = self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertEqual(detail["context"], visit["context"])
        self.assertEqual(self.client.get("/api/tour-visits?from=2026-01-01&to=2026-11-30", headers=self.rep).status_code, 422)

    def test_delete_tombstone_prevents_recreation(self):
        visit, create = self.create()
        delete = {"request_id": rid(), "expected_revision": 1}
        response = self.client.request("DELETE", "/api/tour-visits/" + visit["id"], headers=self.rep, json=delete)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).status_code, 404)
        self.assertEqual(self.client.post("/api/tour-visits", headers=self.rep, json=create).status_code, 410)
        with persistence.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM tour_visit_analyses WHERE visit_id=?", (visit["id"],)).fetchone()[0], 0)
            row = dict(db.execute("SELECT * FROM tour_visit_requests WHERE request_id=?", (create["request_id"],)).fetchone())
            self.assertEqual(row["status"], "deleted")
            self.assertNotIn("Contexto sintético", json.dumps(row))

    def test_expiry_read_and_purge_preserve_future_visits(self):
        from backend.app import tour_visits
        now = datetime.now(timezone.utc)
        with patch.object(tour_visits, "utcnow", return_value=now):
            active, _ = self.create()
            future, _ = self.create(intent="schedule", scheduled_at=(now + timedelta(days=40)).isoformat())
        later = now + timedelta(days=30)
        with patch.object(tour_visits, "utcnow", return_value=later):
            self.assertEqual(self.client.get("/api/tour-visits/" + active["id"], headers=self.rep).status_code, 404)
            self.assertEqual(self.client.get("/api/tour-visits/" + future["id"], headers=self.rep).status_code, 200)
            result = tour_visits.purge_expired()
            self.assertGreaterEqual(result["visits_deleted"], 1)
            with persistence.connect() as db:
                self.assertIsNone(db.execute("SELECT id FROM tour_visits WHERE id=?", (active["id"],)).fetchone())

    def test_chat_rejects_foreign_context_before_provider(self):
        visit, _ = self.create()
        with patch("backend.app.main.get_provider") as provider:
            response = self.client.post("/api/smart-agent/chat", headers=self.admin, json={"message": "Contexto", "tour_id": visit["id"]})
            self.assertEqual(response.status_code, 404)
            provider.assert_not_called()
        response = self.client.post("/api/smart-agent/chat", headers=self.rep, json={"message": "Mi tour comenzó"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["tour_action_prompt"]["actions"], ["start", "schedule", "reflect"])

    def test_migration_repeated_keeps_existing_rows(self):
        from backend.app import tour_visits
        visit, _ = self.create()
        tour_visits.init_schema()
        tour_visits.init_schema()
        self.assertEqual(self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).status_code, 200)

    def analysis_value(self, visit):
        return {"context_revision": visit["revision"], "status": "ready", "summary": "Se confirmaron prioridades.", "strengths": "Escucha activa", "improvement": "Confirmar lo entendido", "next_practice": "Hacer una pregunta abierta", "recommended_steps": [], "provider": "hermes", "generated_at": instant()}

    def analyze(self, visit, request_id=None):
        return self.client.post("/api/tour-visits/" + visit["id"] + "/analysis", headers=self.rep, json={"expected_revision": visit["revision"], "request_id": request_id or rid()})

    def test_analysis_failure_saved_then_retry_and_success_replay(self):
        from backend.app.coach_hermes import CoachUnavailable
        visit, _ = self.create(intent="reflect", scheduled_at=instant(-1), feedback={"happened": "Hice preguntas abiertas"})
        request_id = rid()
        with patch("backend.app.main.coach_hermes.generate_visit_analysis", side_effect=CoachUnavailable(), create=True):
            self.assertEqual(self.analyze(visit, request_id).status_code, 503)
        saved = self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertEqual(saved["feedback"]["happened"], "Hice preguntas abiertas")
        self.assertEqual(saved["analysis"]["status"], "failed")
        with patch("backend.app.main.coach_hermes.generate_visit_analysis", return_value=self.analysis_value(visit), create=True) as infer:
            response = self.analyze(visit, request_id)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(self.analyze(visit, request_id).json(), response.json())
            infer.assert_called_once()
            allowed = infer.call_args.args[2]
            # Legacy synthetic rep starts with step_1 completed and step_2 open.
            self.assertEqual({step["step_id"] for step in allowed}, {"step_1", "step_2"})

    def test_analysis_pending_lease_recovery_and_outdated_response(self):
        from backend.app import tour_visits
        visit, _ = self.create()
        request = tour_visits.Mutation(request_id=rid(), expected_revision=1)
        now = datetime.now(timezone.utc)
        with patch.object(tour_visits, "utcnow", return_value=now):
            snapshot, first_lease, _ = tour_visits.begin_analysis("user_demo_rep", visit["id"], request)
            with patch("backend.app.main.coach_hermes.generate_visit_analysis", create=True) as infer:
                self.assertEqual(self.analyze(visit).status_code, 429)
                infer.assert_not_called()
        with patch.object(tour_visits, "utcnow", return_value=now + timedelta(seconds=61)):
            snapshot, second_lease, _ = tour_visits.begin_analysis("user_demo_rep", visit["id"], request)
            self.assertNotEqual(first_lease, second_lease)
            from fastapi import HTTPException
            with self.assertRaises(HTTPException) as conflict:
                tour_visits.finish_analysis("user_demo_rep", visit["id"], 1, first_lease, self.analysis_value(visit))
            self.assertEqual(conflict.exception.status_code, 409)
            tour_visits.finish_analysis("user_demo_rep", visit["id"], 1, second_lease, self.analysis_value(visit))
        self.assertEqual(self.edit(visit, context="Nueva información").status_code, 200)
        saved = self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertEqual(saved["analysis"]["status"], "stale")
        with self.assertRaises(HTTPException) as conflict:
            tour_visits.finish_analysis("user_demo_rep", visit["id"], 1, second_lease, self.analysis_value(visit))
        self.assertEqual(conflict.exception.status_code, 409)

    def test_edit_or_delete_during_inference_never_restores_old_context(self):
        visit, _ = self.create()
        def edit_while_running(*_args):
            self.assertEqual(self.edit(visit, context="Contexto revisado").status_code, 200)
            return self.analysis_value(visit)
        with patch("backend.app.main.coach_hermes.generate_visit_analysis", side_effect=edit_while_running, create=True):
            self.assertEqual(self.analyze(visit).status_code, 409)
        saved = self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertEqual(saved["context"], "Contexto revisado")
        self.assertEqual(saved["analysis"]["status"], "stale")
        def delete_while_running(*_args):
            self.client.request("DELETE", "/api/tour-visits/" + visit["id"], headers=self.rep, json={"expected_revision": saved["revision"], "request_id": rid()})
            return self.analysis_value(saved)
        with patch("backend.app.main.coach_hermes.generate_visit_analysis", side_effect=delete_while_running, create=True):
            self.assertEqual(self.analyze(saved).status_code, 404)
        with persistence.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM tour_visit_analyses WHERE visit_id=?", (visit["id"],)).fetchone()[0], 0)

    def test_analysis_revalidates_roadmap_access_after_inference(self):
        visit, _ = self.create()
        def revoke_during_inference(*_args):
            self.client.patch("/api/admin/access-items/lesson:step_1", headers=self.admin, json={"visible": False})
            return {**self.analysis_value(visit), "recommended_steps": [{"step_id": "step_1", "title": "Meet & Greet", "reason": "Practicar la bienvenida"}]}
        try:
            with patch("backend.app.main.coach_hermes.generate_visit_analysis", side_effect=revoke_during_inference, create=True):
                result = self.analyze(visit)
            self.assertEqual(result.status_code, 200, result.text)
            self.assertEqual(result.json()["data"]["analysis"]["recommended_steps"], [])
        finally:
            self.client.patch("/api/admin/access-items/lesson:step_1", headers=self.admin, json={"visible": True})

    def test_timestamp_contract_requires_iso_text_not_epoch_numbers(self):
        response = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "schedule", "context": "synthetic", "scheduled_at": (datetime.now(timezone.utc) + timedelta(days=2)).timestamp()})
        self.assertEqual(response.status_code, 422)
        visit, _ = self.create()
        response = self.client.patch("/api/tour-visits/" + visit["id"], headers=self.rep, json={"request_id": rid(), "expected_revision": 1, "action": "reflect", "feedback": {"happened": "synthetic"}, "completed_at": datetime.now(timezone.utc).timestamp()})
        self.assertEqual(response.status_code, 422)

    def test_cancelled_visit_is_readonly_except_delete(self):
        visit, _ = self.create()
        response = self.client.patch("/api/tour-visits/" + visit["id"], headers=self.rep, json={"request_id": rid(), "expected_revision": 1, "action": "cancel"})
        self.assertEqual(response.status_code, 200)
        cancelled = response.json()["data"]["visit"]
        self.assertEqual(cancelled["status"], "cancelled")
        self.assertEqual(self.edit(cancelled, context="Changed").status_code, 422)
        with patch("backend.app.main.coach_hermes.generate_visit_analysis", return_value=self.analysis_value(cancelled)) as infer:
            self.assertEqual(self.analyze(cancelled).status_code, 422)
            infer.assert_not_called()
        self.assertEqual(self.client.request("DELETE", "/api/tour-visits/" + visit["id"], headers=self.rep, json={"request_id": rid(), "expected_revision": 2}).status_code, 200)

    def test_purge_removes_analysis_and_tombstones_expire(self):
        from backend.app import tour_visits
        now = datetime.now(timezone.utc)
        with patch.object(tour_visits, "utcnow", return_value=now):
            visit, payload = self.create()
            with patch("backend.app.main.coach_hermes.generate_visit_analysis", return_value=self.analysis_value(visit)):
                self.assertEqual(self.analyze(visit).status_code, 200)
        later = now + timedelta(days=31)
        with patch.object(tour_visits, "utcnow", return_value=later):
            result = tour_visits.purge_expired()
            self.assertGreater(result["visits_deleted"], 0)
            with persistence.connect() as db:
                self.assertEqual(db.execute("SELECT count(*) FROM tour_visit_analyses WHERE visit_id=?", (visit["id"],)).fetchone()[0], 0)
            self.assertEqual(self.client.post("/api/tour-visits", headers=self.rep, json=payload).status_code, 410)
        with patch.object(tour_visits, "utcnow", return_value=later + timedelta(days=31)):
            result = tour_visits.purge_expired()
            self.assertGreater(result["requests_deleted"], 0)
            with persistence.connect() as db:
                self.assertIsNone(db.execute("SELECT request_id FROM tour_visit_requests WHERE request_id=?", (payload["request_id"],)).fetchone())

    def test_simultaneous_create_request_only_creates_once(self):
        from concurrent.futures import ThreadPoolExecutor
        body = {"request_id": rid(), "intent": "start", "context": "Synthetic simultaneous create"}
        def create(_):
            return self.client.post("/api/tour-visits", headers=self.rep, json=body)
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(create, range(2)))
        self.assertEqual(sorted(response.status_code for response in results), [200, 201])
        self.assertEqual(len({response.json()["data"]["visit"]["id"] for response in results}), 1)

    def test_smart_diary_saves_outcome_and_prompt_without_requiring_a_time(self):
        from zoneinfo import ZoneInfo
        today = datetime.now(timezone.utc).astimezone(ZoneInfo("America/Cancun")).date().isoformat()
        sold = {"request_id": rid(), "intent": "reflect", "diary": {"event_date": today, "client_last_name": "López", "sold": True}}
        created = self.client.post("/api/tour-visits", headers=self.rep, json=sold)
        self.assertEqual(created.status_code, 201, created.text)
        visit = created.json()["data"]["visit"]
        self.assertTrue(visit["sold"])
        self.assertEqual(visit["client_last_name"], "López")
        self.assertIsNone(visit["scheduled_at"])
        self.assertIn("sí cerró la venta", visit["diary_prompt"])
        self.assertTrue(visit["diary_prompt"].strip())
        lost = {"request_id": rid(), "intent": "reflect", "diary": {
            "event_date": today, "client_last_name": "Pérez", "sold": False,
            "no_sale_reason": "uso", "client_reply": "directo", "seller_why": "No vieron el uso.",
        }}
        saved = self.client.post("/api/tour-visits", headers=self.rep, json=lost)
        self.assertEqual(saved.status_code, 201, saved.text)
        prompt = saved.json()["data"]["visit"]["diary_prompt"]
        self.assertIn("No vieron el uso.", prompt)
        self.assertIn("uso", prompt)
        rejected = self.client.post("/api/tour-visits", headers=self.rep, json={
            "request_id": rid(), "intent": "reflect", "diary": {"event_date": today, "client_last_name": "López", "sold": True, "seller_why": "sobra"},
        })
        self.assertEqual(rejected.status_code, 422)
        from backend.app import tour_visits
        tour_visits.init_schema()
        with persistence.connect() as db:
            columns = {row[1] for row in db.execute("PRAGMA table_info(tour_visits)")}
        self.assertIn("diary_prompt", columns)
        self.assertIn("client_last_name", columns)

    def test_smart_diary_unified_questionnaire_keeps_every_optional_answer(self):
        from zoneinfo import ZoneInfo
        from backend.app import tour_visits
        today = datetime.now(timezone.utc).astimezone(ZoneInfo("America/Cancun")).date().isoformat()
        # Sin las preguntas opcionales: igual que antes.
        plain = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {"event_date": today, "sold": True}})
        self.assertEqual(plain.status_code, 201, plain.text)
        plain_visit = plain.json()["data"]["visit"]
        self.assertEqual(plain_visit["title"], "Smart Diary")
        self.assertIsNone(plain_visit["diary_answers"])
        self.assertNotIn("aprendiste", plain_visit["diary_prompt"])
        # Cuestionario único completo, sin apellido.
        full = {"request_id": rid(), "intent": "reflect", "title": "Tour de la mañana", "diary": {
            "event_date": today, "sold": False, "no_sale_reason": "uso", "client_reply": "directo", "seller_why": "No mostré el uso.",
            "title": "Tour de la mañana", "happened": "Llegaron tarde.", "worked": "El saludo", "improve_next": "Preguntar antes",
            "learned": "Escuchar más", "extra": "Traer folleto",
        }}
        created = self.client.post("/api/tour-visits", headers=self.rep, json=full)
        self.assertEqual(created.status_code, 201, created.text)
        visit = created.json()["data"]["visit"]
        self.assertEqual(visit["title"], "Tour de la mañana")
        self.assertEqual(visit["client_last_name"], "")
        self.assertEqual(visit["diary_answers"], {"happened": "Llegaron tarde.", "worked": "El saludo", "improve_next": "Preguntar antes", "learned": "Escuchar más", "extra": "Traer folleto"})
        self.assertEqual(visit["feedback"], {"happened": "Llegaron tarde.", "worked": "El saludo", "improve_next": "Preguntar antes"})
        self.assertIn("¿Qué aprendiste hoy? Escuchar más", visit["context"])
        self.assertIn("¿Algo más que quieras aportar? Traer folleto", visit["context"])
        self.assertIn("Lo que aprendiste hoy: Escuchar más. Llévalo contigo.", visit["diary_prompt"])
        self.assertNotIn("Familia", visit["context"])
        detail = self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertEqual(detail["diary_answers"]["learned"], "Escuchar más")
        # Registro viejo con apellido sigue funcionando y conserva su título.
        old = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {"event_date": today, "client_last_name": "López", "sold": True}})
        self.assertEqual(old.status_code, 201, old.text)
        self.assertEqual(old.json()["data"]["visit"]["title"], "López")
        # Campos desconocidos siguen rechazados.
        bad = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {"event_date": today, "sold": True, "nickname": "x"}})
        self.assertEqual(bad.status_code, 422)
        # Migración aditiva: una base sin la columna nueva la recibe sin perder registros.
        with persistence.connect() as db:
            db.execute("ALTER TABLE tour_visits DROP COLUMN diary_answers_json")
            before = db.execute("SELECT COUNT(*) FROM tour_visits").fetchone()[0]
        tour_visits.init_schema()
        with persistence.connect() as db:
            columns = {row[1] for row in db.execute("PRAGMA table_info(tour_visits)")}
            self.assertIn("diary_answers_json", columns)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM tour_visits").fetchone()[0], before)
        again = self.client.get("/api/tour-visits/" + plain_visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertIsNone(again["diary_answers"])

    def test_smart_diary_branched_sale_and_no_sale_paths(self):
        from zoneinfo import ZoneInfo
        today_date = datetime.now(timezone.utc).astimezone(ZoneInfo("America/Cancun")).date()
        today = today_date.isoformat()
        follow = (today_date + timedelta(days=5)).isoformat()
        sale = {"request_id": rid(), "intent": "reflect", "title": "Venta", "context": "", "diary": {
            "event_date": today, "sold": True, "seller_why": "", "channel": "agency",
            "volume_usd": 12500.5, "down_payment_pct": 30, "manager": "Ana Ruiz", "follow_up_date": follow,
            "spp_enabled": True, "spp_amount": 150, "spiff_enabled": False, "notes": "Cierre en sala.",
        }}
        created = self.client.post("/api/tour-visits", headers=self.rep, json=sale)
        self.assertEqual(created.status_code, 201, created.text)
        visit = created.json()["data"]["visit"]
        self.assertEqual(visit["title"], "Venta")
        self.assertTrue(visit["sold"])
        self.assertEqual(visit["client_last_name"], "")
        self.assertEqual(visit["diary_answers"], {
            "form": "bifurcado", "tour_type": "Q", "channel": "agency", "volume_usd": 12500.5, "down_payment_pct": 30.0,
            "manager": "Ana Ruiz", "follow_up_date": follow, "spp_enabled": True, "spp_amount": 150.0,
            "spiff_enabled": False, "spiff_amount": None, "notes": "Cierre en sala.",
        })
        self.assertIn("sí cerró la venta", visit["diary_prompt"])
        self.assertIn("follow up", visit["diary_prompt"])
        self.assertIn("Manager: Ana Ruiz", visit["context"])
        detail = self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertEqual(detail["diary_answers"]["volume_usd"], 12500.5)

        lost = {"request_id": rid(), "intent": "reflect", "title": "No venta", "context": "", "diary": {
            "event_date": today, "sold": False, "tour_type": "CT", "no_sale_reason": "enganche",
            "seller_why": "El enganche se les hizo alto.", "notes": "Llamar la próxima semana.",
        }}
        saved = self.client.post("/api/tour-visits", headers=self.rep, json=lost)
        self.assertEqual(saved.status_code, 201, saved.text)
        lost_visit = saved.json()["data"]["visit"]
        self.assertEqual(lost_visit["title"], "No venta")
        self.assertFalse(lost_visit["sold"])
        self.assertIsNone(lost_visit["client_reply"])
        self.assertEqual(lost_visit["no_sale_reason"], "enganche")
        self.assertEqual(lost_visit["seller_why"], "El enganche se les hizo alto.")
        self.assertEqual(lost_visit["diary_answers"], {"form": "bifurcado", "tour_type": "CT", "notes": "Llamar la próxima semana."})
        self.assertIn("Tu lectura: El enganche se les hizo alto.", lost_visit["diary_prompt"])
        self.assertTrue(lost_visit["diary_prompt"].strip())

        # Alias why_no_sale y venta mínima sin SPP/Spiff/notas.
        alias = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {
            "event_date": today, "sold": False, "tour_type": "NQ", "no_sale_reason": "uso", "why_no_sale": "No vieron el uso."}})
        self.assertEqual(alias.status_code, 201, alias.text)
        self.assertEqual(alias.json()["data"]["visit"]["seller_why"], "No vieron el uso.")
        minimal = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {
            "event_date": today, "sold": True, "channel": "partners", "volume_usd": 0,
            "down_payment_pct": 0, "manager": "Luis", "follow_up_date": today}})
        self.assertEqual(minimal.status_code, 201, minimal.text)
        self.assertEqual(minimal.json()["data"]["visit"]["diary_answers"]["tour_type"], "Q")
        # Si es venta es Q en automático, aunque se mande otro tipo de tour.
        forced = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {
            "event_date": today, "sold": True, "tour_type": "NQ", "channel": "agency", "volume_usd": 500,
            "down_payment_pct": 20, "manager": "Luis", "follow_up_date": today}})
        self.assertEqual(forced.status_code, 201, forced.text)
        self.assertEqual(forced.json()["data"]["visit"]["diary_answers"]["tour_type"], "Q")
        # Venta bifurcada incompleta sin tipo de tour sigue validando sus obligatorios.
        incomplete = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {
            "event_date": today, "sold": True, "channel": "agency", "volume_usd": 500}})
        self.assertEqual(incomplete.status_code, 422, incomplete.text)

        base_sale = {"event_date": today, "sold": True, "channel": "agency", "volume_usd": 100, "down_payment_pct": 10, "manager": "Ana", "follow_up_date": today}
        for broken in (
            {**base_sale, "manager": ""},
            {k: v for k, v in base_sale.items() if k != "follow_up_date"},
            {**base_sale, "down_payment_pct": 140},
            {**base_sale, "volume_usd": -1},
            {**base_sale, "spp_enabled": True},
            {**base_sale, "channel": "otro"},
            {"event_date": today, "sold": False, "tour_type": "sin_tour", "no_sale_reason": "uso", "seller_why": "x"},
            {"event_date": today, "sold": False, "tour_type": "Q", "no_sale_reason": "uso"},
            {"event_date": today, "sold": False, "tour_type": "Q", "no_sale_reason": "uso", "seller_why": "x", "volume_usd": 5},
        ):
            response = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": broken})
            self.assertEqual(response.status_code, 422, (broken, response.text))

    def test_smart_diary_sale_single_rep_name_next_to_manager(self):
        from zoneinfo import ZoneInfo
        today_date = datetime.now(timezone.utc).astimezone(ZoneInfo("America/Cancun")).date()
        today = today_date.isoformat()
        base_sale = {"event_date": today, "sold": True, "channel": "agency", "volume_usd": 100, "down_payment_pct": 10, "manager": "Ana", "follow_up_date": today}
        created = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {
            **base_sale, "rep_name": " Carlos Méndez ", "notes": "Cierre en sala."}})
        self.assertEqual(created.status_code, 201, created.text)
        visit = created.json()["data"]["visit"]
        self.assertEqual(visit["diary_answers"]["rep_name"], "Carlos Méndez")
        self.assertEqual(visit["diary_answers"]["manager"], "Ana")
        self.assertEqual(visit["diary_answers"]["notes"], "Cierre en sala.")
        self.assertIn("Nombre del rep: Carlos Méndez.", visit["context"])
        detail = self.client.get("/api/tour-visits/" + visit["id"], headers=self.rep).json()["data"]["visit"]
        self.assertEqual(detail["diary_answers"]["rep_name"], "Carlos Méndez")
        # Sin nombre: no se guarda la llave y la venta sigue igual.
        plain = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {**base_sale, "rep_name": "  "}})
        self.assertEqual(plain.status_code, 201, plain.text)
        self.assertNotIn("rep_name", plain.json()["data"]["visit"]["diary_answers"])
        for broken in (
            {**base_sale, "rep_name": "x" * 121},
            {**base_sale, "rep_name": ["Ana"]},
            {**base_sale, "rep_names": ["Ana"]},
            {"event_date": today, "sold": False, "tour_type": "CT", "no_sale_reason": "uso", "seller_why": "x", "rep_name": "Ana"},
        ):
            response = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": broken})
            self.assertEqual(response.status_code, 422, (broken, response.text))
        lost = self.client.post("/api/tour-visits", headers=self.rep, json={"request_id": rid(), "intent": "reflect", "diary": {
            "event_date": today, "sold": False, "tour_type": "NQ", "no_sale_reason": "desconfianza", "seller_why": "Dudaron.", "notes": "Volver a llamar."}})
        self.assertEqual(lost.status_code, 201, lost.text)
        self.assertEqual(lost.json()["data"]["visit"]["diary_answers"]["notes"], "Volver a llamar.")

    def test_smart_diary_is_single_source_of_truth_for_dashboard_metrics_and_followups(self):
        # Cuenta fresca para validar que Home, métricas, historial y follow-ups salen directo de tour_visits.
        reg = self.client.post("/api/auth/register", json={
            "display_name": "QA Unificado",
            "email": f"unif-{uuid4().hex[:8]}@example.invalid",
            "password": "Synthetic123",
            "accept_privacy": True,
        })
        self.assertEqual(reg.status_code, 200, reg.text)
        headers = {"Authorization": "Bearer " + reg.json()["data"]["token"]}
        today = datetime.now(timezone(timedelta(hours=-5))).date().isoformat()
        followup = (datetime.now(timezone(timedelta(hours=-5))).date() + timedelta(days=3)).isoformat()

        # 1. Guardar una Venta (Q, Socios, $25,000, 20% enganche, SPP $500, Spiff $300, follow up).
        sale_res = self.client.post("/api/tour-visits", headers=headers, json={
            "request_id": rid(),
            "intent": "reflect",
            "diary": {
                "event_date": today,
                "sold": True,
                "channel": "partners",
                "volume_usd": 25000,
                "down_payment_pct": 20,
                "manager": "Ana",
                "rep_name": "Luis",
                "follow_up_date": followup,
                "spp_enabled": True,
                "spp_amount": 500,
                "spiff_enabled": True,
                "spiff_amount": 300,
                "notes": "Cierre limpio.",
            },
        })
        self.assertEqual(sale_res.status_code, 201, sale_res.text)
        sale_visit = sale_res.json()["data"]["visit"]

        # 2. Guardar No venta Q, CT y NQ.
        for ttype, reason in (("Q", "desconfianza"), ("CT", "enganche"), ("NQ", "uso")):
            res = self.client.post("/api/tour-visits", headers=headers, json={
                "request_id": rid(),
                "intent": "reflect",
                "diary": {
                    "event_date": today,
                    "sold": False,
                    "tour_type": ttype,
                    "no_sale_reason": reason,
                    "seller_why": "Motivo de prueba.",
                },
            })
            self.assertEqual(res.status_code, 201, res.text)

        # 3. Verificar /api/dashboard/rep, /api/goalsheet/metrics, /api/goalsheet/history y /api/reminders/upcoming.
        dash = self.client.get("/api/dashboard/rep", headers=headers).json()["data"]
        metrics = dash["metrics"]
        self.assertEqual(metrics["sales_count"], 1)
        self.assertEqual(metrics["volume"], 25000)
        self.assertEqual(metrics["qualified_tours"], 3)  # 1 Q (venta) + 1 Q (no venta) + 1 CT
        self.assertEqual(metrics["total_tours"], 4)      # 2 Q + 1 CT + 1 NQ
        self.assertEqual(metrics["q_tours"], 2)
        self.assertEqual(metrics["ct_tours"], 1)
        self.assertEqual(metrics["nq_tours"], 1)
        self.assertEqual(metrics["no_tour_count"], 0)
        self.assertEqual(metrics["closing_percent"], 33)
        self.assertEqual(metrics["vpg"], 8333)
        self.assertEqual(metrics["avg_down_payment_pct"], 20.0)
        self.assertEqual(metrics["spp_total"], 500.0)
        self.assertEqual(metrics["spiff_total"], 300.0)
        self.assertEqual(metrics["channels"]["partners"]["qualified_tours"], 1)
        self.assertEqual(metrics["channels"]["partners"]["sales_count"], 1)
        self.assertEqual(metrics["channels"]["partners"]["volume"], 25000)
        self.assertIn("Smart Diary", dash["quick_access"])

        gs_metrics = self.client.get("/api/goalsheet/metrics", headers=headers).json()["data"]["metrics"]
        self.assertEqual(gs_metrics, metrics)

        history = self.client.get("/api/goalsheet/history", headers=headers).json()["data"]["entries"]
        self.assertEqual(len(history), 4)
        self.assertTrue(any(e["id"] == sale_visit["id"] and e["sales_volume"] == 25000 and e["channel"] == "partners" for e in history))

        reminders = self.client.get("/api/reminders/upcoming", headers=headers).json()["data"]["reminders"]
        self.assertTrue(any(r["entry_id"] == sale_visit["id"] and r["follow_up_date"] == followup for r in reminders))

        # 4. Eliminar la venta y confirmar que desaparece de métricas, historial y recordatorios al instante.
        deleted = self.client.request("DELETE", f"/api/tour-visits/{sale_visit['id']}", headers=headers, json={
            "expected_revision": sale_visit["revision"],
            "request_id": rid(),
        })
        self.assertEqual(deleted.status_code, 200, deleted.text)

        after = self.client.get("/api/dashboard/rep", headers=headers).json()["data"]["metrics"]
        self.assertEqual(after["sales_count"], 0)
        self.assertEqual(after["volume"], 0)
        self.assertEqual(after["qualified_tours"], 2)  # Quedan 1 Q (no venta) + 1 CT
        self.assertEqual(after["q_tours"], 1)
        reminders_after = self.client.get("/api/reminders/upcoming", headers=headers).json()["data"]["reminders"]
        self.assertFalse(any(r["entry_id"] == sale_visit["id"] for r in reminders_after))

    def test_invalid_unicode_rejected_before_hash_or_persistence(self):
        for field in ("context", "title"):
            payload = {"request_id": rid(), "intent": "start", field: "\ud800"}
            response = self.client.post("/api/tour-visits", headers={**self.rep, "Content-Type": "application/json"}, content=json.dumps(payload, ensure_ascii=True))
            self.assertEqual(response.status_code, 422)


if __name__ == "__main__":
    unittest.main(verbosity=2)
