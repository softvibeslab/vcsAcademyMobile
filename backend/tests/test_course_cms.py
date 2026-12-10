"""Contrato básico del CMS de cursos rescatado de la release 20261123-top-producer-cms."""
import os
from pathlib import Path
import secrets
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
TEMP = tempfile.TemporaryDirectory()
os.environ["VCSA_DB_PATH"] = str(Path(TEMP.name) / "academy.sqlite3")
os.environ["VCSA_SMART_AGENT_PROVIDER"] = "local"
from fastapi.testclient import TestClient
from backend.app import course_cms
from backend.app.main import app


class CourseCmsContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.password = secrets.token_urlsafe(16)
        cls.admin = cls.register("cms-admin@example.test")
        cls.editor = cls.register("cms-editor@example.test")
        cls.student = cls.register("alumno@example.test")
        course_cms.provision_account(cls.admin["user"]["id"], role="admin")
        course_cms.provision_account(cls.editor["user"]["id"], role="editor")
        # El aprovisionamiento editorial cierra las sesiones previas; se vuelve a entrar.
        cls.admin = cls.login("cms-admin@example.test")
        cls.editor = cls.login("cms-editor@example.test")

    @classmethod
    def login(cls, email):
        response = cls.client.post("/api/auth/login", json={"email": email, "password": cls.password})
        assert response.status_code == 200, response.text
        return response.json()["data"]

    @classmethod
    def register(cls, email):
        response = cls.client.post("/api/auth/register", json={"display_name": email.split("@")[0], "email": email, "password": cls.password, "accept_privacy": True})
        assert response.status_code == 200, response.text
        return response.json()["data"]

    def h(self, account):
        return {"Authorization": "Bearer " + account["token"]}

    def test_session_roles(self):
        self.assertEqual(self.client.get("/api/cms/session").status_code, 401)
        self.assertEqual(self.client.get("/api/cms/session", headers=self.h(self.student)).status_code, 403)
        admin = self.client.get("/api/cms/session", headers=self.h(self.admin)).json()["data"]
        self.assertEqual((admin["role"], admin["can_publish"]), ("admin", True))
        editor = self.client.get("/api/cms/session", headers=self.h(self.editor)).json()["data"]
        self.assertEqual((editor["role"], editor["can_publish"]), ("editor", False))

    def test_public_catalog_lists_top_producer(self):
        courses = self.client.get("/api/courses").json()["data"]["courses"]
        self.assertIn("top-producer", [course["id"] for course in courses])
        catalog = self.client.get("/api/public/catalog").json()["data"]
        self.assertEqual(catalog["course_id"], "top-producer")
        self.assertEqual(len(catalog["steps"]), 11)

    def test_course_lifecycle(self):
        created = self.client.post("/api/cms/courses", json={"title": "Curso de prueba"}, headers=self.h(self.editor))
        self.assertEqual(created.status_code, 201, created.text)
        course = created.json()["data"]["course"]
        document = {"id": course["id"], "title": "Curso de prueba", "description": "", "cover_url": "", "modules": [
            {"id": "mod_prueba_1", "title": "Módulo 1", "level": "gratis", "lessons": [
                {"id": "les_prueba_1", "title": "Lección 1", "body": "Texto de la lección", "checklist": ["Practicar"]}]}]}
        saved = self.client.put(f"/api/cms/courses/{course['id']}/draft", json={"expected_version": course["version"], "document": document}, headers=self.h(self.editor))
        self.assertEqual(saved.status_code, 200, saved.text)
        version = saved.json()["data"]["course"]["version"]
        stale = self.client.put(f"/api/cms/courses/{course['id']}/draft", json={"expected_version": course["version"], "document": document}, headers=self.h(self.editor))
        self.assertEqual(stale.status_code, 409)
        denied = self.client.post(f"/api/cms/courses/{course['id']}/publish", json={"expected_version": version}, headers=self.h(self.editor))
        self.assertEqual(denied.status_code, 403)
        published = self.client.post(f"/api/cms/courses/{course['id']}/publish", json={"expected_version": version}, headers=self.h(self.admin))
        self.assertEqual(published.status_code, 200, published.text)
        self.assertIn(course["id"], [item["id"] for item in self.client.get("/api/courses").json()["data"]["courses"]])
        detail = published.json()["data"]
        archived = self.client.post(f"/api/cms/courses/{course['id']}/archive", json={"expected_version": detail["course"]["version"]}, headers=self.h(self.admin))
        self.assertEqual(archived.status_code, 200, archived.text)
        self.assertNotIn(course["id"], [item["id"] for item in self.client.get("/api/courses").json()["data"]["courses"]])
        restored = self.client.post(f"/api/cms/courses/{course['id']}/restore", json={"expected_version": archived.json()["data"]["course"]["version"]}, headers=self.h(self.admin))
        self.assertEqual(restored.status_code, 200, restored.text)
        self.assertEqual(restored.json()["data"]["course"]["status"], "draft")

    def test_demo_accounts_cannot_be_editorial(self):
        with self.assertRaises(ValueError):
            course_cms.provision_account("user_demo_admin", role="admin")


if __name__ == "__main__":
    unittest.main()
