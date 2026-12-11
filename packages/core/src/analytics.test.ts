import { expect, test } from "vite-plus/test";
import {
  buildIndex,
  e1rm,
  repsAtPercent,
  streak,
  weekVolume,
  workoutScore,
  type ExerciseMeta,
} from "./analytics.ts";
import { dayNumber } from "./dates.ts";
import { entry, set, workout } from "./testing.ts";

const meta = new Map<string, ExerciseMeta>([
  ["bench", { category: "Push", muscleGroups: ["Brust", "Trizeps"], cardio: false }],
  ["row", { category: "Pull", muscleGroups: ["Rücken"], cardio: false }],
  ["run", { category: "Cardio", muscleGroups: ["Ausdauer"], cardio: true }],
]);

test("e1RM formulas", () => {
  expect(e1rm(100, 8, "epley")).toBeCloseTo(126.667, 3);
  expect(e1rm(100, 8, "brzycki")).toBeCloseTo(124.138, 3);
  expect(e1rm(100, 8, "avg")).toBeCloseTo(125.402, 3);
  expect(e1rm(100, 40, "brzycki")).toBeCloseTo(e1rm(100, 40, "epley"), 9);
  expect(e1rm(0, 8, "epley")).toBe(0);
  expect(e1rm(100, 0, "epley")).toBe(0);
});

test("reps at a share of the 1RM follow the chosen formula", () => {
  expect(repsAtPercent(100, "brzycki")).toBe(1);
  expect(repsAtPercent(90, "epley")).toBe(3);
  expect(repsAtPercent(90, "brzycki")).toBe(5);
  expect(repsAtPercent(90, "avg")).toBe(4);
  expect(repsAtPercent(50, "epley")).toBe(30);
  expect(repsAtPercent(99, "brzycki")).toBe(1);
});

test("a row counts work sets, both sides, form-fix sets and rest gaps", () => {
  const w = workout("w", "2026-01-05", [
    entry("bench", [
      set(10, 40, { warmup: true }),
      set(5, 100, { doneAt: 1000, rpe: 8 }),
      set(5, 100, { doneAt: 61_000, rpe: 4 }),
      set(5, 60, { fix: true, doneAt: 151_000 }),
      set(5, 100, { done: false }),
    ]),
    entry("row", [set(10, 20, { repsR: 8, doneAt: 156_000 })]),
  ]);
  const { rows, sessions } = buildIndex([w], meta, "epley");
  const row = rows[0];
  expect(row).toMatchObject({
    planned: 5,
    done: 4,
    sets: 4,
    reps: 33,
    volume: 1000 + 300 + 360,
    rpeCount: 2,
    avgRpe: 6,
    restAvg: 75,
    exercises: ["bench", "row"],
    primary: { Brust: 2.5, Rücken: 1 },
    secondary: { Trizeps: 2.5 },
    repBins: [3, 1, 0, 0],
    cardioOnly: false,
  });
  const bench = sessions.get("bench")?.[0];
  expect(bench).toMatchObject({
    kind: "strength",
    maxWeight: 100,
    repsAtMax: 5,
    volumeNoFix: 1000,
    setsNoFix: 2,
  });
  expect(sessions.get("row")?.[0]).toMatchObject({ reps: 18, list: [{ reps: 8, sides: [10, 8] }] });
});

test("cardio has its own numbers and no score", () => {
  const w = workout("c", "2026-01-05", [
    entry("run", [set(0, 0, { durationSec: 1800, distKm: 5, level: 3 })]),
  ]);
  const index = buildIndex([w], meta, "epley");
  expect(index.rows[0]).toMatchObject({
    cardioSec: 1800,
    cardioKm: 5,
    cardioOnly: true,
    planned: 0,
  });
  expect(index.sessions.get("run")?.[0]).toMatchObject({ kind: "cardio", kmh: 10, level: 3 });
  expect(workoutScore(index, "c")).toBeNull();
});

test("records count from the last form fix on", () => {
  const index = buildIndex(
    [
      workout("a", "2026-01-01", [entry("bench", [set(5, 100)])]),
      workout("b", "2026-01-08", [entry("bench", [set(5, 110)])]),
      workout("c", "2026-01-15", [entry("bench", [set(5, 60)], { formFix: { note: "depth" } })]),
      workout("d", "2026-01-22", [entry("bench", [set(5, 70)])]),
    ],
    meta,
    "epley",
  );
  expect(index.prEvents.map((p) => [p.workoutId, p.weight])).toEqual([
    ["b", 110],
    ["d", 70],
  ]);
});

const scored = buildIndex(
  [
    workout("w1", "2026-01-05", [entry("bench", [set(8, 100), set(8, 100), set(8, 100)])]),
    workout("w2", "2026-01-12", [
      entry("bench", [set(8, 105, { rpe: 8 }), set(8, 105, { rpe: 8 }), set(8, 105, { rpe: 8 })]),
    ]),
    workout("w3", "2026-01-19", [
      entry("bench", [
        set(8, 105, { rpe: 10 }),
        set(8, 105, { rpe: 10 }),
        set(8, 105, { done: false }),
      ]),
    ]),
  ],
  meta,
  "epley",
);

test("the first workout scales completion up to 100", () => {
  expect(workoutScore(scored, "w1")).toEqual({
    score: 100,
    parts: { progress: null, done: 1, effort: null },
    prs: 0,
    bonus: 0,
    scaled: true,
  });
});

test("clear progress, all sets and good effort cap at 100 with the PR bonus", () => {
  expect(workoutScore(scored, "w2")).toMatchObject({
    score: 100,
    parts: { progress: 1, done: 1, effort: 1 },
    prs: 1,
    bonus: 3,
  });
});

test("less volume, a missed set and RPE 10 score low", () => {
  const s = workoutScore(scored, "w3");
  expect(s?.parts.progress).toBe(0);
  expect(s?.parts.done).toBeCloseTo(2 / 3, 9);
  expect(s?.parts.effort).toBeCloseTo(0.7, 9);
  expect(s?.score).toBe(37);
});

test("the week streak counts back from this or last week", () => {
  const rows = scored.rows;
  expect(streak(rows, dayNumber("2026-01-21"), "monday")).toMatchObject({
    current: 3,
    best: 3,
    thisWeek: 1,
  });
  expect(streak(rows, dayNumber("2026-01-26"), "monday")).toMatchObject({
    current: 3,
    thisWeek: 0,
  });
  expect(streak(rows, dayNumber("2026-02-02"), "monday")).toMatchObject({ current: 0, best: 3 });
});

test("this week's volume compares with last week up to the same day", () => {
  const rows = buildIndex(
    [
      workout("a", "2026-01-12", [entry("bench", [set(10, 100)])]),
      workout("b", "2026-01-14", [entry("bench", [set(10, 50)])]),
      workout("c", "2026-01-19", [entry("bench", [set(10, 80)])]),
    ],
    meta,
    "epley",
  ).rows;
  expect(weekVolume(rows, dayNumber("2026-01-21"), "monday")).toEqual({
    volume: 800,
    before: 1000,
  });
  expect(weekVolume(rows, dayNumber("2026-01-19"), "monday")).toEqual({
    volume: 800,
    before: 1000,
  });
  expect(weekVolume(rows, dayNumber("2026-01-20"), "monday")).toEqual({
    volume: 800,
    before: 1000,
  });
  expect(weekVolume(rows, dayNumber("2026-01-22"), "monday")).toEqual({
    volume: 800,
    before: 1500,
  });
});
