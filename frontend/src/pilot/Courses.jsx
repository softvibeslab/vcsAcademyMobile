// Catálogo de cursos (#courses) y página de un curso (#course/:id).
import React from "react";
import { ArrowRight } from "lucide-react";
import { Back, Empty, ErrorBox, Header, Loading, useRemote } from "./ui";
import { Roadmap } from "./Learning";
import { CourseCover } from "./CourseReader";
import { TOP_PRODUCER_ID } from "./course-model.mjs";

export function CourseCatalog({ api }) {
  const r = useRemote(api, "/api/courses");
  return (
    <div className="course-catalog">
      <Back to="roadmap">Roadmap</Back>
      <Header
        eyebrow="TU ACADEMIA"
        title="Cursos para tu siguiente paso."
        subtitle="Explora el contenido publicado y continúa aprendiendo a tu ritmo."
      />
      {r.busy ? (
        <Loading />
      ) : r.error ? (
        <ErrorBox error={r.error} retry={r.retry} />
      ) : r.data.courses?.length ? (
        <div className="course-grid">
          {r.data.courses.map((course) => (
            <a className="course-catalog-card" key={course.id} href={`#course/${course.id}`}>
              <CourseCover course={course} />
              <div>
                <span className="eyebrow">
                  {course.module_count} {course.module_count === 1 ? "MÓDULO" : "MÓDULOS"}
                </span>
                <h2>{course.title}</h2>
                <p>{course.description || "Abre el curso para conocer sus módulos y materiales."}</p>
                <strong>
                  Ver curso <ArrowRight size={18} />
                </strong>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <Empty title="Estamos preparando nuevos cursos">Los cursos publicados aparecerán aquí.</Empty>
      )}
    </div>
  );
}

/** Ruta de un curso: reutiliza el Roadmap con los módulos del catálogo público. */
export function CoursePage({ api, id, onLocked, ...props }) {
  const r = useRemote(api, `/api/public/catalog?course_id=${encodeURIComponent(id)}`, props.revision);
  if (r.busy) return <Loading />;
  if (r.error)
    return (
      <>
        <Back to="courses">Cursos</Back>
        <ErrorBox error={r.error} retry={r.retry} />
      </>
    );
  const course = r.data.course || {
    id,
    title: id === TOP_PRODUCER_ID ? "Top Producer Roadmap" : "Tu curso",
    description: "",
  };
  return (
    <>
      <Back to="courses">Todos los cursos</Back>
      <Roadmap {...props} api={api} data={{ ...props.data, steps: r.data.steps || [] }} onLocked={onLocked} course={course} />
    </>
  );
}
