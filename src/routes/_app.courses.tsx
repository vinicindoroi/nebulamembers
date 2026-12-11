import { createFileRoute, Outlet, useChildMatches } from "@tanstack/react-router";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { GraduationCap, RotateCcw, Search, X } from "lucide-react";
import { useCourses } from "@/hooks/use-courses";
import { useCourseBanners } from "@/hooks/use-course-banners";
import { useUsableBanners } from "@/hooks/use-usable-banners";
import { CourseBannerCarousel } from "@/components/members/CourseBannerCarousel";
import { EmptyState } from "@/components/members/PageHeader";
import { Billboard, Row, Tile } from "@/components/courses/CatalogUI";
import { matchesCourse, sortCatalog } from "@/lib/course-progress";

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

function CoursesList() {
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const deferredSearch = useDeferredValue(search);
  const { data: courses = [], isLoading } = useCourses();
  const { data: bannerData, isError: bannersError } = useCourseBanners();
  const {
    usable: banners,
    ready: bannersReady,
    markBroken,
  } = useUsableBanners(bannerData?.config.banners ?? [], bannerData?.urls);
  const bannersResolved = Boolean(bannerData) || bannersError;
  const hasBanners = bannersResolved && banners.length > 0 && !!bannerData;

  const totals = useMemo(() => {
    const lessons = courses.reduce((s, c) => s + c.totalLessons, 0);
    const done = courses.reduce((s, c) => s + c.completedLessons, 0);
    return { lessons, done, pct: lessons ? Math.round((done / lessons) * 100) : 0 };
  }, [courses]);

  const rows = useMemo(() => {
    const inProgress = sortCatalog(
      courses.filter((c) => c.status === "progress"),
      "recent",
    );
    const fresh = courses.filter((c) => c.status === "new" && c.totalLessons > 0);
    const done = sortCatalog(
      courses.filter((c) => c.status === "done"),
      "recent",
    );
    const tags = Array.from(new Set(courses.map((c) => c.tag).filter((t): t is string => !!t)));
    const list: { id: string; title: string; subtitle?: string; items: typeof courses }[] = [];
    if (inProgress.length)
      list.push({ id: "continue", title: "Continue assistindo", items: inProgress });
    if (fresh.length && fresh.length < courses.length)
      list.push({
        id: "new",
        title: "Novos para você",
        subtitle: `${fresh.length} ${fresh.length === 1 ? "curso" : "cursos"} para começar`,
        items: fresh,
      });
    // Fileiras por categoria só com 3+ cursos; o resto vai para uma fileira geral.
    const bigTags = tags.filter((t) => courses.filter((c) => c.tag === t).length >= 3);
    for (const t of bigTags)
      list.push({
        id: `tag-${t}`,
        title: t,
        items: sortCatalog(
          courses.filter((c) => c.tag === t),
          "recommended",
        ),
      });
    const rest = courses.filter((c) => !c.tag || !bigTags.includes(c.tag));
    if (rest.length)
      list.push({
        id: "all",
        title: bigTags.length ? "Mais cursos" : "Todos os cursos",
        subtitle: bigTags.length
          ? undefined
          : `${courses.length} ${courses.length === 1 ? "curso" : "cursos"}`,
        items: sortCatalog(rest, "recommended"),
      });
    if (done.length)
      list.push({
        id: "done",
        title: "Assista de novo",
        subtitle: "Cursos que você concluiu",
        items: done,
      });
    return list;
  }, [courses]);

  const featured = useMemo(() => {
    const pick = [
      ...sortCatalog(
        courses.filter((c) => c.status === "progress"),
        "recent",
      ),
      ...courses.filter((c) => c.status === "new" && c.totalLessons > 0),
    ];
    return (pick.length ? pick : courses).slice(0, 5);
  }, [courses]);

  const query = deferredSearch.trim();
  const results = useMemo(
    () =>
      query
        ? sortCatalog(
            courses.filter((c) => matchesCourse(c, query)),
            "recommended",
          )
        : [],
    [courses, query],
  );
  const showBillboard =
    !query && !isLoading && bannersResolved && bannersReady && !hasBanners && featured.length > 0;

  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchRef.current?.focus());
  };
  const closeSearch = () => {
    setSearch("");
    setSearchOpen(false);
  };

  return (
    <div className="nfx courses-catalog pb-12">
      <div className="nfx-top" data-overlay={showBillboard || undefined}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="nb-page-icon !h-10 !w-10 !rounded-xl" aria-hidden>
            <GraduationCap className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="nb-eyebrow">Aprendizado</p>
            <h1 className="text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
              Cursos
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="nfx-search" data-open={searchOpen || !!search || undefined}>
            <button
              type="button"
              onClick={openSearch}
              className="nfx-search-btn"
              aria-label="Buscar cursos"
              tabIndex={searchOpen ? -1 : 0}
            >
              <Search className="h-5 w-5" />
            </button>
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => {
                if (!search) setSearchOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  closeSearch();
                  e.currentTarget.blur();
                }
              }}
              placeholder="Títulos, categorias…"
              aria-label="Buscar cursos"
            />
            {search && (
              <button
                type="button"
                onClick={closeSearch}
                className="nfx-search-btn"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          {courses.length > 0 && (
            <div
              className="nfx-total"
              title={`${totals.done} de ${totals.lessons} aulas concluídas`}
            >
              <span className="nfx-total-bar">
                <span style={{ width: `${totals.pct}%` }} />
              </span>
              <span className="tabular-nums">{totals.pct}%</span>
            </div>
          )}
        </div>
      </div>

      {!query && hasBanners && (
        <div className="nfx-banners">
          <CourseBannerCarousel
            banners={banners}
            urls={bannerData!.urls}
            intervalSeconds={bannerData!.config.intervalSeconds}
            onImageError={markBroken}
          />
        </div>
      )}
      {showBillboard && <Billboard courses={featured} />}

      {isLoading ? (
        <div className="space-y-10 pt-6" aria-hidden>
          <div className="nfx-skel-bill" />
          {[0, 1].map((r) => (
            <div key={r} className="space-y-3">
              <div className="h-5 w-48 animate-pulse rounded bg-foreground/10" />
              <div className="flex gap-3 overflow-hidden">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-video w-[min(78vw,19rem)] shrink-0 animate-pulse rounded-xl bg-foreground/[0.06]"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : courses.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={GraduationCap}
          title="Nenhum curso disponível ainda"
          text="Assim que um curso for liberado para o seu plano, ele aparece aqui."
        />
      ) : query ? (
        <section className="space-y-4 pt-6">
          <h2 className="text-sm text-muted-foreground">
            {results.length
              ? `${results.length} ${results.length === 1 ? "resultado" : "resultados"} para “${query}”`
              : ""}
          </h2>
          {results.length ? (
            <div className="nfx-grid">
              {results.map((c) => (
                <Tile key={c.id} course={c} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Search}
              title={`Nada encontrado para “${query}”`}
              text="Tente outro termo, como o nome do curso ou a categoria."
              action={
                <button
                  type="button"
                  onClick={closeSearch}
                  className="nfx-btn nfx-btn-info !h-10 !text-sm"
                >
                  <RotateCcw className="h-4 w-4" /> Limpar busca
                </button>
              }
            />
          )}
        </section>
      ) : (
        <div className="nfx-rows" data-under-bill={showBillboard || undefined}>
          {rows.map((r) => (
            <Row key={r.id} title={r.title} subtitle={r.subtitle} count={r.items.length}>
              {r.items.map((c) => (
                <Tile key={c.id} course={c} />
              ))}
            </Row>
          ))}
        </div>
      )}
    </div>
  );
}
