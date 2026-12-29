import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  lessonReading,
  heroVideo,
  lessonVideo,
  fileVideoUrl,
  lessonNeighbors,
  menuTarget,
  practiceTarget,
} from "./lesson-view-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");

const step4 = {
  id: "step_4",
  step_number: 4,
  title: "Discovery / Survey",
  description: "Learn travel patterns, goals, and objections.",
  purpose: "Train the exact behavior for this moment in the official Blueprint.",
  course_id: "top-producer",
  course_title: "Top Producer",
  status: "current",
  lessons: [
    {
      id: "legacy_step_4",
      title: "Discovery / Survey",
      objective: "",
      body: "Train the exact behavior for this moment in the official Blueprint.",
      video_url: "",
      video: null,
      scripts: [{ id: "s", script_type: "practice", title: "Discovery / Survey practice script", body: "Use this as training language, not legal or official contractual language.", compliance_note: "Practice scripts must be labeled as training guidance." }],
      checklist: ["Know the purpose", "Practice the transition", "Ask Smart Agent for coaching", "Run a roleplay"],
    },
  ],
  media: [],
};

test("lección estilo Skool: deduplica título y texto repetidos del paso 4", () => {
  const reading = lessonReading(step4);
  assert.equal(reading.description, "Learn travel patterns, goals, and objections.");
  assert.equal(reading.purpose, "Train the exact behavior for this moment in the official Blueprint.");
  assert.equal(reading.blocks.length, 1);
  assert.equal(reading.blocks[0].title, "", "el título de la lección repite el del paso");
  assert.equal(reading.blocks[0].body, "", "el cuerpo repite el propósito");
  assert.equal(reading.blocks[0].showLabel, false);
  // Guion y checklist se conservan.
  assert.equal(reading.blocks[0].scripts.length, 1);
  assert.equal(reading.blocks[0].checklist.length, 4);
  const all = [reading.description, reading.purpose, ...reading.blocks.flatMap((b) => [b.title, b.objective, b.body])].filter(Boolean);
  assert.equal(all.filter((x) => x.startsWith("Train the exact behavior")).length, 1);
  assert.equal(all.filter((x) => x === "Discovery / Survey").length, 0);
});

test("lección estilo Skool: descripción igual al título o al cuerpo no se duplica; varios módulos conservan lo distinto", () => {
  const same = lessonReading({ ...step4, description: "discovery / survey." });
  assert.equal(same.description, "");
  const multi = lessonReading({
    ...step4,
    lessons: [
      { id: "a", title: "Discovery / Survey", body: "Train the exact behavior for this moment in the official Blueprint.", scripts: [], checklist: [] },
      { id: "b", title: "Preguntas de descubrimiento", objective: "Learn travel patterns, goals, and objections.", body: "Pregunta por fechas, presupuesto y acompañantes.", scripts: [], checklist: ["Uno"] },
      { id: "c", title: "Preguntas de descubrimiento", body: "Pregunta por fechas, presupuesto y acompañantes.", scripts: [], checklist: [] },
    ],
  });
  assert.equal(multi.multiple, true);
  assert.equal(multi.blocks[0].title, "");
  assert.equal(multi.blocks[1].title, "Preguntas de descubrimiento");
  assert.equal(multi.blocks[1].objective, "", "objetivo igual a la descripción");
  assert.equal(multi.blocks[1].body, "Pregunta por fechas, presupuesto y acompañantes.");
  assert.equal(multi.blocks[1].showLabel, true);
  assert.equal(multi.blocks[2].title, "");
  assert.equal(multi.blocks[2].body, "", "cuerpo repetido de la lección anterior");
  assert.deepEqual(multi.blocks[1].checklist, ["Uno"]);
});

