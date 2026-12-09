import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { nextPlanDay, planOf, plannedDays, templateOf } from "./templates.ts";

const push = templateOf("push", {
  name: "Push",
  exercises: [{ exerciseId: "ex_bankdruecken", sets: "3", reps: 8, restSec: 90 }, { sets: 2 }],
});

test("templates and plans are read leniently", () => {
  expect(push.exercises).toEqual([
    { exerciseId: "ex_bankdruecken", sets: 3, reps: "8", restSec: 90, notes: "", uni: null },
  ]);
  expect(planOf("old", { days: [] })).toBeNull();
  expect(planOf("p", { name: "PPL", schedule: ["push", "", null, 3] })?.schedule).toEqual([
    "push",
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
});

test("the next planned day skips today once trained", () => {
  const plan = planOf("p", { schedule: ["push", null, "push", null, null, null, null] });
  if (!plan) throw new Error("plan");
  const templates = new Map([["push", push]]);
  const monday = dayNumber("2026-12-07");
  expect(nextPlanDay(plan, templates, monday, false)).toMatchObject({ inDays: 0, dow: 0 });
  expect(nextPlanDay(plan, templates, monday, true)).toMatchObject({ inDays: 2, dow: 2 });
  expect(nextPlanDay(plan, new Map(), monday, false)).toBeNull();
  expect(plannedDays(plan, templates)).toBe(2);
});
