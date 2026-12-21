import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { exerciseOf } from "./exercises.ts";
import {
  activeAfterDelete,
  copyOf,
  nextPlanDay,
  planFields,
  planOf,
  plannedDays,
  templateFields,
  templateMinutes,
  templateOf,
  templateRow,
  plansWithout,
  templateSets,
  withoutExercise,
  withoutTemplate,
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

const exists = (id: string | null) => id === "push";

test("the editors fill defaults, refuse what cannot be saved and drop missing workouts", () => {
  const defaults = { defSets: 4, defReps: "6-8", defaultRestSec: 150 };
  const run = exerciseOf("run", { defaultUnit: "cardio" });
  const plank = exerciseOf("plank", { defaultUnit: "sec" });
  const curl = exerciseOf("curl", { name: "Kurzhantel Curl einarmig" });
  expect(templateRow(run, defaults)).toMatchObject({ sets: 1, reps: "", restSec: 0, uni: null });
  expect(templateRow(plank, defaults)).toMatchObject({ sets: 4, reps: "60", restSec: 150 });
  const row = { exerciseId: "curl", sets: 0, reps: "10", restSec: 0, notes: "", uni: null };
  expect(templateFields(" ", [row], () => curl, 90, 0, 5)).toEqual({ error: "tpl.nameMissing" });
  expect(templateFields("Arme", [], () => curl, 90, 0, 5)).toEqual({ error: "tpl.noExercises" });
  expect(templateFields(" Arme ", [row], () => curl, 90, 0, 5)).toEqual({
    fields: {
      name: "Arme",
      exercises: [{ ...row, sets: 1, restSec: 90, uni: templateRow(curl, defaults).uni }],
      createdAt: 5,
    },
  });
  expect(planFields("PPL", [null, "gone"], exists, 3, 5)).toEqual({ error: "plan.noWorkoutDay" });
  expect(planFields("PPL", ["push", "gone", null], exists, 3, 5)).toMatchObject({
    fields: { schedule: ["push", null, null], createdAt: 3 },
  });
  expect(withoutTemplate(["push", "legs", "push"], "push")).toEqual([null, "legs", null]);
  const day = { name: "Push", exercises: [{ exerciseId: "a" }, { exerciseId: "b" }, "junk"] };
  expect(withoutExercise(day, "a")).toEqual({
    name: "Push",
    exercises: [{ exerciseId: "b" }, "junk"],
  });
  expect(withoutExercise({ name: "Empty" }, "a")).toEqual({ name: "Empty", exercises: [] });
});

test("duplicating copies the fields under a new name; deleting clears the plans and moves the active one", () => {
  const original = { name: "Push", exercises: [{ exerciseId: "x" }], createdAt: 1 };
  expect(copyOf(original, "Push (copy)", 50)).toEqual({
    name: "Push (copy)",
    exercises: [{ exerciseId: "x" }],
    createdAt: 50,
  });
  const plans = [
    { id: "a", name: "A", schedule: ["push", null, "pull"], createdAt: 1 },
    { id: "b", name: "B", schedule: ["pull"], createdAt: 2 },
  ];
  expect(plansWithout(plans, "push")).toEqual([{ id: "a", schedule: [null, null, "pull"] }]);
  expect(activeAfterDelete(plans, "a", "a")).toBe("b");
  expect(activeAfterDelete(plans, "b", "a")).toBeNull();
  expect(activeAfterDelete([plans[0]!], "a", "a")).toBe("");
});
