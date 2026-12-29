import test from "node:test";
import assert from "node:assert/strict";
import {
  cmsPermissions,
  isTopProducer,
  newModule,
  moveItem,
  moveModule,
  moveLesson,
  updateLesson,
  safeHttpsUrl,
  videoDescriptor,
  publishIssues,
  previewModules,
  cleanDraft,
  isAssetDownload,
} from "./course-model.mjs";

test("permisos de CMS por rol", () => {
  assert.deepEqual(cmsPermissions(null), { edit: false, publish: false });
  assert.deepEqual(cmsPermissions({ role: "editor", can_publish: false }), { edit: true, publish: false });
  assert.deepEqual(cmsPermissions({ role: "admin", can_publish: true }), { edit: true, publish: true });
  assert.deepEqual(cmsPermissions({ role: "admin" }), { edit: true, publish: false });
  assert.deepEqual(cmsPermissions({ role: "sales_rep", can_publish: true }), { edit: false, publish: false });
});

test("mover módulos y lecciones respeta límites y Top Producer", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(moveItem(items, "b", -1).map((i) => i.id), ["b", "a", "c"]);
  assert.equal(moveItem(items, "a", -1), items);
  assert.equal(moveItem(items, "c", 1), items);
  assert.equal(moveItem(items, "a", 2), items);
  const doc = { id: "otro", modules: [{ id: "m1", lessons: [{ id: "l1" }, { id: "l2" }] }, { id: "m2", lessons: [] }] };
  assert.deepEqual(moveModule(doc, "m2", -1).modules.map((m) => m.id), ["m2", "m1"]);
  const tp = { ...doc, id: "top-producer" };
  assert.ok(isTopProducer(tp));
  assert.equal(moveModule(tp, "m2", -1), tp);
  assert.deepEqual(moveLesson(doc, "m1", "l2", -1).modules[0].lessons.map((l) => l.id), ["l2", "l1"]);
  const updated = updateLesson(doc, "m1", "l1", { title: "Hola", id: "hack" });
  assert.equal(updated.modules[0].lessons[0].title, "Hola");
  assert.equal(updated.modules[0].lessons[0].id, "l1");
});

test("URLs de portada y video", () => {
  assert.equal(safeHttpsUrl("http://x.com/a.png"), null);
  assert.equal(safeHttpsUrl("https://user:pw@x.com/a.png"), null);
  assert.equal(safeHttpsUrl("https://x.com/a.png"), "https://x.com/a.png");
  assert.equal(videoDescriptor("https://www.youtube.com/watch?v=dQw4w9WgXcQ").embed_url, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoDescriptor("https://youtu.be/dQw4w9WgXcQ").provider, "youtube");
  assert.equal(videoDescriptor("https://www.youtube.com/shorts/dQw4w9WgXcQ").id, "dQw4w9WgXcQ");
  assert.equal(videoDescriptor("https://vimeo.com/123456/abcdef12").embed_url, "https://player.vimeo.com/video/123456?h=abcdef12");
  assert.equal(videoDescriptor("https://player.vimeo.com/video/123456").watch_url, "https://vimeo.com/123456");
  assert.equal(videoDescriptor("http://youtube.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(videoDescriptor("https://evil.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(videoDescriptor("https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ"), null);
});

test("pendientes para publicar", () => {
  assert.deepEqual(publishIssues({ title: "", modules: [] }), ["Escribe el título del curso.", "Agrega al menos un módulo."]);
  const module = newModule();
  const issues = publishIssues({ title: "Curso", cover_url: "http://x", modules: [module] });
  assert.ok(issues.includes("La portada necesita una URL HTTPS válida."));
  assert.ok(issues.includes("Nueva lección: agrega texto o video antes de publicar."));
  module.lessons[0].video_url = "https://youtu.be/dQw4w9WgXcQ";
  assert.deepEqual(publishIssues({ title: "Curso", modules: [module] }), []);
});

test("vista previa, limpieza de checklist y descargas", () => {
  const doc = { id: "c1", title: "Curso", modules: [{ id: "m", title: "M", lessons: [{ id: "l", pdf_asset_id: "a1", video_url: "https://youtu.be/dQw4w9WgXcQ", checklist: [" uno ", "", "dos"] }] }] };
  const [step] = previewModules(doc, { a1: { id: "a1", name: "guia.pdf" } });
  assert.equal(step.step_number, 1);
  assert.equal(step.course_title, "Curso");
  assert.equal(step.lessons[0].pdf.name, "guia.pdf");
  assert.equal(step.lessons[0].video.provider, "youtube");
  assert.deepEqual(cleanDraft(doc).modules[0].lessons[0].checklist, ["uno", "dos"]);
  assert.ok(isAssetDownload("/api/course-assets/asset_1/download"));
  assert.ok(isAssetDownload("/api/cms/assets/asset_1/download"));
  assert.ok(!isAssetDownload("https://evil.com/api/course-assets/a/download"));
  assert.ok(!isAssetDownload("/api/course-assets/../x/download"));
});
