import assert from "node:assert/strict";
import {
  dueStatus,
  formatDue,
  placeTask,
  quadrantOf,
  quadrantFlags,
  matchesFilter,
  EMPTY_FILTER,
  boardStats,
  resolveDoneColumn,
  initials,
  DEFAULT_COLUMNS,
} from "../src/lib/organizer.ts";

// Prazos
assert.equal(dueStatus("2026-12-09", "2026-12-10"), "overdue");
assert.equal(dueStatus("2026-12-10", "2026-12-10"), "today");
assert.equal(dueStatus("2026-12-11", "2026-12-10"), "tomorrow");
assert.equal(dueStatus("2026-12-15", "2026-12-10"), "soon");
assert.equal(dueStatus("2027-01-20", "2026-12-10"), "later");
assert.equal(dueStatus("2026-12-01", "2026-12-10", true), null);
assert.equal(dueStatus("", "2026-12-10"), null);
assert.equal(dueStatus("lixo", "2026-12-10"), null);
assert.equal(formatDue("2026-12-09", "overdue"), "Atrasada · 09/12");
assert.equal(formatDue("2026-12-24", "later"), "24/12");

// Posicionamento no Kanban
const t = (id, column) => ({
  id,
  column,
  title: id,
  description: "",
  priority: "media",
  category: "Geral",
  date: "",
});
const base = [t("a", "todo"), t("b", "todo"), t("c", "doing"), t("d", "todo")];
const order = (list, col) =>
  list
    .filter((x) => x.column === col)
    .map((x) => x.id)
    .join("");
assert.equal(order(placeTask(base, "d", "todo", "a"), "todo"), "dab");
assert.equal(order(placeTask(base, "a", "todo", null), "todo"), "bda");
const moved = placeTask(base, "c", "todo", "b");
assert.equal(order(moved, "todo"), "acbd");
assert.equal(order(moved, "doing"), "");
assert.equal(order(placeTask(base, "a", "empty", null), "empty"), "a");
assert.equal(placeTask(base, "zz", "todo", null), base);
assert.equal(placeTask(base, "a", "todo", "a"), base);

// Eisenhower (importante indefinido conta como importante)
assert.equal(quadrantOf({ urgente: true }), "q1");
assert.equal(quadrantOf({}), "q2");
assert.equal(quadrantOf({ urgente: true, importante: false }), "q3");
assert.equal(quadrantOf({ urgente: false, importante: false }), "q4");
for (const q of ["q1", "q2", "q3", "q4"]) assert.equal(quadrantOf(quadrantFlags(q)), q);

// Filtros (busca ignora acento e caixa, inclui subtarefas)
const task = {
  ...t("x", "todo"),
  title: "Criar VSL",
  category: "Copy",
  priority: "alta",
  assignee: "m1",
  subtasks: [{ id: "s", text: "Revisão de edição", completed: false }],
};
assert.ok(matchesFilter(task, { ...EMPTY_FILTER, query: "vsl" }));
assert.ok(matchesFilter(task, { ...EMPTY_FILTER, query: "edicao" }));
assert.ok(!matchesFilter(task, { ...EMPTY_FILTER, priority: "baixa" }));
assert.ok(matchesFilter(task, { ...EMPTY_FILTER, category: "Copy", assignee: "m1" }));
assert.ok(!matchesFilter(task, { ...EMPTY_FILTER, assignee: "none" }));

// Estatísticas
const stats = boardStats(
  [
    { ...t("1", "done"), priority: "alta", date: "2026-01-01" },
    { ...t("2", "todo"), priority: "alta", date: "2026-12-01" },
    { ...t("3", "todo"), date: "2026-12-10" },
    { ...t("4", "todo") },
  ],
  "done",
  "2026-12-10",
);
assert.deepEqual(stats, { total: 4, done: 1, rate: 25, highPending: 1, overdue: 1, dueToday: 1 });

assert.equal(resolveDoneColumn(DEFAULT_COLUMNS), "done");
assert.equal(
  resolveDoneColumn([
    { id: "a", title: "Fila", color: "red" },
    { id: "b", title: "Concluídas", color: "emerald" },
  ]),
  "b",
);
assert.equal(initials("joao.silva@x.com"), "JS");
assert.equal(initials("Ana"), "AN");

console.log("organizer: ok");
