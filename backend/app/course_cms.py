"""Versioned V1 course catalog. Editorial identity is separate from demo roles."""
from __future__ import annotations

import copy
import hashlib
import json
import re
from datetime import datetime, timezone
from urllib.parse import parse_qs, quote, unquote, urlencode, urlparse
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.app import access, persistence

DEFAULT_COURSE = "top-producer"
MAX_PDF_BYTES = 10 * 1024 * 1024
CANONICAL_IDS = [f"step_{number}" for number in range(1, 12)]


def now():
    return datetime.now(timezone.utc).isoformat()


def new_id(prefix):
    return prefix + "_" + uuid4().hex


def fail(status, code, message=None):
    raise HTTPException(status, detail={"code": code, "message": message or code.replace("_", " ")})


def ok(data):
    return {"success": True, "data": data, "message": None}


def _audit(db, user, action, identifier):
    db.execute("INSERT INTO audit_events VALUES (?,?,?,?,?,?,?,?)", (new_id("audit"), user["id"], action, "course", identifier, "success", "{}", now()))


def init_schema(steps):
    with persistence.connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS cms_accounts(user_id TEXT PRIMARY KEY,role TEXT NOT NULL CHECK(role IN ('admin','editor')),active INTEGER NOT NULL DEFAULT 1);
        CREATE TABLE IF NOT EXISTS cms_courses(id TEXT PRIMARY KEY,status TEXT NOT NULL CHECK(status IN ('draft','published','archived')),draft_json TEXT NOT NULL,version INTEGER NOT NULL,published_revision_id TEXT,origin TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS cms_revisions(id TEXT PRIMARY KEY,course_id TEXT NOT NULL,document_json TEXT NOT NULL,actor_id TEXT NOT NULL,created_at TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS cms_revisions_course ON cms_revisions(course_id,created_at);
        CREATE TABLE IF NOT EXISTS cms_module_ids(id TEXT PRIMARY KEY,course_id TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS cms_assets(id TEXT PRIMARY KEY,name TEXT NOT NULL,mime TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,content BLOB NOT NULL,uploaded_by TEXT NOT NULL,created_at TEXT NOT NULL);
        """)
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM cms_courses WHERE id=?", (DEFAULT_COURSE,)).fetchone():
            return
        modules = []
        for identifier, number, title, description in steps:
            item = db.execute("SELECT level FROM access_items WHERE id=?", ("lesson:" + identifier,)).fetchone()
            modules.append({"id": identifier, "title": title, "description": description,
                "purpose": "Train the exact behavior for this moment in the official Blueprint.",
                "level": item[0] if item else ("publico" if number == 1 else "gratis" if number <= 3 else "premium"),
                "required_for_certification": True,
                "lessons": [{"id": "legacy_" + identifier, "title": title, "objective": "", "body": "Train the exact behavior for this moment in the official Blueprint.",
                    "video_url": "", "pdf_asset_id": None,
                    "scripts": [{"id": identifier + "-practice-script", "title": title + " practice script", "script_type": "practice", "body": "Use this as training language, not legal or official contractual language.", "compliance_note": "Practice scripts must be labeled as training guidance."}],
                    "checklist": ["Know the purpose", "Practice the transition", "Ask Smart Agent for coaching", "Run a roleplay"], "practice_scenario_id": None}]})
        document = {"id": DEFAULT_COURSE, "title": "Top Producer", "description": "Domina el blueprint de 11 pasos para la venta consultiva de alto rendimiento.", "cover_url": "", "modules": modules}
        revision, timestamp = new_id("rev"), now()
        serialized = persistence.json_dumps(document)
        db.execute("INSERT INTO cms_courses VALUES (?,'published',?,1,?,'imported',?,?)", (DEFAULT_COURSE, serialized, revision, timestamp, timestamp))
        db.execute("INSERT INTO cms_revisions VALUES (?,?,?,?,?)", (revision, DEFAULT_COURSE, serialized, "migration", timestamp))
        db.executemany("INSERT INTO cms_module_ids VALUES (?,?)", [(module["id"], DEFAULT_COURSE) for module in modules])


def account_role(user_id):
    if not user_id:
        return None
    with persistence.connect() as db:
        row = db.execute("SELECT role FROM cms_accounts WHERE user_id=? AND active=1", (user_id,)).fetchone()
        return row[0] if row else None


def provision_account(user_id, role="admin"):
    """Operational provisioning only. The public demo admin has no membership API."""
    if role not in {"admin", "editor"} or user_id.startswith("user_demo_") or not persistence.get_user(user_id):
        raise ValueError("CMS requires a personal existing account and an editorial role")
    with persistence.connect() as db:
        db.execute("INSERT INTO cms_accounts VALUES (?,?,1) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role,active=1", (user_id, role))
        db.execute("DELETE FROM password_reset_tokens WHERE user_id=?", (user_id,))
        db.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))


def protected_account(user_id):
    with persistence.connect() as db:
        return bool(db.execute("SELECT 1 FROM cms_accounts WHERE user_id=?", (user_id,)).fetchone())


def guard_account(actor, user_id=None, email=None):
    targets = [persistence.get_user(user_id) if user_id else None, persistence.get_user_by_email(email) if email else None]
    if any(target and protected_account(target["id"]) for target in targets) and account_role(actor["id"]) != "admin":
        fail(403, "cms_account_protected", "La cuenta editorial se administra por su responsable.")


def published_documents(course_id=None):
    with persistence.connect() as db:
        query = "SELECT r.document_json FROM cms_courses c JOIN cms_revisions r ON r.id=c.published_revision_id WHERE c.status='published'"
        values = ()
        if course_id is not None:
            query += " AND c.id=?"
            values = (course_id,)
        query += " ORDER BY CASE WHEN c.id='top-producer' THEN 0 ELSE 1 END,c.created_at,c.id"
        return [json.loads(row[0]) for row in db.execute(query, values)]


def published_modules(course_id=DEFAULT_COURSE):
    return [{**module, "course_id": document["id"], "course_title": document["title"], "step_number": index + 1}
            for document in published_documents(course_id) for index, module in enumerate(document["modules"])]


def find_module(identifier):
    return next((item for item in published_modules(None) if item["id"] == identifier), None)


def readable_module(identifier, user):
    """Read a publication and its access rule in the same SQLite snapshot."""
    with persistence.connect() as db:
        db.execute("BEGIN")
        row = db.execute("SELECT r.document_json FROM cms_module_ids m JOIN cms_courses c ON c.id=m.course_id JOIN cms_revisions r ON r.id=c.published_revision_id WHERE m.id=? AND c.status='published'", (identifier,)).fetchone()
        if not row:
            fail(404, "module_not_found")
        document = json.loads(row[0])
        module = next(({**item, "course_id": document["id"], "course_title": document["title"], "step_number": index + 1} for index, item in enumerate(document["modules"]) if item["id"] == identifier), None)
        rule = db.execute("SELECT level,visible FROM access_items WHERE id=?", ("lesson:" + identifier,)).fetchone()
        if not module or not rule or not (rule["visible"] or "admin" in (user or {}).get("roles", [])):
            fail(404, "module_not_found")
        if not access.can_open(rule["level"], access.tier(user)) and not (user and access.pilot_opens("lesson:" + identifier)):
            raise HTTPException(403, detail={"code": "requires_plan", "requires": rule["level"], "message": "Este módulo requiere acceso " + rule["level"] + "."})
        return module


def public_courses():
    return [{key: document[key] for key in ("id", "title", "description", "cover_url")} | {"module_count": len(document["modules"])} for document in published_documents()]


def video_descriptor(value):
    if not value:
        return None
    try:
        url = urlparse(value)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.port not in (None, 443):
            raise ValueError()
    except ValueError:
        fail(422, "invalid_video_url", "Usa un enlace HTTPS de YouTube o Vimeo.")
    host, path, query = url.hostname.lower(), url.path.strip("/").split("/"), parse_qs(url.query)
    if host in {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"}:
        identifier = path[0] if "youtu.be" in host and len(path) == 1 else query.get("v", [None])[0] if path == ["watch"] else path[1] if len(path) == 2 and path[0] in {"embed", "shorts"} else None
        if identifier and re.fullmatch(r"[A-Za-z0-9_-]{11}", identifier):
            return {"provider": "youtube", "id": identifier, "embed_url": "https://www.youtube-nocookie.com/embed/" + identifier, "watch_url": "https://www.youtube.com/watch?v=" + identifier}
    elif host in {"vimeo.com", "www.vimeo.com", "player.vimeo.com"}:
        identifier, privacy = None, None
        if host == "player.vimeo.com" and len(path) == 2 and path[0] == "video":
            identifier, privacy = path[1], query.get("h", [None])[0]
        elif host != "player.vimeo.com" and len(path) in {1, 2}:
            identifier, privacy = path[0], path[1] if len(path) == 2 else query.get("h", [None])[0]
        if identifier and re.fullmatch(r"[0-9]{1,15}", identifier) and (not privacy or re.fullmatch(r"[A-Za-z0-9]{6,64}", privacy)):
            return {"provider": "vimeo", "id": identifier, "embed_url": "https://player.vimeo.com/video/" + identifier + ("?" + urlencode({"h": privacy}) if privacy else ""), "watch_url": "https://vimeo.com/" + identifier + ("/" + privacy if privacy else "")}
    fail(422, "invalid_video_url", "Usa un enlace HTTPS de YouTube o Vimeo.")


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Script(StrictModel):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")
    title: str = Field(min_length=1, max_length=160)
    body: str = Field(default="", max_length=20000)
    script_type: str = Field(default="practice", max_length=80)
    compliance_note: str = Field(default="", max_length=2000)


class Lesson(StrictModel):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")
    title: str = Field(min_length=1, max_length=160)
    objective: str = Field(default="", max_length=2000)
    body: str = Field(default="", max_length=50000)
    video_url: str | None = Field(default="", max_length=2000)
    pdf_asset_id: str | None = Field(default=None, max_length=80)
    scripts: list[Script] = Field(default_factory=list, max_length=30)
    checklist: list[str] = Field(default_factory=list, max_length=50)
    practice_scenario_id: str | None = Field(default=None, max_length=100)

    @field_validator("checklist")
    @classmethod
    def valid_checklist(cls, values):
        if any(not value.strip() or len(value) > 1000 for value in values):
            raise ValueError("Checklist items must have 1–1000 characters")
        return [value.strip() for value in values]

    @field_validator("video_url", "pdf_asset_id", "practice_scenario_id", mode="before")
    @classmethod
    def empty_optional(cls, value):
        return value or None


class Module(StrictModel):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=2000)
    purpose: str = Field(default="", max_length=4000)
    level: str = Field(default="gratis", pattern=r"^(publico|gratis|premium)$")
    required_for_certification: bool = True
    lessons: list[Lesson] = Field(default_factory=list, max_length=100)


class CourseFields(StrictModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=4000)
    cover_url: str = Field(default="", max_length=2000)

    @field_validator("cover_url")
    @classmethod
    def https_cover(cls, value):
        if value:
            parsed = urlparse(value)
            if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
                raise ValueError("Cover must be an HTTPS image URL")
        return value


class CourseDocument(CourseFields):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")
    modules: list[Module] = Field(default_factory=list, max_length=100)


class VersionIn(StrictModel):
    expected_version: int = Field(ge=1, strict=True)


class DraftIn(VersionIn):
    document: CourseDocument


class RestoreIn(VersionIn):
    revision_id: str | None = Field(default=None, min_length=1, max_length=80)


class DuplicateIn(VersionIn):
    title: str = Field(min_length=1, max_length=160)


def _course(db, identifier):
    row = db.execute("SELECT * FROM cms_courses WHERE id=?", (identifier,)).fetchone()
    if not row:
        fail(404, "course_not_found")
    return row


def _version(course, expected):
    if course["version"] != expected:
        fail(409, "course_version_conflict", "El curso cambió. Recarga la versión y conserva tus cambios para compararlos.")


def _metadata(course):
    document = json.loads(course["draft_json"])
    return {key: course[key] for key in ("id", "status", "version", "published_revision_id", "origin", "created_at", "updated_at")} | {key: document[key] for key in ("title", "description", "cover_url")} | {"module_count": len(document["modules"])}


def _asset_descriptor(db, identifier, private=False):
    row = db.execute("SELECT id,name,mime,bytes FROM cms_assets WHERE id=?", (identifier,)).fetchone()
    return dict(row) | {"download_url": ("/api/cms/assets/" if private else "/api/course-assets/") + identifier + "/download"} if row else None


def _detail(db, course):
    document = json.loads(course["draft_json"])
    ids = {lesson["pdf_asset_id"] for module in document["modules"] for lesson in module["lessons"] if lesson.get("pdf_asset_id")}
    history = [dict(row) for row in db.execute("SELECT id,actor_id,created_at FROM cms_revisions WHERE course_id=? ORDER BY created_at DESC,id DESC", (course["id"],))]
    published = db.execute("SELECT document_json FROM cms_revisions WHERE id=?", (course["published_revision_id"],)).fetchone()
    return {"course": _metadata(course) | {"has_unpublished_changes": not published or published[0] != course["draft_json"]}, "draft": document, "history": history, "assets": {identifier: _asset_descriptor(db, identifier, True) for identifier in ids}}


def _validate_document(db, document, scenarios, publishing=False):
    if len(persistence.json_dumps(document).encode("utf-8")) > 2 * 1024 * 1024:
        fail(422, "course_too_large")
    if document["id"] == DEFAULT_COURSE:
        if [module["id"] for module in document["modules"]] != CANONICAL_IDS or not all(module["required_for_certification"] for module in document["modules"]):
            fail(422, "canonical_modules_required", "Top Producer conserva sus once módulos obligatorios y su orden.")
    if publishing and not document["modules"]:
        fail(422, "course_modules_required", "Agrega al menos un módulo antes de publicar.")
    module_ids, lesson_ids = set(), set()
    for module in document["modules"]:
        if module["id"] in module_ids:
            fail(422, "duplicate_module_id")
        module_ids.add(module["id"])
        owner = db.execute("SELECT course_id FROM cms_module_ids WHERE id=?", (module["id"],)).fetchone()
        if owner and owner[0] != document["id"]:
            fail(422, "module_id_reserved")
        if publishing and not module["lessons"]:
            fail(422, "module_lessons_required", "Cada módulo necesita una lección antes de publicar.")
        for lesson in module["lessons"]:
            if lesson["id"] in lesson_ids or len({script["id"] for script in lesson["scripts"]}) != len(lesson["scripts"]):
                fail(422, "duplicate_lesson_or_script_id")
            lesson_ids.add(lesson["id"])
            if lesson["video_url"]:
                video_descriptor(lesson["video_url"])
            if lesson["pdf_asset_id"] and not _asset_descriptor(db, lesson["pdf_asset_id"]):
                fail(422, "pdf_asset_not_found")
            if lesson["practice_scenario_id"] and lesson["practice_scenario_id"] not in scenarios:
                fail(422, "practice_scenario_not_found")
            if publishing and not (lesson["body"].strip() or lesson["video_url"]):
                fail(422, "lesson_content_required", "Cada lección necesita texto o video para publicarse.")


def _reserve_modules(db, document):
    db.executemany("INSERT OR IGNORE INTO cms_module_ids VALUES (?,?)", [(module["id"], document["id"]) for module in document["modules"]])


def _create(db, document, user, origin="created"):
    timestamp = now()
    db.execute("INSERT INTO cms_courses VALUES (?,'draft',?,1,NULL,?,?,?)", (document["id"], persistence.json_dumps(document), origin, timestamp, timestamp))
    _reserve_modules(db, document)
    _audit(db, user, "cms_course_created", document["id"])
    return _detail(db, _course(db, document["id"]))


def lesson_view(lesson):
    with persistence.connect() as db:
        pdf = _asset_descriptor(db, lesson.get("pdf_asset_id")) if lesson.get("pdf_asset_id") else None
    return {**lesson, "video": video_descriptor(lesson.get("video_url")), "pdf": pdf}


def build_router(require_user, optional_user, scenarios):
    router = APIRouter()
    scenario_ids = {scenario["id"] for scenario in scenarios}

    def require_editor(user=Depends(require_user)):
        role = account_role(user["id"])
        if role is None:
            fail(403, "cms_permission_required", "Tu cuenta no tiene permiso editorial.")
        return {**user, "cms_role": role}

    def require_publisher(user=Depends(require_editor)):
        if user["cms_role"] != "admin":
            fail(403, "cms_publisher_required", "Publicar requiere un administrador editorial.")
        return user

    @router.get("/api/cms/session")
    def session(user=Depends(require_editor)):
        return ok({"role": user["cms_role"], "can_publish": user["cms_role"] == "admin", "user": {key: user[key] for key in ("id", "display_name", "email")}})

    @router.get("/api/courses")
    def courses(user=Depends(optional_user)):
        return ok({"courses": public_courses()})

    @router.get("/api/cms/courses")
    def list_courses(user=Depends(require_editor)):
        with persistence.connect() as db:
            return ok({"courses": [_metadata(row) for row in db.execute("SELECT * FROM cms_courses ORDER BY CASE WHEN id='top-producer' THEN 0 ELSE 1 END,created_at,id")], "can_publish": user["cms_role"] == "admin"})

    @router.post("/api/cms/courses", status_code=201)
    def create_course(payload: CourseFields, user=Depends(require_editor)):
        document = {"id": new_id("course"), **payload.model_dump(), "modules": []}
        with persistence.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            return ok(_create(db, document, user))

    @router.get("/api/cms/courses/{course_id}")
    def get_course(course_id: str, user=Depends(require_editor)):
        with persistence.connect() as db:
            return ok(_detail(db, _course(db, course_id)))

    @router.put("/api/cms/courses/{course_id}/draft")
    def save_draft(course_id: str, payload: DraftIn, user=Depends(require_editor)):
        document = payload.document.model_dump()
        if document["id"] != course_id:
            fail(422, "course_id_mismatch")
        with persistence.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            course = _course(db, course_id)
            _version(course, payload.expected_version)
            if course["status"] == "archived":
                fail(409, "course_archived", "Restaura una revisión antes de editar un curso archivado.")
            _validate_document(db, document, scenario_ids)
            _reserve_modules(db, document)
            db.execute("UPDATE cms_courses SET draft_json=?,version=version+1,updated_at=? WHERE id=?", (persistence.json_dumps(document), now(), course_id))
            _audit(db, user, "cms_draft_saved", course_id)
            return ok(_detail(db, _course(db, course_id)))

    @router.post("/api/cms/courses/{course_id}/publish")
    def publish(course_id: str, payload: VersionIn, user=Depends(require_publisher)):
        with persistence.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            course = _course(db, course_id)
            _version(course, payload.expected_version)
            if course["status"] == "archived":
                fail(409, "course_archived")
            document = json.loads(course["draft_json"])
            _validate_document(db, document, scenario_ids, publishing=True)
            revision, timestamp = new_id("rev"), now()
            db.execute("INSERT INTO cms_revisions VALUES (?,?,?,?,?)", (revision, course_id, course["draft_json"], user["id"], timestamp))
            db.execute("UPDATE cms_courses SET status='published',published_revision_id=?,version=version+1,updated_at=? WHERE id=?", (revision, timestamp, course_id))
            for index, module in enumerate(document["modules"]):
                db.execute("INSERT INTO access_items(id,kind,ref_id,title,level,visible,sort,updated_at) VALUES (?,'leccion',?,?,?,1,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,level=excluded.level,sort=excluded.sort,updated_at=excluded.updated_at", ("lesson:" + module["id"], module["id"], module["title"], module["level"], index + 1, timestamp))
            _audit(db, user, "cms_course_published", course_id)
            return ok(_detail(db, _course(db, course_id)))

    @router.post("/api/cms/courses/{course_id}/archive")
    def archive(course_id: str, payload: VersionIn, user=Depends(require_publisher)):
        with persistence.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            course = _course(db, course_id)
            _version(course, payload.expected_version)
            db.execute("UPDATE cms_courses SET status='archived',version=version+1,updated_at=? WHERE id=?", (now(), course_id))
            _audit(db, user, "cms_course_archived", course_id)
            return ok(_detail(db, _course(db, course_id)))

    @router.post("/api/cms/courses/{course_id}/restore")
    def restore(course_id: str, payload: RestoreIn, user=Depends(require_publisher)):
        with persistence.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            course = _course(db, course_id)
            _version(course, payload.expected_version)
            if payload.revision_id:
                revision = db.execute("SELECT document_json FROM cms_revisions WHERE id=? AND course_id=?", (payload.revision_id, course_id)).fetchone()
                if not revision:
                    fail(404, "course_revision_not_found")
                document_json = revision[0]
            elif course["status"] == "archived":
                document_json = course["draft_json"]
            else:
                fail(422, "revision_required", "Elige una revisión del historial para restaurar.")
            db.execute("UPDATE cms_courses SET draft_json=?,status=CASE WHEN status='archived' THEN 'draft' ELSE status END,version=version+1,updated_at=? WHERE id=?", (document_json, now(), course_id))
            _audit(db, user, "cms_revision_restored", course_id)
            return ok(_detail(db, _course(db, course_id)))

    @router.post("/api/cms/courses/{course_id}/duplicate", status_code=201)
    def duplicate(course_id: str, payload: DuplicateIn, user=Depends(require_editor)):
        with persistence.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            course = _course(db, course_id)
            _version(course, payload.expected_version)
            document = json.loads(course["draft_json"])
            document.update(id=new_id("course"), title=payload.title)
            for module in document["modules"]:
                module["id"] = new_id("module")
                for lesson in module["lessons"]:
                    lesson["id"] = new_id("lesson")
                    for script in lesson["scripts"]:
                        script["id"] = new_id("script")
            return ok(_create(db, document, user, "duplicated"))

    @router.post("/api/cms/assets/pdf", status_code=201)
    async def upload_pdf(request: Request, user=Depends(require_editor)):
        if request.headers.get("content-type", "").split(";", 1)[0].lower() != "application/pdf":
            fail(415, "pdf_required")
        name = unquote(request.headers.get("x-file-name", "material.pdf")).strip()
        if not name or len(name) > 180 or not name.lower().endswith(".pdf") or any(character in name for character in ("/", "\\", "\r", "\n", "\x00")):
            fail(422, "invalid_pdf_filename")
        try:
            announced = int(request.headers.get("content-length", "0"))
        except ValueError:
            fail(422, "invalid_content_length")
        if announced > MAX_PDF_BYTES:
            fail(413, "pdf_too_large")
        parts, size = [], 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > MAX_PDF_BYTES:
                fail(413, "pdf_too_large")
            parts.append(chunk)
        content = b"".join(parts)
        if len(content) < 20 or not re.match(br"^%PDF-[12]\.[0-9]", content[:8]) or b"%%EOF" not in content[-1024:]:
            fail(415, "invalid_pdf")
        identifier = new_id("asset")
        with persistence.connect() as db:
            db.execute("INSERT INTO cms_assets VALUES (?,?, 'application/pdf',?,?,?,?,?)", (identifier, name, len(content), hashlib.sha256(content).hexdigest(), content, user["id"], now()))
            _audit(db, user, "cms_pdf_uploaded", identifier)
            return ok({"asset": _asset_descriptor(db, identifier, True)})

    @router.get("/api/cms/assets/{asset_id}/download")
    @router.get("/api/course-assets/{asset_id}/download")
    def download_pdf(asset_id: str, user=Depends(optional_user)):
        if not (user and account_role(user["id"])):
            references = [module for module in published_modules(None) if any(lesson.get("pdf_asset_id") == asset_id for lesson in module["lessons"])]
            if not references:
                fail(404, "pdf_not_found")
            decisions = [access.decide("lesson:" + module["id"], user) for module in references]
            if not any(decision["allowed"] for decision in decisions):
                if any(decision["visible"] for decision in decisions):
                    fail(403, "pdf_access_required")
                fail(404, "pdf_not_found")
        with persistence.connect() as db:
            row = db.execute("SELECT name,content FROM cms_assets WHERE id=?", (asset_id,)).fetchone()
            if not row:
                fail(404, "pdf_not_found")
            return Response(bytes(row["content"]), media_type="application/pdf", headers={"Content-Disposition": "attachment; filename*=UTF-8''" + quote(row["name"], safe=""), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox"})

    return router
