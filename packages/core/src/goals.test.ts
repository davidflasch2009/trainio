import { expect, test } from "vite-plus/test";
import { buildIndex, type ExerciseMeta } from "./analytics.ts";
import {
  best1rm,
  bestForReps,
  goalFromForm,
  goalState,
  goalSuggestion,
  goalsOf,
  goalsReached,
  goalsWith,
  goalsWithout,
} from "./goals.ts";
import { entry, set, workout } from "./testing.ts";

const meta = new Map<string, ExerciseMeta>([
  ["bench", { category: "Push", muscleGroups: ["Brust"], cardio: false }],
]);
const workouts = [
  workout("a", "2026-01-01", [
    entry("bench", [set(8, 100), set(10, 90), set(12, 95, { done: false })]),
  ]),
  workout("b", "2026-01-08", [entry("bench", [set(5, 60)], { formFix: { note: "" } })]),
  workout("c", "2026-01-15", [entry("bench", [set(8, 70), set(10, 40, { warmup: true })])]),
];
const index = buildIndex(workouts, meta, "epley");

test("goals are read from the settings, old ones without a type count as e1RM", () => {
  expect(
    goalsOf({
      goals: [
        { id: "g1", exId: "bench", type: "wr", kg: 100, reps: 8, reachedAt: null },
        { id: "g2", exId: "bench", kg: 150 },
        { id: "g3", kg: 1 },
      ],
    }),
  ).toEqual([
    { id: "g1", exerciseId: "bench", type: "wr", kg: 100, reps: 8, reachedAt: null },
    { id: "g2", exerciseId: "bench", type: "e1rm", kg: 150, reps: 0, reachedAt: null },
  ]);
  expect(goalsOf({})).toEqual([]);
});

test("the heaviest done work set with enough reps", () => {
  expect(bestForReps(workouts, "bench", 8)).toEqual({ weight: 100, reps: 8 });
  expect(bestForReps(workouts, "bench", 10)).toEqual({ weight: 90, reps: 10 });
  expect(bestForReps(workouts, "bench", 13)).toBeNull();
});

test("goal progress counts from the last form fix on", () => {
  const wr = {
    id: "g",
    exerciseId: "bench",
    type: "wr" as const,
    kg: 80,
    reps: 8,
    reachedAt: null,
  };
  expect(goalState(wr, index, workouts)).toEqual({
    current: 70,
    best: { weight: 70, reps: 8 },
    progress: 0.875,
    reached: false,
  });
  const e1rm = { ...wr, type: "e1rm" as const, kg: 85 };
  expect(goalState(e1rm, index, workouts)).toMatchObject({
    best: { weight: 70, reps: 8 },
    reached: true,
  });
  expect(goalState({ ...wr, kg: 200, reachedAt: 5 }, index, workouts).reached).toBe(true);
});

test("a workout reaches open goals by a heavy enough set or e1RM", () => {
  const goal = { id: "g", exerciseId: "bench", reps: 8, reachedAt: null };
  const [a] = workouts;
  if (!a) throw new Error("no workout");
  const reached = goalsReached(
    [
      { ...goal, type: "wr", kg: 100 },
      { ...goal, type: "wr", kg: 101 },
      { ...goal, type: "e1rm", kg: 120 },
      { ...goal, type: "e1rm", kg: 100, reachedAt: 1 },
    ],
    a,
    "epley",
  );
  expect(reached.map((r) => [r.goal.type, r.goal.kg, Math.round(r.best)])).toEqual([
    ["wr", 100, 100],
    ["e1rm", 120, 127],
  ]);
});

const reached = () => true;

test("the goal editor suggests, checks and keeps the reached date", () => {
  // since the form fix: 70 × 8 is the best set, Epley 1RM ≈ 88.7
  expect(Math.round(best1rm(index, "bench"))).toBe(89);
  expect(goalSuggestion("wr", 8, { weight: 100 }, 0, "kg")).toBe(102.5);
  expect(goalSuggestion("wr", 8, null, 89, "kg")).toBe(72.5);
  expect(goalSuggestion("e1rm", 0, null, 89, "kg")).toBe(100);
  expect(goalSuggestion("wr", 8, null, 0, "kg")).toBeNull();
  const ctx = { id: "g", exerciseId: "bench", old: null, unit: "kg" as const, now: 5 };
  expect(goalFromForm({ type: "wr", weight: "", reps: "8" }, { ...ctx, reached })).toEqual({
    error: "goals.needWeight",
  });
  expect(goalFromForm({ type: "wr", weight: "100", reps: "0" }, { ...ctx, reached })).toEqual({
    error: "goals.needReps",
  });
  const saved = goalFromForm({ type: "wr", weight: "100", reps: "8" }, { ...ctx, reached });
  expect(saved).toEqual({
    reachedAt: 5,
    fields: { id: "g", exId: "bench", type: "wr", kg: 100, reps: 8, createdAt: 5, reachedAt: 5 },
  });
  const old = { id: "g", exId: "bench", type: "wr", kg: 100, reps: 8, createdAt: 2, reachedAt: 3 };
  expect(
    goalFromForm({ type: "wr", weight: "100", reps: "8" }, { ...ctx, old, now: 9, reached }),
  ).toMatchObject({ reachedAt: 3, fields: { createdAt: 2 } });
  expect(
    goalFromForm(
      { type: "e1rm", weight: "120", reps: "" },
      { ...ctx, old, now: 9, reached: () => false },
    ),
  ).toMatchObject({ reachedAt: null, fields: { type: "e1rm", kg: 120, reachedAt: null } });
  expect(goalsWith([{ id: "a" }, { id: "g", kg: 1 }], { id: "g", kg: 2 })).toEqual([
    { id: "a" },
    { id: "g", kg: 2 },
  ]);
  expect(goalsWithout([{ id: "a" }, "x"], "a")).toEqual(["x"]);
});
