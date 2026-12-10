// Modelo del catálogo y del CMS de cursos (Sales Academy V1).
// Reconstruido a partir de la release publicada 20261123-top-producer-cms y del
// contrato de backend/app/course_cms.py. Sin dependencias de React para poder
// probarlo con `node --test`.

export const TOP_PRODUCER_ID = "top-producer";

/** Estados editoriales de un curso. */
export const COURSE_STATUS = {
  draft: "Borrador",
  published: "Publicado",
  archived: "Archivado",
};

/** Permisos de la sesión de CMS (`GET /api/cms/session`). */
export function cmsPermissions(session) {
  return {
    edit: ["editor", "admin"].includes(session?.role),
    publish: session?.role === "admin" && session?.can_publish === true,
  };
}

/** El Blueprint oficial conserva sus 11 módulos y su orden. */
export const isTopProducer = (course) => course?.id === TOP_PRODUCER_ID;

export const newId = (prefix) =>
  `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;

export const newLesson = () => ({
  id: newId("lesson"),
  title: "Nueva lección",
  objective: "",
  body: "",
  video_url: "",
  pdf_asset_id: null,
  scripts: [],
  checklist: [],
  practice_scenario_id: null,
});

export const newModule = () => ({
  id: newId("module"),
  title: "Nuevo módulo",
  description: "",
  purpose: "",
  level: "gratis",
  required_for_certification: false,
  lessons: [newLesson()],
});

/** Mueve un elemento una posición (-1 arriba, 1 abajo). Devuelve la misma lista si no se puede. */
export function moveItem(items, id, delta) {
  const from = items.findIndex((item) => item.id === id),
    to = from + delta;
  if (from < 0 || to < 0 || to >= items.length || ![-1, 1].includes(delta))
    return items;
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function moveModule(document, moduleId, delta) {
  if (isTopProducer(document)) return document;
  const modules = moveItem(document.modules, moduleId, delta);
  return modules === document.modules ? document : { ...document, modules };
}

export function moveLesson(document, moduleId, lessonId, delta) {
  return {
    ...document,
    modules: document.modules.map((module) =>
      module.id === moduleId
        ? { ...module, lessons: moveItem(module.lessons, lessonId, delta) }
        : module,
    ),
  };
}

export function updateLesson(document, moduleId, lessonId, changes) {
  return {
    ...document,
    modules: document.modules.map((module) =>
      module.id === moduleId
        ? {
            ...module,
            lessons: module.lessons.map((lesson) =>
              lesson.id === lessonId
                ? { ...lesson, ...changes, id: lesson.id }
                : lesson,
            ),
          }
        : module,
    ),
  };
}

/** Solo URLs HTTPS sin credenciales (portadas). */
export function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

const YOUTUBE_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "www.youtube-nocookie.com",
];
const VIMEO_HOSTS = ["vimeo.com", "www.vimeo.com", "player.vimeo.com"];

/** Describe un video de YouTube o Vimeo; cualquier otra URL devuelve null. */
export function videoDescriptor(value) {
  if (typeof value !== "string" || value.length > 2000) return null;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443")
  )
    return null;
  const host = url.hostname.toLowerCase(),
    parts = url.pathname.split("/").filter(Boolean);
  if (YOUTUBE_HOSTS.includes(host)) {
    const id =
      host.endsWith("youtu.be") && parts.length === 1
        ? parts[0]
        : parts[0] === "watch"
          ? url.searchParams.get("v")
          : ["embed", "shorts"].includes(parts[0]) && parts.length === 2
            ? parts[1]
            : null;
    return /^[a-zA-Z0-9_-]{11}$/.test(id || "")
      ? {
          provider: "youtube",
          id,
          embed_url: `https://www.youtube-nocookie.com/embed/${id}`,
          watch_url: `https://www.youtube.com/watch?v=${id}`,
        }
      : null;
  }
  if (VIMEO_HOSTS.includes(host)) {
    const player = host === "player.vimeo.com",
      id =
        player && parts[0] === "video" && parts.length === 2
          ? parts[1]
          : !player && [1, 2].includes(parts.length)
            ? parts[0]
            : null,
      hash = player ? url.searchParams.get("h") : parts[1] || url.searchParams.get("h");
    if (!/^\d{1,15}$/.test(id || "") || (hash && !/^[a-zA-Z0-9]{6,64}$/.test(hash)))
      return null;
    return {
      provider: "vimeo",
      id,
      embed_url: `https://player.vimeo.com/video/${id}${hash ? "?h=" + encodeURIComponent(hash) : ""}`,
      watch_url: `https://vimeo.com/${id}${hash ? "/" + hash : ""}`,
    };
  }
  return null;
}

/** Pendientes que impiden publicar (misma validación que el servidor). */
export function publishIssues(document) {
  const issues = [];
  if (!document?.title?.trim()) issues.push("Escribe el título del curso.");
  if (document?.cover_url && !safeHttpsUrl(document.cover_url))
    issues.push("La portada necesita una URL HTTPS válida.");
  if (!document?.modules?.length) issues.push("Agrega al menos un módulo.");
  for (const module of document?.modules || []) {
    if (!module.title?.trim()) issues.push("Un módulo necesita título.");
    if (!module.lessons?.length)
      issues.push(`${module.title}: agrega al menos una lección.`);
    for (const lesson of module.lessons || []) {
      if (!lesson.title?.trim())
        issues.push(`${module.title}: una lección necesita título.`);
      if (lesson.video_url && !videoDescriptor(lesson.video_url))
        issues.push(`${lesson.title}: usa un enlace HTTPS de YouTube o Vimeo.`);
      if (!lesson.body?.trim() && !videoDescriptor(lesson.video_url))
        issues.push(`${lesson.title}: agrega texto o video antes de publicar.`);
    }
  }
  return issues;
}

/** Convierte el borrador en pasos con la forma que usa el lector de cursos. */
export function previewModules(document, assets = {}) {
  return (document.modules || []).map((module, index) => ({
    ...module,
    course_id: document.id,
    course_title: document.title,
    step_number: index + 1,
    status: "current",
    allowed: true,
    lock: null,
    lessons: (module.lessons || []).map((lesson) => ({
      ...lesson,
      video: videoDescriptor(lesson.video_url),
      pdf: assets[lesson.pdf_asset_id] || null,
    })),
  }));
}

/** Limpia líneas vacías del checklist antes de guardar el borrador. */
export function cleanDraft(document) {
  return {
    ...document,
    modules: document.modules.map((module) => ({
      ...module,
      lessons: module.lessons.map((lesson) => ({
        ...lesson,
        checklist: (lesson.checklist || [])
          .map((item) => item.trim())
          .filter(Boolean),
      })),
    })),
  };
}

/** Ruta de descarga permitida para PDFs de lecciones. */
export const isAssetDownload = (path) =>
  /^\/api\/(?:cms\/assets|course-assets)\/[a-zA-Z0-9_-]+\/download$/.test(path || "");

export const jsonRequest = (method, body) => ({
  method,
  body: JSON.stringify(body),
});

export function formatCmsDate(value) {
  try {
    return new Intl.DateTimeFormat("es-MX", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Cancun",
    }).format(new Date(value));
  } catch {
    return "Fecha no disponible";
  }
}
