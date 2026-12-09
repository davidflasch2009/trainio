import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import {
  nextPlanDay,
  planOf,
  plannedDays,
  templateMinutes,
  templateOf,
  templateSets,
} from "./templates.ts";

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

const isCardio = (id: string) => id === "run" || id === "bike";

test("a template's sets and minutes count work sets with their rest, cardio by its target", () => {
  const t = templateOf("t", {
    exercises: [
      { exerciseId: "bench", sets: 3, reps: "8", restSec: 90 },
      { exerciseId: "row", sets: 2, reps: "10", restSec: 0 },
      { exerciseId: "run", sets: 1, reps: "25" },
      { exerciseId: "bike", sets: 1, reps: "" },
    ],
  });
  expect(templateSets(t, isCardio)).toBe(5);
  expect(templateMinutes(t, isCardio, 120)).toBe(
    Math.round((3 * 135 + 2 * 165 + 25 * 60 + 20 * 60) / 60) + 5,
  );
  expect(templateMinutes(templateOf("e", {}), isCardio, 120)).toBe(0);
});
