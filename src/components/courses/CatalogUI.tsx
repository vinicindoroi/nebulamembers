import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, GraduationCap, Info, Play } from "lucide-react";
import type { CourseWithProgress } from "@/hooks/use-courses";
import { formatMinutes } from "@/lib/course-progress";
import { ProgressiveBlur } from "@/components/ui/progressive-blur";

export function ctaLabel(c: CourseWithProgress) {
  if (c.status === "done") return "Rever";
  if (c.status === "progress") return "Continuar";
  return "Assistir";
}

export function courseMeta(c: CourseWithProgress) {
  return [
    `${c.totalLessons} ${c.totalLessons === 1 ? "aula" : "aulas"}`,
    formatMinutes(c.totalMinutes),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Link para o curso; "Continuar" abre direto na próxima aula. */
export function CourseLink({
  course,
  resume = true,
  className,
  children,
  ariaLabel,
  tabIndex,
}: {
  course: CourseWithProgress;
  resume?: boolean;
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
  tabIndex?: number;
}) {
  const aula =
    resume && course.status === "progress" && course.nextLessonId ? course.nextLessonId : undefined;
  return (
    <Link
      to="/courses/$courseId"
      params={{ courseId: course.id }}
      search={aula ? { aula } : {}}
      className={className}
      aria-label={ariaLabel}
      tabIndex={tabIndex}
    >
      {children}
    </Link>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Destaque em tela cheia que alterna entre os cursos indicados (para ao passar o mouse e com movimento reduzido). */
export function Billboard({
  courses,
  intervalMs = 9000,
}: {
  courses: CourseWithProgress[];
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const [hold, setHold] = useState(false);
  const reduced = useReducedMotion();
  const n = courses.length;

  useEffect(() => {
    setIndex((i) => (i < n ? i : 0));
  }, [n]);
  useEffect(() => {
    if (n < 2 || hold || reduced) return;
    const t = window.setTimeout(() => setIndex((i) => (i + 1) % n), intervalMs);
    return () => window.clearTimeout(t);
  }, [index, n, hold, reduced, intervalMs]);

  if (!n) return null;
  const c = courses[index];
  return (
    <section
      className="nfx-bill"
      aria-roledescription="carrossel"
      aria-label="Cursos em destaque"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocusCapture={() => setHold(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHold(false);
      }}
    >
      {courses.map((x, i) => (
        <div key={x.id} className="nfx-bill-bg" data-active={i === index || undefined} aria-hidden>
          {x.banner_url || x.cover_url ? <img src={(x.banner_url || x.cover_url)!} alt="" /> : <span className="nfx-bill-fallback" />}
        </div>
      ))}
      <div className="nfx-bill-shade" aria-hidden />

      <div key={c.id} className="nfx-bill-body">
        <p className="nfx-kicker">
          <span className="nfx-kicker-dot" />
          {c.status === "progress"
            ? "Continue assistindo"
            : c.status === "done"
              ? "Concluído"
              : "Em destaque"}
          {c.tag && <span className="text-foreground/60">· {c.tag}</span>}
        </p>
        <h2 className="nfx-bill-title font-course-display">{c.title}</h2>
        <p className="nfx-bill-meta">
          {c.status === "progress" && <span className="nfx-match">{c.progress}% assistido</span>}
          <span>{courseMeta(c)}</span>
        </p>
        {c.status === "progress" && c.nextLessonTitle ? (
          <p className="nfx-bill-desc">
            Próxima aula:{" "}
            <strong className="font-semibold text-foreground">{c.nextLessonTitle}</strong>
          </p>
        ) : (
          c.description && <p className="nfx-bill-desc line-clamp-3">{c.description}</p>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <CourseLink course={c} className="nfx-btn nfx-btn-play">
            <Play className="h-5 w-5" fill="currentColor" /> {ctaLabel(c)}
          </CourseLink>
          <CourseLink course={c} resume={false} className="nfx-btn nfx-btn-info">
            <Info className="h-5 w-5" /> Ver aulas
          </CourseLink>
        </div>
        {c.status === "progress" && (
          <div className="nfx-bill-progress" aria-hidden>
            <span style={{ width: `${c.progress}%` }} />
          </div>
        )}
      </div>

      {n > 1 && (
        <div className="nfx-dots" role="tablist" aria-label="Escolher destaque">
          {courses.map((x, i) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={x.title}
              onClick={() => setIndex(i)}
              className="nfx-dot"
              data-active={i === index || undefined}
              style={{ ["--dur" as string]: `${intervalMs}ms` }}
              data-paused={hold || reduced || undefined}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/** Fileira horizontal com setas que aparecem ao passar o mouse. */
export function Row({
  title,
  subtitle,
  children,
  count,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  count: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft < 8,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8,
    });
  }, []);
  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, count]);
  const page = (dir: -1 | 1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" });
  };
  return (
    <section className="nfx-row">
      <header className="nfx-row-head">
        <h2 className="font-course-display">{title}</h2>
        {subtitle && <span className="text-xs text-muted-foreground">{subtitle}</span>}
      </header>
      <div className="nfx-row-wrap">
        <button
          type="button"
          className="nfx-arrow"
          data-side="start"
          hidden={edges.start}
          onClick={() => page(-1)}
          aria-label={`Voltar em ${title}`}
        >
          <ChevronLeft className="h-7 w-7" />
        </button>
        <div ref={ref} className="nfx-track no-scrollbar" onScroll={measure}>
          {children}
        </div>
        <button
          type="button"
          className="nfx-arrow"
          data-side="end"
          hidden={edges.end}
          onClick={() => page(1)}
          aria-label={`Avançar em ${title}`}
        >
          <ChevronRight className="h-7 w-7" />
        </button>
      </div>
    </section>
  );
}

/** Capa do curso com as informações por cima: título, aulas, progresso e play. */
export function Tile({ course, rank }: { course: CourseWithProgress; rank?: number }) {
  const bg =
    course.gradient_from || course.gradient_to
      ? `linear-gradient(135deg, ${course.gradient_from ?? "var(--card)"}, ${course.gradient_to ?? "var(--background)"})`
      : undefined;
  return (
    <CourseLink
      course={course}
      className="nfx-tile group"
      ariaLabel={`${ctaLabel(course)} ${course.title}`}
    >
      {rank != null && (
        <span className="nfx-rank" aria-hidden>
          {rank}
        </span>
      )}
      <div className="nfx-tile-card" style={bg ? { background: bg } : undefined}>
        {course.cover_url ? (
          <img src={course.cover_url} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className="nfx-tile-fallback" aria-hidden>
            <GraduationCap className="h-8 w-8" />
          </span>
        )}
        <ProgressiveBlur className="nfx-tile-blur" />
        {course.status === "done" && (
          <span className="nfx-tile-badge">
            <CheckCircle2 className="h-3.5 w-3.5" /> Concluído
          </span>
        )}
        <div className="nfx-tile-info">
          {course.title_visible && (
            <p className="nfx-tile-title font-course-display">{course.title}</p>
          )}
          <div className="nfx-tile-more">
            <span className="nfx-tile-play" aria-hidden>
              <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" />
            </span>
            <span className="min-w-0 truncate">
              {course.status === "progress" && course.nextLessonTitle
                ? `Próxima: ${course.nextLessonTitle}`
                : courseMeta(course)}
            </span>
          </div>
        </div>
        {course.status === "progress" && (
          <div className="nfx-tile-progress" aria-label={`${course.progress}% concluído`}>
            <span style={{ width: `${course.progress}%` }} />
          </div>
        )}
      </div>
    </CourseLink>
  );
}
