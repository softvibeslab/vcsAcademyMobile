"""Varios tours de Goal Sheet por día. Usuarios y cifras sintéticos; base temporal."""

import os
import sys
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
TEMP = tempfile.TemporaryDirectory(prefix="goalsheet-multi-")
os.environ["VCSA_DB_PATH"] = str(Path(TEMP.name) / "academy.sqlite3")
os.environ["VCSA_SMART_AGENT_PROVIDER"] = "local"

from fastapi.testclient import TestClient

from backend.app import access, goalsheet_records, persistence
from backend.app.main import app


def rid():
    return str(uuid4())


class GoalSheetMulti(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        access.limiter.limit = 1000
        cls.admin = cls.account("admin-gs@example.invalid", ["admin"], "team_alpha")
        cls.manager = cls.account("manager-gs@example.invalid", ["manager"], "team_alpha")

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        TEMP.cleanup()

    @classmethod
    def account(cls, email, roles, team_id, name="Rep"):
        user = persistence.save_user(
            {"email": email, "display_name": name, "roles": roles, "team_id": team_id, "permissions": [], "status": "active"},
            password="Synthetic123",
        )
        login = cls.client.post("/api/auth/login", json={"email": email, "password": "Synthetic123"})
        assert login.status_code == 200, login.text
        return {"Authorization": "Bearer " + login.json()["data"]["token"], "id": user["id"]}

    def day(self, offset=0):
        return (goalsheet_records.cancun_today() + timedelta(days=offset)).isoformat()

    def headers(self, team="team_alpha", roles=None):
        made = self.account(f"{uuid4().hex[:10]}@example.invalid", roles or ["sales_rep"], team, "Rep Sintética")
        return made

    def tour(self, when=None, **extra):
        payload = {
            "date": when or self.day(-1),
            "tour_outcome": "qualified",
            "sales_outcome": "no_sale",
            "sales_volume": 0,
            "number_of_sales": 0,
            "request_id": rid(),
        }
        payload.update(extra)
        return payload

    def create(self, headers, **extra):
        payload = self.tour(**extra)
        response = self.client.post("/api/goalsheet", headers=headers, json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["data"]["entry"], payload

    def test_three_tours_same_day_keep_sequence_and_do_not_replace(self):
        headers = self.headers()
        when = self.day(-1)
        ids = []
        for outcome in ("qualified", "close_today", "not_qualified"):
            entry, _ = self.create(headers, date=when, tour_outcome=outcome)
            ids.append(entry["id"])
        self.assertEqual(len(set(ids)), 3)
        listed = self.client.get(f"/api/goalsheet/day/{when}", headers=headers)
        self.assertEqual(listed.status_code, 200, listed.text)
        rows = listed.json()["data"]["entries"]
        self.assertEqual([row["seq"] for row in rows], [1, 2, 3])
        self.assertEqual([row["id"] for row in rows], ids)
        history = self.client.get("/api/goalsheet/history", headers=headers).json()["data"]["entries"]
        self.assertEqual([row["id"] for row in history if row["date"] == when], ids)
        with persistence.connect() as db:
            old = db.execute("SELECT COUNT(*) AS n FROM goalsheet_entries").fetchone()["n"]
        self.create(headers, date=self.day(-2))
        with persistence.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) AS n FROM goalsheet_entries").fetchone()["n"], old)

    def test_request_id_is_idempotent_and_conflicts_when_payload_differs(self):
        headers = self.headers()
        payload = self.tour(number_of_sales=5, sales_outcome="sold", sales_volume=4500, channel="agency")
        first = self.client.post("/api/goalsheet", headers=headers, json=payload)
        second = self.client.post("/api/goalsheet", headers=headers, json={**payload, "number_of_sales": 1})
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(second.status_code, 200, second.text)
        saved = first.json()["data"]["entry"]
        self.assertEqual(second.json()["data"]["entry"]["id"], saved["id"])
        self.assertEqual(saved["number_of_sales"], 1)
        self.assertEqual(saved["channel"], "agency")
        conflict = self.client.post("/api/goalsheet", headers=headers, json={**payload, "sales_volume": 100})
        self.assertEqual(conflict.status_code, 409, conflict.text)
        rows = self.client.get(f"/api/goalsheet/day/{payload['date']}", headers=headers).json()["data"]["entries"]
        self.assertEqual(len(rows), 1)

    def test_patch_changes_one_record_and_delete_hides_it_from_metrics_and_reminders(self):
        headers = self.headers()
        when = self.day(-1)
        kept, _ = self.create(headers, date=when, sales_outcome="sold", sales_volume=1000, number_of_sales=4)
        removed, _ = self.create(
            headers,
            date=when,
            tour_outcome="close_today",
            follow_ups=[{"follow_up_date": self.day(3), "note": "Confirmar propuesta"}],
        )
        patched = self.client.patch(
            "/api/goalsheet/" + kept["id"],
            headers=headers,
            json=self.tour(date=when, sales_outcome="sold", sales_volume=1800, channel="partners", notes="Ajuste"),
        )
        self.assertEqual(patched.status_code, 200, patched.text)
        changed = patched.json()["data"]["entry"]
        self.assertEqual(changed["id"], kept["id"])
        self.assertEqual(changed["sales_volume"], 1800)
        self.assertEqual(changed["number_of_sales"], 1)
        self.assertEqual(changed["channel"], "partners")
        untouched = self.client.get(f"/api/goalsheet/day/{when}", headers=headers).json()["data"]["entries"]
        self.assertEqual(untouched[1]["id"], removed["id"])
        self.assertEqual(untouched[1]["sales_volume"], 0)
        reminders = self.client.get("/api/reminders/upcoming", headers=headers).json()["data"]["reminders"]
        match = next(item for item in reminders if item["note"] == "Confirmar propuesta")
        self.assertEqual(match["entry_id"], removed["id"])
        self.assertTrue(match["id"].startswith(removed["id"]))
        deleted = self.client.delete("/api/goalsheet/" + removed["id"], headers=headers)
        self.assertEqual(deleted.status_code, 200, deleted.text)
        left = self.client.get("/api/goalsheet/history", headers=headers).json()["data"]["entries"]
        self.assertEqual([row["id"] for row in left], [kept["id"]])
        reminders = self.client.get("/api/reminders/upcoming", headers=headers).json()["data"]["reminders"]
        self.assertFalse(any(item["note"] == "Confirmar propuesta" for item in reminders))
        metrics = self.client.get("/api/goalsheet/metrics", headers=headers).json()["data"]["metrics"]
        self.assertEqual(metrics["sales_count"], 1)
        self.assertEqual(metrics["volume"], 1800)
        events = self.client.get("/api/admin/audit-events", headers=self.admin).json()["data"]["events"]
        self.assertTrue(any(event["action"] == "goalsheet_deleted" and event["target_id"] == removed["id"] for event in events))

    def test_other_rep_cannot_read_or_change_a_tour_and_manager_sees_only_their_team(self):
        team = "team_" + uuid4().hex[:8]
        manager = self.account(f"{uuid4().hex[:8]}@example.invalid", ["manager"], team, "Manager")
        owner = self.headers(team=team)
        stranger = self.headers(team="team_" + uuid4().hex[:8])
        entry, _ = self.create(owner, sales_outcome="sold", sales_volume=4500, channel="agency")
        other, _ = self.create(stranger, sales_outcome="sold", sales_volume=9999, channel="partners")
        for method, body in (
            ("patch", self.tour(notes="ajeno")),
            ("delete", None),
        ):
            response = self.client.request(method, "/api/goalsheet/" + entry["id"], headers=stranger, **({"json": body} if body else {}))
            self.assertEqual(response.status_code, 404, response.text)
        day = self.client.get(f"/api/goalsheet/day/{entry['date']}", headers=stranger).json()["data"]["entries"]
        self.assertEqual([row["id"] for row in day], [other["id"]])
        dashboard = self.client.get("/api/manager/team-dashboard", headers=manager).json()["data"]
        self.assertEqual(dashboard["summary"]["team_metrics"]["volume"], 4500)
        self.assertNotIn(stranger["id"], {rep["user"]["id"] for rep in dashboard["reps"]})
        self.assertIn(owner["id"], {rep["user"]["id"] for rep in dashboard["reps"]})

    def test_metrics_count_every_tour_effective_q_and_one_sale_per_record(self):
        headers = self.headers()
        when = self.day(-1)
        self.create(headers, date=when, tour_outcome="qualified", sales_outcome="sold", sales_volume=4500, channel="agency")
        self.create(headers, date=when, tour_outcome="qualified", channel="partners")
        self.create(headers, date=when, tour_outcome="not_qualified")
        metrics = self.client.get("/api/goalsheet/metrics", headers=headers).json()["data"]["metrics"]
        self.assertEqual(metrics["qualified_tours"], 2)
        self.assertEqual(metrics["sales_count"], 1)
        self.assertEqual(metrics["closing_percent"], 50)
        self.assertEqual(metrics["vpg"], 2250)
        self.assertEqual(metrics["records"], 3)
        self.assertEqual(metrics["channels"]["agency"]["qualified_tours"], 1)
        self.assertEqual(metrics["channels"]["agency"]["sales_count"], 1)
        self.assertEqual(metrics["channels"]["agency"]["volume"], 4500)
        self.assertEqual(metrics["channels"]["partners"]["qualified_tours"], 1)
        self.assertEqual(metrics["channels"]["partners"]["sales_count"], 0)
        self.assertEqual(metrics["channels"]["unassigned"]["qualified_tours"], 0)
        self.assertEqual(metrics["channels"]["unassigned"]["volume"], 0)
        sold_nq, _ = self.create(headers, date=self.day(-2), tour_outcome="not_qualified", sales_outcome="sold", sales_volume=800)
        self.assertIsNone(sold_nq["channel"])
        metrics = self.client.get("/api/goalsheet/metrics", headers=headers).json()["data"]["metrics"]
        self.assertEqual(metrics["qualified_tours"], 3)
        self.assertEqual(metrics["sales_count"], 2)
        self.assertEqual(metrics["channels"]["unassigned"]["volume"], 800)
        self.assertEqual(metrics["channels"]["agency"]["volume"], 4500)
        home = self.client.get("/api/dashboard/rep", headers=headers).json()["data"]["metrics"]
        self.assertEqual(home["qualified_tours"], metrics["qualified_tours"])
        self.assertEqual(home["sales_count"], metrics["sales_count"])

    def test_no_tour_is_exclusive_cap_is_30_and_future_dates_are_rejected(self):
        headers = self.headers()
        when = self.day(-1)
        blocked, _ = self.create(headers, date=when, tour_outcome="no_tour")
        rejected = self.client.post("/api/goalsheet", headers=headers, json=self.tour(date=when, tour_outcome="qualified"))
        self.assertEqual(rejected.status_code, 409, rejected.text)
        self.assertEqual(rejected.json()["detail"]["code"], "day_marked_no_tour")
        self.assertEqual(rejected.json()["detail"]["entry_id"], blocked["id"])
        self.client.delete("/api/goalsheet/" + blocked["id"], headers=headers)
        self.create(headers, date=when)
        alone = self.client.post("/api/goalsheet", headers=headers, json=self.tour(date=when, tour_outcome="no_tour"))
        self.assertEqual(alone.status_code, 400, alone.text)
        future = self.client.post("/api/goalsheet", headers=headers, json=self.tour(date=self.day(1)))
        self.assertEqual(future.status_code, 400, future.text)
        capped = self.headers()
        cap_day = self.day(-3)
        for _ in range(30):
            self.create(capped, date=cap_day)
        overflow = self.client.post("/api/goalsheet", headers=capped, json=self.tour(date=cap_day))
        self.assertEqual(overflow.status_code, 400, overflow.text)
        self.assertEqual(len(self.client.get(f"/api/goalsheet/day/{cap_day}", headers=capped).json()["data"]["entries"]), 30)

    def test_legacy_post_replaces_a_single_day_and_updates_the_first_when_several_exist(self):
        headers = self.headers()
        when = self.day(-1)
        legacy = {
            "date": when,
            "tour_outcome": "qualified",
            "sales_outcome": "sold",
            "sales_volume": 8450,
            "number_of_sales": 4,
            "follow_ups": [{"follow_up_date": self.day(2), "note": "Enviar folleto"}],
            "notes": "Primer guardado",
        }
        first = self.client.post("/api/goalsheet", headers=headers, json=legacy)
        self.assertEqual(first.status_code, 200, first.text)
        self.assertIn("smart_agent_insight", first.json()["data"]["entry"])
        self.assertNotIn("legacy", first.json()["data"])
        self.assertEqual(first.json()["data"]["entry"]["number_of_sales"], 1)
        again = self.client.post("/api/goalsheet", headers=headers, json={**legacy, "notes": "Reemplazo"})
        self.assertEqual(again.json()["data"]["entry"]["id"], first.json()["data"]["entry"]["id"])
        self.assertEqual(again.json()["data"]["entry"]["notes"], "Reemplazo")
        self.assertEqual(len(self.client.get(f"/api/goalsheet/day/{when}", headers=headers).json()["data"]["entries"]), 1)
        self.create(headers, date=when, tour_outcome="close_today", request_id=rid())
        third = self.client.post("/api/goalsheet", headers=headers, json={**legacy, "notes": "Solo el primero"})
        self.assertEqual(third.status_code, 200, third.text)
        self.assertTrue(third.json()["data"]["legacy"])
        rows = self.client.get(f"/api/goalsheet/day/{when}", headers=headers).json()["data"]["entries"]
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["notes"], "Solo el primero")
        self.assertEqual(rows[0]["id"], first.json()["data"]["entry"]["id"])
        today = self.client.get("/api/goalsheet/today", headers=headers).json()["data"]
        self.assertIn("entry", today)
        self.assertIn("entries", today)
        reminders = self.client.get("/api/reminders/upcoming", headers=headers).json()["data"]["reminders"]
        self.assertTrue(any(item["note"] == "Enviar folleto" for item in reminders))

    def test_migration_is_repeatable_and_keeps_multi_sale_numbers_without_splitting_tours(self):
        person = self.headers()
        entry_id = f"gs_{person['id']}_2026-11-02"
        original = {
            "id": entry_id,
            "user_id": person["id"],
            "date": "2026-11-02",
            "tour_outcome": "qualified",
            "sales_outcome": "sold",
            "sales_volume": 9000,
            "number_of_sales": 3,
            "follow_ups": [{"follow_up_date": "2026-11-20", "note": "Llamar al cliente"}],
            "notes": "Día resumido",
        }
        now = "2026-11-02T12:00:00"
        with persistence.connect() as db:
            before = db.execute("SELECT COUNT(*) AS n FROM goalsheet_entries").fetchone()["n"]
            db.execute(
                """
                INSERT INTO goalsheet_entries (id, user_id, entry_date, payload_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (entry_id, person["id"], "2026-11-02", persistence.json_dumps(original), now, now),
            )
        first = goalsheet_records.migrate_goalsheet_records()
        second = goalsheet_records.migrate_goalsheet_records()
        self.assertEqual(first["migrated_rows"], first["source_rows"])
        self.assertEqual(second["migrated_rows"], second["source_rows"])
        self.assertEqual(second["source_rows_after"], before + 1)
        with persistence.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) AS n FROM goalsheet_entries").fetchone()["n"], before + 1)
            stored = persistence.json_loads(
                db.execute("SELECT payload_json FROM goalsheet_records WHERE id = ?", (entry_id,)).fetchone()["payload_json"],
                {},
            )
            self.assertEqual(db.execute("SELECT COUNT(*) AS n FROM goalsheet_records WHERE id = ?", (entry_id,)).fetchone()["n"], 1)
        self.assertEqual(stored["number_of_sales"], 3)
        self.assertEqual(stored["sales_volume"], 9000)
        history = self.client.get("/api/goalsheet/history", headers=person).json()["data"]["entries"]
        migrated = next(row for row in history if row["id"] == entry_id)
        self.assertEqual(migrated["number_of_sales"], 3)
        self.assertIsNone(migrated["channel"])
        metrics = self.client.get("/api/goalsheet/metrics", headers=person).json()["data"]["metrics"]
        self.assertEqual(metrics["qualified_tours"], 1)
        self.assertEqual(metrics["sales_count"], 1)
        self.assertEqual(metrics["volume"], 9000)
        self.assertEqual(metrics["records"], 1)
        reminders = self.client.get("/api/reminders/upcoming", headers=person).json()["data"]["reminders"]
        reminder = next(item for item in reminders if item["note"] == "Llamar al cliente")
        self.assertEqual(reminder["id"], f"{entry_id}_followup_1")
        self.assertEqual(reminder["entry_id"], entry_id)

    def test_batch_catch_up_adds_tours_is_idempotent_and_rejects_future_or_overflow(self):
        headers = self.headers()
        older = self.day(-4)
        recent = self.day(-2)
        request_id = rid()
        entries = [
            self.tour(date=older, tour_outcome="qualified", sales_outcome="sold", sales_volume=4500, channel="agency", number_of_sales=2),
            self.tour(date=older, tour_outcome="qualified", channel="agency"),
            self.tour(date=recent, tour_outcome="not_qualified", sales_outcome="sold", sales_volume=800, channel="partners"),
        ]
        for item in entries:
            item.pop("request_id")
        first = self.client.post("/api/goalsheet/batch", headers=headers, json={"request_id": request_id, "entries": entries})
        self.assertEqual(first.status_code, 200, first.text)
        saved = first.json()["data"]["entries"]
        self.assertEqual(len(saved), 3)
        self.assertTrue(all(row["number_of_sales"] == (1 if row["sales_outcome"] == "sold" else 0) for row in saved))
        replay = self.client.post("/api/goalsheet/batch", headers=headers, json={"request_id": request_id, "entries": entries})
        self.assertEqual(replay.status_code, 200, replay.text)
        self.assertTrue(replay.json()["data"]["replay"])
        self.assertEqual([row["id"] for row in replay.json()["data"]["entries"]], [row["id"] for row in saved])
        self.assertEqual(len(self.client.get("/api/goalsheet/history", headers=headers).json()["data"]["entries"]), 3)
        changed = self.client.post(
            "/api/goalsheet/batch",
            headers=headers,
            json={"request_id": request_id, "entries": [{**entries[0], "sales_volume": 10}]},
        )
        self.assertEqual(changed.status_code, 409, changed.text)
        future = self.client.post(
            "/api/goalsheet/batch",
            headers=headers,
            json={"request_id": rid(), "entries": [self.tour(date=self.day(2))]},
        )
        self.assertEqual(future.status_code, 400, future.text)
        existing = self.headers()
        for _ in range(29):
            self.create(existing, date=older)
        overflow = self.client.post(
            "/api/goalsheet/batch",
            headers=existing,
            json={"request_id": rid(), "entries": [self.tour(date=older), self.tour(date=older, tour_outcome="close_today")]},
        )
        self.assertEqual(overflow.status_code, 400, overflow.text)
        self.assertEqual(len(self.client.get(f"/api/goalsheet/day/{older}", headers=existing).json()["data"]["entries"]), 29)
        metrics = self.client.get("/api/goalsheet/metrics", headers=headers).json()["data"]["metrics"]
        self.assertEqual(metrics["qualified_tours"], 3)
        self.assertEqual(metrics["sales_count"], 2)
        self.assertEqual(metrics["channels"]["agency"]["volume"], 4500)
        self.assertEqual(metrics["channels"]["partners"]["volume"], 800)

    def test_locked_plan_rejects_new_endpoints(self):
        headers = self.headers()
        entry, _ = self.create(headers)
        self.client.patch("/api/admin/access-items/function:goalsheet", headers=self.admin, json={"level": "premium"})
        try:
            when = self.day(-1)
            checks = [
                self.client.post("/api/goalsheet", headers=headers, json=self.tour()),
                self.client.patch("/api/goalsheet/" + entry["id"], headers=headers, json=self.tour()),
                self.client.delete("/api/goalsheet/" + entry["id"], headers=headers),
                self.client.get(f"/api/goalsheet/day/{when}", headers=headers),
                self.client.get("/api/goalsheet/history", headers=headers),
                self.client.get("/api/goalsheet/today", headers=headers),
                self.client.post("/api/goalsheet/batch", headers=headers, json={"request_id": rid(), "entries": [self.tour()]}),
                self.client.get("/api/goalsheet/metrics", headers=headers),
            ]
            self.assertTrue(all(response.status_code == 403 for response in checks), [response.status_code for response in checks])
        finally:
            self.client.patch("/api/admin/access-items/function:goalsheet", headers=self.admin, json={"level": "gratis"})


if __name__ == "__main__":
    unittest.main()
