import { expect, test } from "vite-plus/test";
import { newSet, type DraftEntry } from "./draft.ts";
import {
  bumpEntryGoal,
  entryGoalApplied,
  entryGoalOf,
  entryGoalSummary,
  typeEntryGoal,
} from "./entry-goal.ts";
import { translator } from "./i18n.ts";
import { settingsOf } from "./settings.ts";

const t = translator("en");
const settings = settingsOf({ unit: "kg", defaultRestSec: 120, weightSteps: 2.5 });
const entry: DraftEntry = {
  uid: "e",
  exerciseId: "bench",
  exerciseName: "Bench",
  uni: false,
  target: { sets: 3, reps: "8-12", restSec: 90, notes: "" },
  note: "slow",
  formFix: null,
  effort: null,
  hr: null,
  suggestion: null,
  extra: {},
  sets: [newSet({ reps: 10, weightKg: 80, done: true }), newSet({ weightKg: 80 }), newSet()],
};

test("the goal editor starts from the target, steps and checks its fields", () => {
  const g = entryGoalOf(entry, false, settings);
  expect(g).toEqual({ sets: 3, low: 8, high: 12, weight: 80, rest: 90, note: "slow", apply: true });
  const ctx = { sec: false, done: 1, weightSteps: 2.5 };
  expect(bumpEntryGoal({ ...g, sets: 1 }, "sets", -1, ctx).sets).toBe(1);
  expect(bumpEntryGoal(g, "high", -1, ctx).high).toBe(11);
  expect(bumpEntryGoal({ ...g, high: 9 }, "high", -1, ctx).high).toBeNull();
  expect(bumpEntryGoal({ ...g, weight: 81 }, "weight", 1, ctx).weight).toBe(82.5);
  expect(bumpEntryGoal({ ...g, rest: 900 }, "rest", 1, ctx).rest).toBe(900);
  expect(bumpEntryGoal(g, "low", 1, { ...ctx, sec: true }).low).toBe(13);
  expect(typeEntryGoal(g, "rest", "1:30", 1).rest).toBe(90);
  expect(typeEntryGoal(g, "sets", "0", 2).sets).toBe(2);
  expect(typeEntryGoal(g, "high", "5", 1).high).toBeNull();
  expect(typeEntryGoal(g, "weight", "", 1).weight).toBeNull();
  expect(entryGoalSummary(g, false, "kg", t, "de")).toBe(
    `3 × 8–12 @ 80 kg · ${t("goal.summaryRest", { clock: "01:30" })}`,
  );
  expect(entryGoalApplied({ ...g, note: " x " }, settingsOf({ unit: "lb" }))).toMatchObject({
    weightKg: 80 * 0.45359237,
    note: "x",
    restSec: 90,
  });
});
