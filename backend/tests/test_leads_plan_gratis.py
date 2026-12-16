"""Plan gratis / lead magnet (16-dic-2026): WhatsApp y consentimiento, créditos del Coach y CSV de leads."""
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
TEMP = tempfile.TemporaryDirectory(prefix="leads-plan-gratis-")
os.environ["VCSA_DB_PATH"] = str(Path(TEMP.name) / "academy.sqlite3")
os.environ["VCSA_SMART_AGENT_PROVIDER"] = "local"
from fastapi.testclient import TestClient  # noqa: E402
from backend.app import access, leads, persistence  # noqa: E402
from backend.app.main import app  # noqa: E402

PW = "clave-de-prueba-123"


class LeadsPlanGratis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        access.limiter.limit = 1000

    def register(self, email, **extra):
        body = {"display_name": "Lead " + email.split("@")[0], "email": email, "password": PW, "accept_privacy": True, **extra}
        return self.client.post("/api/auth/register", json=body)

    def auth(self, response):
        return {"Authorization": "Bearer " + response.json()["data"]["token"]}

    def test_normalize_whatsapp(self):
        self.assertEqual(leads.normalize_whatsapp("998 123 4567", "+52"), "+529981234567")
        self.assertEqual(leads.normalize_whatsapp("+52 998 123 4567"), "+529981234567")
        self.assertEqual(leads.normalize_whatsapp("5219981234567", "+52"), "+529981234567")
        self.assertEqual(leads.normalize_whatsapp("(305) 555-0100", "+1"), "+13055550100")
        with self.assertRaises(ValueError):
            leads.normalize_whatsapp("998123", "+52")

    def test_register_stores_whatsapp_and_consent(self):
        r = self.register("lead1@example.invalid", whatsapp="998 123 4567", whatsapp_country_code="+52", privacy_notice_url="/privacidad/")
        self.assertEqual(r.status_code, 200, r.text)
        user = r.json()["data"]["user"]
        self.assertEqual(user["whatsapp"], "+529981234567")
        self.assertTrue(user["privacy_accepted_at"])
        me = self.client.get("/api/mobile/me", headers=self.auth(r)).json()["data"]["user"]
        self.assertEqual(me["whatsapp"], "+529981234567")
        self.assertEqual(me["whatsapp_country_code"], "+52")

    def test_register_without_whatsapp_still_works_and_invalid_is_rejected(self):
        r = self.register("lead2@example.invalid")
        self.assertEqual(r.status_code, 200, r.text)
        self.assertIsNone(r.json()["data"]["user"]["whatsapp"])
        bad = self.register("lead3@example.invalid", whatsapp="123", whatsapp_country_code="+52")
        self.assertEqual(bad.status_code, 422)
        self.assertIsNone(persistence.get_user_by_email("lead3@example.invalid"))

    def test_contact_step_after_first_login(self):
        r = self.register("lead4@example.invalid")
        h = self.auth(r)
        self.assertEqual(self.client.put("/api/me/contact", json={"whatsapp": "9981234567", "whatsapp_country_code": "+52", "accept_privacy": False}).status_code, 401)
        no_consent = self.client.put("/api/me/contact", headers=h, json={"whatsapp": "9981234567", "whatsapp_country_code": "+52", "accept_privacy": False})
        self.assertEqual(no_consent.status_code, 422)
        ok = self.client.put("/api/me/contact", headers=h, json={"whatsapp": "998 765 4321", "whatsapp_country_code": "+52", "accept_privacy": True, "lead_source": "primer_acceso"})
        self.assertEqual(ok.status_code, 200, ok.text)
        self.assertEqual(ok.json()["data"]["user"]["whatsapp"], "+529987654321")

    def chat(self, headers):
        return self.client.post("/api/smart-agent/chat", headers=headers, json={"message": "Ayúdame a preparar mi presentación.", "mode": "general_coach"})

    def test_coach_free_credits_then_blocked_and_premium_unlimited(self):
        r = self.register("lead5@example.invalid", whatsapp="9981234567", whatsapp_country_code="+52")
        h = self.auth(r)
        c = self.client.get("/api/me/coach-credits", headers=h).json()["data"]
        self.assertEqual((c["total"], c["remaining"], c["unlimited"]), (20, 20, False))
        for i in range(20):
            self.assertEqual(self.chat(h).status_code, 200, i)
        c = self.client.get("/api/me/coach-credits", headers=h).json()["data"]
        self.assertEqual((c["used"], c["remaining"], c["exhausted"]), (20, 0, True))
        blocked = self.chat(h)
        self.assertEqual(blocked.status_code, 402)
        self.assertEqual(blocked.json()["detail"]["code"], "coach_credits_exhausted")
        user_id = r.json()["data"]["user"]["id"]
        access.set_plan(user_id, "premium", None)
        c = self.client.get("/api/me/coach-credits", headers=h).json()["data"]
        self.assertTrue(c["unlimited"])
        self.assertEqual(self.chat(h).status_code, 200)

    def test_admin_csv_export(self):
        r = self.register("=formula@example.invalid".replace("=", "f"), whatsapp="9981234567", whatsapp_country_code="+52")
        self.assertEqual(self.client.get("/api/admin/leads.csv", headers=self.auth(r)).status_code, 403)
        admin = persistence.save_user({"email": "admin-leads@example.invalid", "display_name": "Admin Leads", "roles": ["admin"], "team_id": None, "permissions": [], "status": "active"}, password=PW)
        token = persistence.create_session(admin["id"])["token"]
        res = self.client.get("/api/admin/leads.csv", headers={"Authorization": "Bearer " + token})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertIn("text/csv", res.headers["content-type"])
        text = res.content.decode("utf-8-sig")
        self.assertTrue(text.startswith("id,nombre,correo,whatsapp"))
        self.assertIn("+529981234567", text)
        self.assertEqual(self.client.get("/api/admin/leads.csv").status_code, 401)


if __name__ == "__main__":
    unittest.main()
