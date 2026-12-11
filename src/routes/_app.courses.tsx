import { createFileRoute, Link, Outlet, useChildMatches } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Play,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useCourses, type CourseWithProgress } from "@/hooks/use-courses";
import { useCourseBanners } from "@/hooks/use-course-banners";
import { useUsableBanners } from "@/hooks/use-usable-banners";
import { CourseBannerCarousel } from "@/components/members/CourseBannerCarousel";
import { EmptyState, PageHeader } from "@/components/members/PageHeader";
import { PeriodPill, SectionHead } from "@/components/dashboard/DashUI";
import {
  formatMinutes,
  matchesCourse,
  sortCatalog,
  type CatalogSort,
  type CourseStatus,
} from "@/lib/course-progress";

export const Route = createFileRoute("/_app/courses")({
  component: CoursesPage,
  head: () => ({
    meta: [
      { title: "Cursos — Nebula Members" },
      { name: "description", content: "Explore os cursos disponíveis na área de membros Nebula." },
      { property: "og:title", content: "Cursos — Nebula Members" },
      {
        property: "og:description",
        content: "Explore os cursos disponíveis na área de membros Nebula.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function CoursesPage() {
  const childMatches = useChildMatches();
  if (childMatches.length > 0) return <Outlet />;
  return <CoursesList />;
}

type StatusFilter = "all" | CourseStatus;
const SORT_KEY = "nebula_courses_sort";
const SORTS: { value: CatalogSort; label: string }[] = [
  { value: "recommended", label: "Recomendados" },
  { value: "recent", label: "Vistos por último" },
  { value: "progress", label: "Maior progresso" },
  { value: "az", label: "A–Z" },
];

function lessonsLabel(n: number) {
  return `${n} ${n === 1 ? "aula" : "aulas"}`;
}

function ctaLabel(c: CourseWithProgress) {
  if (c.status === "done") return "Rever curso";
  if (c.status === "progress") return "Continuar";
  return "Começar";
}

/** Link para o curso; em andamento abre direto na próxima aula. */
function CourseLink({
  course,
  className,
  children,
  ariaLabel,
}: {
  course: CourseWithProgress;
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  const aula =
    course.status === "progress" && course.nextLessonId ? course.nextLessonId : undefined;
  return (
    <Link
      to="/courses/$courseId"
      params={{ courseId: course.id }}
      search={aula ? { aula } : {}}
      className={className}
      aria-label={ariaLabel}
    >
      {children}
    </Link>
  );
}

function CoursesList() {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<CatalogSort>("recommended");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const { data: courses = [], isLoading } = useCourses();
  const { data: bannerData, isError: bannersError } = useCourseBanners();
  const {
    usable: banners,
    ready: bannersReady,
    markBroken,
  } = useUsableBanners(bannerData?.config.banners ?? [], bannerData?.urls);
  const bannersResolved = Boolean(bannerData) || bannersError;

  useEffect(() => {
    const saved = localStorage.getItem(SORT_KEY) as CatalogSort | null;
    if (saved && SORTS.some((s) => s.value === saved)) setSort(saved);
  }, []);
  const changeSort = (v: CatalogSort) => {
    setSort(v);
    try {
      localStorage.setItem(SORT_KEY, v);
    } catch {
      /* ignore */
    }
  };

  const tags = useMemo(
    () => Array.from(new Set(courses.map((c) => c.tag).filter((t): t is string => !!t))),
    [courses],
  );
  const counts = useMemo(() => {
    const n = { all: courses.length, progress: 0, new: 0, done: 0 };
    courses.forEach((c) => {
      n[c.status]++;
    });
    return n;
  }, [courses]);
  const totals = useMemo(() => {
    const lessons = courses.reduce((s, c) => s + c.totalLessons, 0);
    const done = courses.reduce((s, c) => s + c.completedLessons, 0);
    return { lessons, done, pct: lessons ? Math.round((done / lessons) * 100) : 0 };
  }, [courses]);

  const inProgress = useMemo(
    () =>
      sortCatalog(
        courses.filter((c) => c.status === "progress"),
        "recent",
      ),
    [courses],
  );
  const featured = inProgress[0] ?? courses.find((c) => c.status === "new") ?? courses[0];

  const visible = useMemo(
    () =>
      sortCatalog(
        courses.filter(
          (c) =>
            (status === "all" || c.status === status) &&
            (!tag || c.tag === tag) &&
            matchesCourse(c, deferredSearch),
        ),
        sort,
      ),
    [courses, status, tag, deferredSearch, sort],
  );
  const filtered = status !== "all" || !!tag || !!search.trim();
  const clear = () => {
    setStatus("all");
    setTag(null);
    setSearch("");
  };

  const statusOptions: { value: StatusFilter; label: string }[] = [
    { value: "all", label: `Todos · ${counts.all}` },
    { value: "progress", label: `Em andamento · ${counts.progress}` },
    { value: "new", label: `Não iniciados · ${counts.new}` },
    { value: "done", label: `Concluídos · ${counts.done}` },
  ];

  const showHero =
    !isLoading && featured && bannersResolved && bannersReady && banners.length === 0;
  const continueList = showHero ? inProgress.filter((c) => c.id !== featured.id) : inProgress;

  return (
    <div className="courses-catalog crs mx-auto w-full max-w-[1600px] space-y-8 pb-12">
      <PageHeader
        icon={GraduationCap}
        eyebrow="Aprendizado"
        title="Cursos"
        subtitle="Continue de onde parou ou descubra o próximo curso."
        actions={
          courses.length > 0 && (
            <div
              className="crs-total"
              title={`${totals.done} de ${totals.lessons} aulas concluídas`}
            >
              <ProgressRing value={totals.pct} size={38} />
              <div className="leading-tight">
                <p className="text-sm font-semibold tabular-nums">
                  {totals.done} de {totals.lessons} aulas
                </p>
                <p className="text-xs text-muted-foreground">
                  {counts.done} de {counts.all}{" "}
                  {counts.all === 1 ? "curso concluído" : "cursos concluídos"}
                </p>
              </div>
            </div>
          )
        }
      />

      {bannersResolved && banners.length > 0 && bannerData && (
        <CourseBannerCarousel
          banners={banners}
          urls={bannerData.urls}
          intervalSeconds={bannerData.config.intervalSeconds}
          onImageError={markBroken}
        />
      )}

      {showHero && <Hero course={featured} />}

      {continueList.length > 0 && (
        <section className="space-y-4">
          <SectionHead icon={Clock} eyebrow="Seu progresso" title="Continue de onde parou" />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {continueList.slice(0, 6).map((c) => (
              <ContinueCard key={c.id} course={c} />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <SectionHead
          icon={BookOpen}
          eyebrow="Catálogo"
          title="Todos os cursos"
          subtitle={
            !isLoading && filtered
              ? `${visible.length} de ${courses.length} ${courses.length === 1 ? "curso" : "cursos"}`
              : undefined
          }
        />

        <div className="crs-toolbar">
          <div className="hidden md:block">
            <PeriodPill
              options={statusOptions}
              value={status}
              onChange={setStatus}
              label="Situação"
            />
          </div>
          <select
            className="nb-select md:hidden"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
            aria-label="Situação"
          >
            {statusOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label className="crs-search">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cursos"
              aria-label="Buscar cursos"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="crs-clear"
                aria-label="Limpar busca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
          <select
            className="nb-select"
            value={sort}
            onChange={(e) => changeSort(e.target.value as CatalogSort)}
            aria-label="Ordenar cursos"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {tags.length > 1 && (
          <div
            className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
            role="group"
            aria-label="Categorias"
          >
            <button
              type="button"
              className="crs-chip"
              aria-pressed={!tag}
              onClick={() => setTag(null)}
            >
              Todas
            </button>
            {tags.map((t) => (
              <button
                key={t}
                type="button"
                className="crs-chip"
                aria-pressed={tag === t}
                onClick={() => setTag(tag === t ? null : t)}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="crs-grid" aria-hidden>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="space-y-3">
                <div className="aspect-video animate-pulse rounded-2xl bg-foreground/[0.06]" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-foreground/[0.08]" />
                <div className="h-1 w-full rounded bg-foreground/[0.06]" />
              </div>
            ))}
          </div>
        ) : courses.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="Nenhum curso disponível ainda"
            text="Assim que um curso for liberado para o seu plano, ele aparece aqui."
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Nenhum curso com esses filtros"
            text={
              search.trim()
                ? `Nada encontrado para “${search.trim()}”.`
                : "Tente outra situação ou categoria."
            }
            action={
              <button type="button" onClick={clear} className="crs-btn-ghost">
                <RotateCcw className="h-4 w-4" /> Limpar filtros
              </button>
            }
          />
        ) : (
          <div className="crs-grid">
            {visible.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ProgressRing({ value, size = 44 }: { value: number; size?: number }) {
  const r = (size - 6) / 2,
    len = 2 * Math.PI * r;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="crs-ring"
      role="img"
      aria-label={`${value}% concluído`}
    >
      <circle cx={size / 2} cy={size / 2} r={r} className="crs-ring-track" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        className="crs-ring-value"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - value / 100)}
      />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle">
        {value}%
      </text>
    </svg>
  );
}

function Cover({ course, className = "" }: { course: CourseWithProgress; className?: string }) {
  const bg =
    course.gradient_from || course.gradient_to
      ? `linear-gradient(135deg, ${course.gradient_from ?? "var(--card)"}, ${course.gradient_to ?? "var(--background)"})`
      : undefined;
  return (
    <div className={`crs-cover ${className}`} style={bg ? { background: bg } : undefined}>
      {course.cover_url ? (
        <img src={course.cover_url} alt="" loading="lazy" decoding="async" />
      ) : (
        <span className="crs-cover-fallback" aria-hidden>
          <GraduationCap className="h-8 w-8" />
        </span>
      )}
    </div>
  );
}

function Meta({ course }: { course: CourseWithProgress }) {
  const parts = [lessonsLabel(course.totalLessons), formatMinutes(course.totalMinutes)].filter(
    Boolean,
  );
  return <span>{parts.join(" · ")}</span>;
}

function Hero({ course }: { course: CourseWithProgress }) {
  return (
    <CourseLink course={course} className="crs-hero group">
      {course.cover_url && (
        <img src={course.cover_url} alt="" aria-hidden className="crs-hero-img" />
      )}
      <div className="crs-hero-shade" />
      <div className="relative flex h-full max-w-xl flex-col justify-end gap-3 p-6 sm:p-10">
        <span className="nb-eyebrow text-primary">
          {course.status === "progress" ? "Continue assistindo" : "Comece por aqui"}
        </span>
        {course.title_visible && (
          <h2 className="font-course-display text-3xl font-bold leading-tight sm:text-5xl">
            {course.title}
          </h2>
        )}
        {course.status === "progress" && course.nextLessonTitle ? (
          <p className="text-sm text-foreground/80 sm:text-base">
            Próxima aula:{" "}
            <strong className="font-semibold text-foreground">{course.nextLessonTitle}</strong>
          </p>
        ) : (
          course.description && (
            <p className="line-clamp-2 text-sm text-foreground/75 sm:text-base">
              {course.description}
            </p>
          )
        )}
        <div className="mt-2 flex flex-wrap items-center gap-4">
          <span className="crs-btn">
            <Play className="h-4 w-4" fill="currentColor" /> {ctaLabel(course)}
          </span>
          {course.status === "progress" ? (
            <span className="flex min-w-40 items-center gap-2 text-xs text-muted-foreground">
              <span className="crs-bar w-28">
                <span style={{ width: `${course.progress}%` }} />
              </span>
              {course.completedLessons}/{course.totalLessons} aulas
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              <Meta course={course} />
            </span>
          )}
        </div>
      </div>
    </CourseLink>
  );
}

function ContinueCard({ course }: { course: CourseWithProgress }) {
  return (
    <CourseLink
      course={course}
      className="crs-continue group"
      ariaLabel={`Continuar ${course.title}`}
    >
      <Cover course={course} className="w-32 shrink-0 sm:w-40" />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <p className="truncate text-sm font-semibold group-hover:text-primary">{course.title}</p>
        {course.nextLessonTitle && (
          <p className="truncate text-xs text-muted-foreground">
            Próxima: {course.nextLessonTitle}
          </p>
        )}
        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="crs-bar flex-1">
            <span style={{ width: `${course.progress}%` }} />
          </span>
          <span className="tabular-nums">{course.progress}%</span>
        </div>
      </div>
      <span className="crs-play" aria-hidden>
        <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
      </span>
    </CourseLink>
  );
}

function CourseCard({ course }: { course: CourseWithProgress }) {
  return (
    <CourseLink course={course} className="crs-card group">
      <div className="relative">
        <Cover course={course} />
        {course.status === "done" ? (
          <span className="crs-badge" data-done>
            <CheckCircle2 className="h-3.5 w-3.5" /> Concluído
          </span>
        ) : course.status === "progress" ? (
          <span className="crs-badge">{course.progress}%</span>
        ) : null}
        <span className="crs-play crs-play-over" aria-hidden>
          <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
        </span>
      </div>
      <div className="space-y-2 px-1 pt-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {course.tag && <span className="crs-tag">{course.tag}</span>}
          <Meta course={course} />
        </div>
        {course.title_visible && (
          <h3 className="font-course-display line-clamp-2 text-base font-bold leading-snug transition-colors group-hover:text-primary">
            {course.title}
          </h3>
        )}
        <span className="crs-bar block">
          <span style={{ width: `${course.progress}%` }} />
        </span>
        <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">
            {course.status === "progress" && course.nextLessonTitle
              ? `Próxima: ${course.nextLessonTitle}`
              : course.status === "done"
                ? "Todas as aulas concluídas"
                : course.totalLessons
                  ? "Ainda não iniciado"
                  : "Aulas em breve"}
          </span>
          <span className="shrink-0 font-medium text-foreground/80 group-hover:text-primary">
            {ctaLabel(course)} →
          </span>
        </p>
      </div>
    </CourseLink>
  );
}