test("lección estilo Skool: video principal YouTube, Vimeo o archivo; sin video queda marcador", () => {
  assert.equal(heroVideo(step4).video, null);
  assert.equal(heroVideo(step4).title, "Discovery / Survey");
  const yt = lessonVideo({ video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
  assert.equal(yt.kind, "youtube");
  assert.match(yt.embed_url, /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  assert.equal(lessonVideo({ video_url: "https://vimeo.com/123456789" }).kind, "vimeo");
  assert.equal(lessonVideo({ video: { embed_url: "https://player.vimeo.com/video/123456789" } }).kind, "vimeo");
  assert.deepEqual(lessonVideo({ video_url: "https://cdn.example.com/leccion.mp4" }), { kind: "file", src: "https://cdn.example.com/leccion.mp4" });
  assert.equal(fileVideoUrl("/media/cms/leccion.webm"), "/media/cms/leccion.webm");
  assert.equal(fileVideoUrl("javascript:alert(1).mp4"), null);
  assert.equal(fileVideoUrl("http://cdn.example.com/a.mp4"), null);
  const second = heroVideo({ ...step4, lessons: [step4.lessons[0], { id: "v2", title: "Otra", video_url: "https://youtu.be/dQw4w9WgXcQ" }], media: [{ type: "video", title: "Otra", duration: "4:49" }] });
  assert.equal(second.video.kind, "youtube");
  assert.equal(second.lessonId, "v2");
  assert.equal(second.duration, "4:49");
});

test("lección estilo Skool: «Siguiente →» sigue el orden del Roadmap y se detiene en la última", () => {
  const steps = [
    { id: "step_2", step_number: 2 },
    { id: "step_1", step_number: 1 },
    { id: "step_3", step_number: 3 },
  ];
  assert.equal(lessonNeighbors(steps, "step_1").next.id, "step_2");
  assert.equal(lessonNeighbors(steps, "step_2").previous.id, "step_1");
  assert.equal(lessonNeighbors(steps, "step_3").next, null);
  assert.equal(lessonNeighbors(steps, "nope").index, -1);
  assert.equal(menuTarget(step4), "roadmap");
  assert.equal(menuTarget({ course_id: "otro-curso" }), "course/otro-curso");
  assert.equal(practiceTarget(step4), "roleplay");
  assert.equal(practiceTarget({ lessons: [{ practice_scenario_id: "sc_1" }] }), "roleplay/sc_1");
});

test("lección estilo Skool: barra superior con check, reproductor 16:9, ← Menú / Siguiente →, checklist y coach", async () => {
  const [learning, app, css] = await Promise.all([source("Learning.jsx"), source("App.jsx"), source("lesson-view.css")]);
  const lesson = learning.slice(learning.indexOf("export function Lesson("), learning.indexOf("export function Vault()"));
  // Barra superior: regreso, insignia + curso, check circular para completar.
  assert.match(lesson, /className="lesson-topbar"/);
  assert.match(lesson, /className="lesson-back"/);
  assert.match(lesson, /lesson-course-badge/);
  assert.match(lesson, /step\.course_title \|\| "Top Producer"/);
  assert.match(lesson, /className=\{"lesson-check" \+ \(done \? " is-done" : ""\)\}/);
  assert.match(lesson, /aria-pressed=\{done\}/);
  assert.match(lesson, /"\/api\/blueprint\/steps\/" \+ id \+ "\/complete"/);
  // Encabezado con PASO n y deduplicación.
  assert.match(lesson, /PASO \{step\.step_number\}/);
  assert.match(lesson, /lessonReading\(step\)/);
  assert.doesNotMatch(lesson, /<CourseContent/);
  // Reproductor 16:9 arriba, antes de la navegación; marcador «Video próximamente».
  assert.ok(lesson.indexOf("<LessonPlayer hero={hero} />") < lesson.indexOf('className="lesson-pager"'));
  assert.match(lesson, /Video próximamente/);
  assert.match(lesson, /<video src=\{video\.src\} controls/);
  assert.match(lesson, /<iframe/);
  assert.match(css, /aspect-ratio: 16 \/ 9/);
  assert.match(css, /border-radius: 16px/);
  // Navegación rápida.
  assert.match(lesson, /<ArrowLeft size=\{16\} \/> Menú/);
  assert.match(lesson, /href=\{"#" \+ menu\}/);
  assert.match(lesson, /Siguiente <ArrowRight size=\{16\} \/>/);
  assert.match(lesson, /href=\{"#lesson\/" \+ next\.id\}/);
  assert.match(lesson, /aria-disabled="true"/);
  // Checklist y acciones finales.
  assert.match(lesson, /className="lesson-check-row"/);
  assert.match(lesson, /type="checkbox"/);
  assert.match(lesson, /Antes de avanzar/);
  assert.match(lesson, /lesson-script/);
  assert.match(lesson, /"Completado ✓" : "Marcar como completado"/);
  assert.match(lesson, /Practicar con el coach/);
  assert.match(css, /padding-bottom: calc\(112px \+ env\(safe-area-inset-bottom\)\)/);
  // En celular la barra global se oculta en la lección.
  assert.match(app, /page === "lesson" \? " app-shell--lesson" : ""/);
  assert.match(css, /\.app-shell--lesson \.topbar \{\s*display: none;/);
});
