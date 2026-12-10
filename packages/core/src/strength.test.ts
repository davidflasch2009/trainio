import { expect, test } from "vite-plus/test";
import { buildIndex, type ExerciseMeta } from "./analytics.ts";
import { dayNumber } from "./dates.ts";
import { rangeOf } from "./progress.ts";
import {
  gainIndex,
  gainPoints,
  lastFix,
  linearRegression,
  median,
  repMaxima,
  robustSeries,
  strengthGains,
  strengthOf,
} from "./strength.ts";
import { entry, set, workout } from "./testing.ts";

const meta = new Map<string, ExerciseMeta>([
  ["bench", { category: "Push", muscleGroups: ["Brust"], cardio: false }],
  ["row", { category: "Pull", muscleGroups: ["Rücken"], cardio: false }],
]);
const today = dayNumber("2026-12-09");
const at = (d: number) => new Date((today - d) * 864e5).toISOString().slice(0, 10);
// bench: one session a week for 6 weeks, plus a light day in week 3
const index = buildIndex(
  [
    workout("w0", at(42), [entry("bench", [set(5, 100)]), entry("row", [set(10, 50)])]),
    workout("w1", at(35), [entry("bench", [set(5, 100)]), entry("row", [set(10, 50)])]),
    workout("w2", at(28), [entry("bench", [set(5, 102.5)]), entry("row", [set(10, 55)])]),
    workout("w2b", at(27), [entry("bench", [set(10, 60)])]),
    workout("w3", at(21), [entry("bench", [set(5, 105)]), entry("row", [set(10, 55)])]),
    workout("w4", at(14), [entry("bench", [set(5, 105)])]),
    workout("w5", at(7), [entry("bench", [set(3, 110)])]),
  ],
  meta,
  "epley",
);
const range = rangeOf("3m", { from: "", to: "" }, [], index.rows, today);
const bench = strengthOf(index, "bench");

test("strength gains use weekly bests against the median of the first weeks", () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 2, 3])).toBe(2.5);
  const rs = robustSeries(gainPoints(bench, range), "monday");
  expect(rs).toMatchObject({ k: 3, weeks: 6 });
  // the light day does not pull week 3 down; the first 3 weeks are the base
  expect(rs?.series.map((p) => p.start)).toEqual([true, true, true, false, false, false]);
  expect(rs?.base).toBeCloseTo(116.67, 1);
  expect(robustSeries(gainPoints(bench, range).slice(0, 3), "monday")).toBeNull();
  const gains = strengthGains(index, ["bench", "row"], range, "monday");
  // row has only 4 weeks: still counted; bench rose by about 4 %
  expect(gains.map((g) => g.id)).toEqual(["bench", "row"]);
  expect(gains[0]?.gain).toBeGreaterThan(3);
  const idx = gainIndex(gains);
  expect(idx[0]).toEqual({ x: today - 42, y: 0, n: 2 });
  expect(idx.at(-1)?.y).toBeGreaterThan(0);
});

test("rep maxima, the last form fix and the trend line", () => {
  expect(repMaxima(bench).slice(0, 3)).toEqual([
    { n: 1, weight: 110, reps: 3, day: today - 7 },
    { n: 2, weight: 110, reps: 3, day: today - 7 },
    { n: 3, weight: 110, reps: 3, day: today - 7 },
  ]);
  expect(repMaxima(bench).find((x) => x.n === 10)).toEqual({
    n: 10,
    weight: 60,
    reps: 10,
    day: today - 27,
  });
  expect(lastFix(bench)).toBeNull();
  expect(
    linearRegression([
      { x: 0, y: 1 },
      { x: 2, y: 5 },
    ]),
  ).toEqual({ slope: 2, intercept: 1 });
  expect(linearRegression([{ x: 1, y: 1 }])).toBeNull();
});
