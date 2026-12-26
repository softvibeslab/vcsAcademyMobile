// Vista de Lección estilo Skool (26-dic-2026): helpers puros para deduplicar
// textos repetidos, elegir el video principal y calcular la navegación
// «← Menú / Siguiente →». Sin React para probarlos con `node --test`.
import { videoDescriptor } from "./course-model.mjs";

/** Compara textos ignorando mayúsculas, espacios repetidos y puntuación final. */
export function normalizeText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s.:;!,]+$/u, "")
    .toLocaleLowerCase();
}

export function sameText(a, b) {
  const na = normalizeText(a);
  return Boolean(na) && na === normalizeText(b);
}

/** Lecciones del paso; los pasos clásicos sin `lessons` se tratan como una sola lección. */
export function stepLessons(step) {
  if (Array.isArray(step?.lessons)) return step.lessons;
  return [{ id: step?.id, title: "", objective: step?.purpose || "", body: "", scripts: step?.scripts || [], checklist: step?.checklist || [] }];
}

/**
 * Arma la lectura editorial sin repetir textos:
 * - la descripción del paso se omite si repite el título;
 * - el propósito se omite si repite título o descripción;
 * - en cada lección se omiten título, objetivo y cuerpo si repiten el título,
 *   la descripción o el propósito del paso, o un texto ya mostrado antes.
 */
export function lessonReading(step) {
  const shown = [step?.title];
  const repeated = (text) => !normalizeText(text) || shown.some((s) => sameText(s, text));
  const keep = (text) => {
    if (repeated(text)) return "";
    shown.push(text);
    return String(text).trim();
  };
  const description = keep(step?.description);
  const purpose = step?.lessons ? keep(step?.purpose) : "";
  const lessons = stepLessons(step);
  const blocks = lessons.map((lesson, index) => {
    const title = keep(lesson.title);
    const objective = keep(lesson.objective);
    const body = keep(lesson.body);
    return {
      id: lesson.id || String(index),
      index,
      label: "LECCIÓN " + (index + 1),
      title,
      objective,
      body,
      scripts: lesson.scripts || [],
      checklist: lesson.checklist || [],
      pdf: lesson.pdf || null,
      lesson,
      showLabel: lessons.length > 1 && Boolean(title),
    };
  });
  return { description, purpose, blocks, multiple: lessons.length > 1 };
}

const FILE_VIDEO = /\.(mp4|webm|ogv|ogg|mov|m4v)(\?.*)?$/i;

/** URL de archivo de video reproducible con <video>: HTTPS o ruta del mismo sitio. */
export function fileVideoUrl(value) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > 2000) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return FILE_VIDEO.test(raw) ? raw : null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return FILE_VIDEO.test(url.pathname + url.search) || FILE_VIDEO.test(url.pathname) ? url.href : null;
  } catch {
    return null;
  }
}

/** Describe el video de una lección: YouTube, Vimeo o archivo MP4/WebM. */
export function lessonVideo(lesson) {
  if (!lesson) return null;
  const candidates = [lesson.video_url, lesson.video?.watch_url, lesson.video?.embed_url, lesson.video?.url, lesson.video?.src, typeof lesson.video === "string" ? lesson.video : ""];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const embed = videoDescriptor(candidate);
    if (embed) return { kind: embed.provider, embed_url: embed.embed_url, watch_url: embed.watch_url };
    const file = fileVideoUrl(candidate);
    if (file) return { kind: "file", src: file };
  }
  if (lesson.video?.embed_url) {
    const embed = videoDescriptor(lesson.video.embed_url);
    if (embed) return { kind: embed.provider, embed_url: embed.embed_url, watch_url: embed.watch_url };
  }
  return null;
}

function durationOf(lesson, step) {
  const media = Array.isArray(step?.media) ? step.media : [];
  const match = media.find((m) => m && lesson?.title && sameText(m.title, lesson.title) && m.duration) || media.find((m) => m?.duration);
  const value = lesson?.duration || lesson?.video?.duration || match?.duration || "";
  return typeof value === "number" ? formatDuration(value) : String(value || "").trim();
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(total / 60), s = total % 60;
  return m + ":" + String(s).padStart(2, "0");
}

/**
 * Video protagonista arriba: el primero de las lecciones (o de `media`).
 * Devuelve también las demás lecciones con video para mostrarlas en su sección.
 */
export function heroVideo(step) {
  const lessons = stepLessons(step);
  for (const lesson of lessons) {
    const video = lessonVideo(lesson);
    if (video) return { video, lessonId: lesson.id, title: lesson.title || step?.title || "", duration: durationOf(lesson, step) };
  }
  for (const m of Array.isArray(step?.media) ? step.media : []) {
    const video = lessonVideo({ video_url: m?.url || m?.watch_url || m?.embed_url || "" });
    if (video) return { video, lessonId: null, title: m.title || step?.title || "", duration: String(m.duration || "").trim() };
  }
  return { video: null, lessonId: null, title: step?.title || "", duration: durationOf(null, step) };
}

/** Paso anterior y siguiente dentro del mismo curso, en orden del Roadmap. */
export function lessonNeighbors(steps, id) {
  const list = Array.isArray(steps) ? [...steps].sort((a, b) => (a.step_number ?? 0) - (b.step_number ?? 0)) : [];
  const index = list.findIndex((s) => s.id === id);
  if (index < 0) return { index: -1, total: list.length, previous: null, next: null };
  return { index, total: list.length, previous: list[index - 1] || null, next: list[index + 1] || null };
}

/** Destino de «← Menú»: el Roadmap del Blueprint o la ruta del curso. */
export function menuTarget(step) {
  return step?.course_id && step.course_id !== "top-producer" ? "course/" + step.course_id : "roadmap";
}

/** Escenario de práctica vinculado, si alguna lección lo trae. */
export function practiceTarget(step) {
  const linked = stepLessons(step).find((l) => l.practice_scenario_id);
  return linked ? "roleplay/" + linked.practice_scenario_id : "roleplay";
}
