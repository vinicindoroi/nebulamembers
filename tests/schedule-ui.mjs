import assert from "node:assert/strict";
import { countdownLabel, buildCallIcs, nextOpenDays } from "../src/lib/schedule-ui.ts";

const now = new Date("2026-12-11T12:00:00Z");
assert.equal(countdownLabel("2026-12-11T11:00:00Z", now), "agora");
assert.equal(countdownLabel("2026-12-11T12:25:00Z", now), "em 25 min");
assert.equal(countdownLabel("2026-12-11T15:00:00Z", now), "em 3 h");
assert.equal(countdownLabel("2026-12-12T12:00:00Z", now), "amanhã");
assert.equal(countdownLabel("2026-12-15T12:00:00Z", now), "em 4 dias");

const ics = buildCallIcs({
  id: "b1",
  start: "2026-12-12T13:00:00Z",
  end: "2026-12-12T13:30:00Z",
  title: "Call, mentoria; 1:1",
  description: "linha 1\nlinha 2",
  now,
});
assert.ok(ics.includes("DTSTART:20261212T130000Z"));
assert.ok(ics.includes("DTEND:20261212T133000Z"));
assert.ok(ics.includes("SUMMARY:Call\\, mentoria\\; 1:1"));
assert.ok(ics.includes("DESCRIPTION:linha 1\\nlinha 2"));
assert.ok(ics.includes("UID:b1@nebula-members"));
assert.ok(ics.endsWith("END:VCALENDAR\r\n"));

const from = new Date(2026, 11, 11);
const open = nextOpenDays(from, 10, (d) => (d.getDay() === 0 ? 0 : d.getDate() % 2), 3);
assert.deepEqual(
  open.map((x) => x.date.getDate()),
  [11, 15, 17],
);
assert.equal(nextOpenDays(from, 5, () => 0).length, 0);
console.log("schedule-ui: ok");
