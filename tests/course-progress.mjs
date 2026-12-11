import assert from "node:assert/strict";
import {
  orderLessons,
  nextLesson,
  summarizeCourse,
  formatMinutes,
  sortCatalog,
  matchesCourse,
} from "../src/lib/course-progress.ts";

const modules = [
  { id: "m2", position: 2 },
  { id: "m1", position: 1 },
];
const lessons = [
  { id: "b1", module_id: "m2", position: 1, title: "B1", duration_min: 10 },
  { id: "a2", module_id: "m1", position: 2, title: "A2", duration: 5 },
  { id: "x", module_id: null, position: 0, title: "Solta", duration_min: 30 },
  { id: "a1", module_id: "m1", position: 1, title: "A1", duration_min: 15 },
];
const ordered = orderLessons(lessons, modules);
assert.deepEqual(
  ordered.map((l) => l.id),
  ["a1", "a2", "b1", "x"],
);
assert.equal(nextLesson(ordered, new Set(["a1"])).id, "a2");
assert.equal(nextLesson(ordered, new Set(["a1", "a2", "b1", "x"])), null);

const s = summarizeCourse(
  ordered,
  new Set(["a1", "b1"]),
  new Map([
    ["a1", "2026-12-01T10:00:00Z"],
    ["b1", "2026-12-05T10:00:00Z"],
  ]),
);
assert.deepEqual(s, {
  totalLessons: 4,
  completedLessons: 2,
  progress: 50,
  status: "progress",
  nextLessonId: "a2",
  nextLessonTitle: "A2",
  lastActivityAt: "2026-12-05T10:00:00Z",
  totalMinutes: 60,
});
assert.equal(summarizeCourse([], new Set(), new Map()).status, "new");
assert.equal(summarizeCourse([], new Set(), new Map()).progress, 0);
assert.equal(summarizeCourse(ordered, new Set(["a1", "a2", "b1", "x"]), new Map()).status, "done");
// progresso de aula que não pertence ao curso não conta
assert.equal(summarizeCourse(ordered, new Set(["zz"]), new Map()).completedLessons, 0);

assert.equal(formatMinutes(0), "");
assert.equal(formatMinutes(45), "45 min");
assert.equal(formatMinutes(120), "2h");
assert.equal(formatMinutes(100), "1h 40min");

const c = (title, status, progress, lastActivityAt = null) => ({
  title,
  status,
  progress,
  lastActivityAt,
});
const list = [
  c("Zeta", "new", 0),
  c("Alfa", "done", 100, "2026-11-01"),
  c("Beta", "progress", 30, "2026-12-01"),
  c("Gama", "progress", 60, "2026-12-09"),
];
assert.deepEqual(
  sortCatalog(list, "recommended").map((x) => x.title),
  ["Gama", "Beta", "Zeta", "Alfa"],
);
assert.deepEqual(
  sortCatalog(list, "az").map((x) => x.title),
  ["Alfa", "Beta", "Gama", "Zeta"],
);
assert.deepEqual(
  sortCatalog(list, "progress").map((x) => x.title),
  ["Alfa", "Gama", "Beta", "Zeta"],
);
assert.deepEqual(
  sortCatalog(list, "recent").map((x) => x.title),
  ["Gama", "Beta", "Alfa", "Zeta"],
);

assert.ok(matchesCourse({ title: "Tráfego Pago", description: null, tag: null }, "trafego"));
assert.ok(matchesCourse({ title: "X", description: null, tag: "Meta Ads" }, "meta"));
assert.ok(!matchesCourse({ title: "X", description: "y", tag: null }, "copy"));

console.log("course-progress: ok");
