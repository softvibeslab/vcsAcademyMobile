"""Paso 1 (26-dic-2026): bandera de pruebas PILOT_OPEN_ALL_CONTENT abre lecciones 4–11 y Roleplay.

Uso: VCSA_DEMO_PASSWORD=... python backend/tests/test_pilot_open_content.py  (base SQLite temporal propia).
"""

import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
os.environ["VCSA_DB_PATH"] = os.path.join(tempfile.mkdtemp(prefix="aisales-open-"), "academy.sqlite3")

from fastapi.testclient import TestClient  # noqa: E402

from backend.app import access, persistence  # noqa: E402
from backend.app.main import app  # noqa: E402

client = TestClient(app)


def headers_of(response):
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['data']['token']}"}


def levels():
    with persistence.connect() as db:
        return {r["id"]: r["level"] for r in db.execute("SELECT id, level FROM access_items WHERE kind IN ('leccion', 'escenario')")}


class PilotOpenContent(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        access.limiter.limit = 1000
        cls.free = headers_of(client.post("/api/auth/register", json={"display_name": "Cuenta Gratis", "email": "gratis-open@demo.local", "password": "clave-segura-1", "accept_privacy": True}))

    def setUp(self):
        self.flag = access.PILOT_OPEN_ALL_CONTENT
        access.PILOT_OPEN_ALL_CONTENT = True

    def tearDown(self):
        access.PILOT_OPEN_ALL_CONTENT = self.flag

    def test_flag_is_on_by_default_for_pilot_review(self):
        self.assertTrue(self.flag)

    def test_free_account_opens_lessons_4_to_11(self):
        for n in range(4, 12):
            r = client.get(f"/api/blueprint/steps/step_{n}", headers=self.free)
            self.assertEqual(r.status_code, 200, f"step_{n}: {r.text}")
            self.assertEqual(r.json()["data"]["step"]["id"], f"step_{n}")

    def test_free_account_starts_the_three_roleplay_scenarios(self):
        scenarios = client.get("/api/roleplay/scenarios", headers=self.free).json()["data"]["scenarios"]
        self.assertEqual(len(scenarios), 3)
        for s in scenarios:
            r = client.post("/api/roleplay/sessions", json={"scenario_id": s["id"], "blueprint_step_id": s["blueprint_step_id"]}, headers=self.free)
            self.assertEqual(r.status_code, 200, f"{s['id']}: {r.text}")
            self.assertEqual(r.json()["data"]["session"]["status"], "active")

    def test_real_tiers_in_database_are_unchanged(self):
        lv = levels()
        for n in range(4, 12):
            self.assertEqual(lv[f"lesson:step_{n}"], "premium")
        self.assertEqual([v for k, v in lv.items() if k.startswith("scenario:")], ["premium"] * 3)

    def test_flag_off_restores_403_premium(self):
        access.PILOT_OPEN_ALL_CONTENT = False
        r = client.get("/api/blueprint/steps/step_4", headers=self.free)
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.json()["detail"]["code"], "requires_plan")
        scenarios = client.get("/api/roleplay/scenarios", headers=self.free).json()["data"]["scenarios"]
        r = client.post("/api/roleplay/sessions", json={"scenario_id": scenarios[0]["id"], "blueprint_step_id": scenarios[0]["blueprint_step_id"]}, headers=self.free)
        self.assertEqual(r.status_code, 403)

    def test_flag_does_not_open_other_premium_content_or_anonymous(self):
        self.assertEqual(client.get("/api/resources/pricing-guide", headers=self.free).status_code, 403)
        self.assertFalse(access.pilot_opens("resource:pricing-guide"))
        self.assertFalse(access.pilot_opens("function:notebook"))
        self.assertEqual(client.get("/api/blueprint/steps/step_4").status_code, 401)
        anon = client.get("/api/public/blueprint/steps/step_4")
        self.assertIn(anon.status_code, (401, 403))

    def test_hidden_lesson_stays_hidden(self):
        admin_login = client.post("/api/auth/login", json={"email": "admin@vcsa.local", "password": os.environ.get("VCSA_DEMO_PASSWORD", "")})
        admin = headers_of(admin_login)
        self.assertEqual(client.patch("/api/admin/access-items/lesson:step_7", json={"visible": False}, headers=admin).status_code, 200)
        try:
            self.assertEqual(client.get("/api/blueprint/steps/step_7", headers=self.free).status_code, 404)
        finally:
            client.patch("/api/admin/access-items/lesson:step_7", json={"visible": True}, headers=admin)


if __name__ == "__main__":
    unittest.main(verbosity=2)
