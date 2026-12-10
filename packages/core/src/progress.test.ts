import { expect, test } from "vite-plus/test";
import { buildIndex, type ExerciseMeta } from "./analytics.ts";
import { dayNumber } from "./dates.ts";
import {
  favourite,
  heatLevels,
  nextPrAttempt,
  phasesOf,
  previousRange,
  rangeOf,
  startPeriod,
  statsBetween,
  tierOf,
  trafficLights,
} from "./progress.ts";
import { entry, set, workout } from "./testing.ts";

const meta = new Map<string, ExerciseMeta>([
  ["bench", { category: "Push", muscleGroups: ["Brust"], cardio: false }],
  ["row", { category: "Pull", muscleGroups: ["Rücken"], cardio: false }],
]);
const today = dayNumber("2026-12-09");
const at = (d: number) => new Date((today - d) * 864e5).toISOString().slice(0, 10);
const index = buildIndex(
  [
    workout("a", at(60), [entry("bench", [set(5, 100)]), entry("row", [set(10, 60)])]),
    workout("b", at(40), [entry("bench", [set(5, 105)]), entry("row", [set(10, 60)])]),
    workout("c", at(20), [entry("bench", [set(5, 100)]), entry("row", [set(10, 50)])]),
    workout("d", at(10), [entry("bench", [set(5, 102.5)])]),
  ],
  meta,
  "epley",
);

test("a period becomes a range: presets, a phase up to today, a custom range, else everything", () => {
  const phases = phasesOf({
    phases: [
      { id: "p1", name: "Cut", type: "cut", from: at(30), to: "" },
      { id: "p2", name: "Old", type: "x", from: at(90), to: at(70) },
      { id: 3, from: "nope" },
    ],
  });
  expect(phases.map((p) => [p.id, p.type])).toEqual([
    ["p1", "cut"],
    ["p2", "other"],
  ]);
  const none = { from: "", to: "" };
  expect(rangeOf("4w", none, phases, index.rows, today)).toMatchObject({
    from: today - 27,
    len: 28,
  });
  expect(rangeOf("ph:p1", none, phases, index.rows, today)).toMatchObject({
    from: today - 30,
    to: today,
  });
  expect(rangeOf("custom", { from: at(5), to: at(9) }, phases, index.rows, today)).toMatchObject({
    from: today - 9,
    to: today - 5,
    len: 5,
    custom: true,
  });
  expect(startPeriod({}, phases)).toBe("3m");
  expect(startPeriod({ progPeriod: "1y" }, phases)).toBe("1y");
  expect(startPeriod({ progPeriod: "ph:p1" }, phases)).toBe("ph:p1");
  expect(startPeriod({ progPeriod: "ph:gone" }, phases)).toBe("all");
  const all = rangeOf("", none, phases, index.rows, today);
  expect(all).toMatchObject({ from: today - 60, all: true });
  expect(previousRange(all)).toBeNull();
  expect(previousRange(rangeOf("4w", none, phases, index.rows, today))).toMatchObject({
    from: today - 55,
    to: today - 28,
  });
});

test("progress cards: stats, next record, traffic lights, favourite, heat levels and tiers", () => {
  expect(statsBetween(index, today - 45, today)).toMatchObject({ workouts: 3, sets: 5 });
  const attempt = nextPrAttempt(index, () => true, today, 2.5);
  // row matched its record (60 × 10 ≈ 80 e1RM) in its last month; +1.5 % at 3 reps, on the 2.5 kg grid
  expect(attempt).toEqual({ exerciseId: "row", reps: 3, weight: 75 });
  expect(nextPrAttempt(index, () => false, today, 2.5)).toBeNull();
  expect(trafficLights(index, () => true, today).map((x) => [x.exerciseId, x.light])).toEqual([
    ["row", "red"],
    ["bench", "yellow"],
  ]);
  expect(favourite(index.rows)).toEqual(["bench", 4]);
  const level = heatLevels([100, 200, 300, 400, 0]);
  expect([0, 100, 200, 300, 400].map(level)).toEqual([1, 1, 1, 2, 3]);
  expect(tierOf(30, [10, 50, 100])).toEqual({ n: 1, next: 50, share: 0.5 });
  expect(tierOf(120, [10, 50, 100])).toEqual({ n: 3, next: null, share: 1 });
});
