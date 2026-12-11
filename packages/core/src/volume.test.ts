import { expect, test } from "vite-plus/test";
import { buildIndex, type ExerciseMeta } from "./analytics.ts";
import { dayNumber } from "./dates.ts";
import { rangeOf } from "./progress.ts";
import { cumulative, meanDone, repBins, volumeItems, weeksOf, workoutTypes } from "./volume.ts";
import { entry, set, workout } from "./testing.ts";

const meta = new Map<string, ExerciseMeta>([
  ["bench", { category: "Push", muscleGroups: ["Brust", "Trizeps"], cardio: false }],
  ["dip", { category: "Push", muscleGroups: ["Trizeps", "Brust"], cardio: false }],
  ["run", { category: "Cardio", muscleGroups: ["Ausdauer"], cardio: true }],
]);
const index = buildIndex(
  [
    workout("a", "2026-01-05", [
      entry("bench", [set(5, 100), set(12, 60)]),
      entry("dip", [set(20, 0)]),
    ]),
    workout("b", "2026-01-12", [entry("bench", [set(8, 80)])]),
    workout("c", "2026-01-13", [entry("run", [{ durationSec: 1200, distKm: 4, done: true }])]),
    workout("d", "2025-01-06", [entry("bench", [set(5, 90)])]),
  ],
  meta,
  "epley",
);
const primaryOf = (id: string) => meta.get(id)?.muscleGroups[0];

test("volume items per scope: workouts without pure cardio, one exercise, or a main muscle", () => {
  const sets = [3, 8, 15, 20, 0].map((reps) => ({
    reps,
    weight: 0,
    rpe: null,
    seconds: 0,
    fix: false,
  }));
  expect(repBins(sets)).toEqual([1, 1, 1, 1]);
  const total = volumeItems(index, "total", "", "", primaryOf, (id) => id);
  expect(total.map((x) => x.day)).toEqual(
    ["2025-01-06", "2026-01-05", "2026-01-12"].map(dayNumber),
  );
  expect(total[1]).toMatchObject({ volume: 1220, sets: 3, bins: [1, 0, 1, 1] });
  const bench = volumeItems(index, "exercise", "bench", "", primaryOf, () => "Bench");
  expect(bench.map((x) => [x.volume, x.name])).toEqual([
    [450, "Bench"],
    [1220, "Bench"],
    [640, "Bench"],
  ]);
  // the dip helps the chest but is not its main muscle: its volume does not count for Brust
  const chest = volumeItems(index, "muscle", "", "Brust", primaryOf, (id) => id);
  expect(chest.map((x) => [x.volume, x.sets])).toEqual([
    [450, 1],
    [1220, 2],
    [640, 1],
  ]);
});

test("weeks of a range, the mean of finished weeks, the year curve and workout types", () => {
  const today = dayNumber("2026-01-14");
  const r = rangeOf("4w", { from: "", to: "" }, [], index.rows, today);
  expect(weeksOf(r, "monday").length).toBe(5);
  expect(meanDone([2, 4, 100], 2)).toBe(3);
  const items = volumeItems(index, "total", "", "", primaryOf, (id) => id);
  expect(cumulative(items, 2026).slice(0, 3)).toEqual([0, 1220, 1860]);
  expect(cumulative(items, 2025)[1]).toBe(450);
  const all = rangeOf("all", { from: "", to: "" }, [], index.rows, today);
  // the three strength workouts share a name: one type, the last one against the first one
  expect(
    workoutTypes(index.rows, all).map((x) => [x.rows.length, x.first, x.last, x.mean]),
  ).toEqual([[3, 450, 640, 770]]);
});
