// Lector de cursos: video, PDF descargable y contenido de un módulo.
// Lo usan la lección del alumno, la lección pública del invitado y la vista
// previa privada del CMS.
import React, { useState } from "react";
import { ArrowRight, BookOpen, Download, FileText, Play } from "lucide-react";
import { Button, ErrorBox, useAction } from "./ui";
import { isAssetDownload, safeHttpsUrl, TOP_PRODUCER_ID, videoDescriptor } from "./course-model.mjs";
import "./courses.css";

/** Video de YouTube o Vimeo: el iframe solo se carga cuando el alumno lo pide. */
export function CourseVideo({ lesson }) {
  const [playing, setPlaying] = useState(false);
  const video = videoDescriptor(lesson.video_url || lesson.video?.watch_url || lesson.video?.embed_url);
  if (!video) return null;
  const provider = video.provider === "youtube" ? "YouTube" : "Vimeo";
  return (
    <div className="course-video">
      {playing ? (
        <iframe
          src={video.embed_url}
          title={`Video: ${lesson.title}`}
          allow="fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)}>
          <span className="course-play-icon"><Play size={28} /></span>
          <strong>Reproducir video</strong>
          <span>{provider} · {lesson.title}</span>
        </button>
      )}
      <a href={video.watch_url} target="_blank" rel="noopener noreferrer">
        Abrir video en {provider} <ArrowRight size={14} />
      </a>
    </div>
  );
}

/** PDF de la lección. Se descarga con la sesión del usuario (no es un enlace público). */
export function CoursePdf({ pdf, api }) {
  const action = useAction();
  if (!pdf || !api) return null;
  const path = pdf.download_url;
  if (!isAssetDownload(path)) return null;
  const name = pdf.name || pdf.filename;
  return (
    <div className="course-pdf">
      <FileText size={24} />
      <div>
        <strong>{name || "Material de la lección.pdf"}</strong>
        <small>PDF{pdf.bytes ? ` · ${(pdf.bytes / 1024 / 1024).toFixed(1)} MB` : ""}</small>
      </div>
      <Button
        secondary
        disabled={action.busy}
        onClick={() =>
          action.run(async () => {
            const blob = await api(path, { responseType: "blob" }),
              href = URL.createObjectURL(blob),
              link = document.createElement("a");
            link.href = href;
            link.download = name || "material.pdf";
            link.click();
            setTimeout(() => URL.revokeObjectURL(href), 30000);
          }, "")
        }
      >
        <Download size={16} /> {action.busy ? "Descargando…" : "Descargar"}
      </Button>
      <ErrorBox error={action.error} />
    </div>
  );
}

/**
 * Contenido de un módulo. Los pasos del Blueprint clásico (sin `lessons`) se
 * muestran como una sola lección con sus guiones y checklist.
 */
export function CourseContent({ step, api, preview = false }) {
  const lessons = Array.isArray(step.lessons)
    ? step.lessons
    : [{ id: step.id, title: "", objective: step.purpose, body: "", scripts: step.scripts || [], checklist: step.checklist || [] }];
  return (
    <div className="course-content">
      {step.purpose && step.lessons && <p className="lead">{step.purpose}</p>}
      {lessons.length === 0 && <p className="muted">Este módulo todavía no tiene lecciones.</p>}
      {lessons.map((lesson, index) => (
        <article className="course-lesson" key={lesson.id || index}>
          {lesson.title && (
            <header>
              <span className="eyebrow">LECCIÓN {index + 1}</span>
              <h2>{lesson.title}</h2>
            </header>
          )}
          {lesson.objective && (
            <div className="course-objective">
              <strong>Lo que vas a practicar</strong>
              <p>{lesson.objective}</p>
            </div>
          )}
          {lesson.body && <div className="course-text">{lesson.body}</div>}
          <CourseVideo key={`${lesson.id}-${lesson.video_url || lesson.video?.id || ""}`} lesson={lesson} />
          <CoursePdf pdf={lesson.pdf} api={api} />
          {(lesson.scripts || []).map((script, i) => (
            <section className="script" key={script.id || i}>
              <small>{script.script_type === "official_approved_material" ? "MATERIAL APROBADO" : "GUION DE PRÁCTICA"}</small>
              <h3>{script.title}</h3>
              <p className="preserve">{script.body}</p>
              {script.compliance_note && <p className="fine-print">{script.compliance_note}</p>}
            </section>
          ))}
          {lesson.checklist?.length > 0 && (
            <section className="course-checklist">
              <h3>Antes de avanzar</h3>
              {lesson.checklist.map((item, i) => (
                <label className="check-row" key={`${lesson.id}-${i}`}>
                  <input type="checkbox" />
                  {item}
                </label>
              ))}
            </section>
          )}
          {lesson.practice_scenario_id &&
            (preview ? (
              <p className="fine-print">Práctica vinculada disponible al estudiar esta lección.</p>
            ) : (
              <a className="button secondary" href={`#roleplay/${lesson.practice_scenario_id}`}>
                Practicar con el coach <ArrowRight size={16} />
              </a>
            ))}
          {preview && !lesson.body && !lesson.video_url && (
            <p className="notice">Agrega texto o video antes de publicar esta lección.</p>
          )}
        </article>
      ))}
    </div>
  );
}

/** Portada del curso: imagen HTTPS o marca por defecto. */
export function CourseCover({ course, small = false }) {
  const cover = safeHttpsUrl(course.cover_url);
  return (
    <div className={`course-cover${small ? " course-cover-small" : ""}`}>
      {cover ? (
        <img src={cover} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <>
          <BookOpen size={small ? 24 : 38} />
          <span>{course.id === TOP_PRODUCER_ID ? "TOP PRODUCER" : "SALES ACADEMY"}</span>
        </>
      )}
    </div>
  );
}
