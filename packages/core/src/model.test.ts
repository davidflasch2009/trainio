import { strengthSelection, exerciseStrength, groupStrength } from "./strength-progress.ts";
import { translator } from "./i18n.ts";
import { trendLine } from "./strength.ts";
import { volumeProgress } from "./volume-progress.ts";
import { rangeOf, timeAvg } from "./progress.ts";
import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { keyOf, type Fields } from "./docs.ts";
import { fromLegacy, seedDocs } from "./legacy.ts";
import { lastBodyWeight, modelOf, recentBodyWeight } from "./model.ts";

const doc = (collection: Parameters<typeof keyOf>[0], id: string, data: Fields) => ({
  id: keyOf(collection, id),
  updatedAt: 1,
  data,
});

test("the model reads every collection once per docs list", () => {
  const docs = [
    ...seedDocs(5),
    doc("meta", "settings", { activePlanId: "p", e1rmFormula: "brzycki" }),
    doc("templates", "b", { name: "B", createdAt: 2 }),
    doc("templates", "a", { name: "A", createdAt: 1 }),
    doc("plans", "p", { name: "Plan", schedule: ["a"] }),
    doc("plans", "old", { name: "Old", days: [] }),
    doc("workouts", "w", {
      date: "2026-12-01",
      bodyWeightKg: 80,
      entries: [{ exerciseId: "ex_bankdruecken", sets: [{ reps: 5, weightKg: 100 }] }],
    }),
    doc("workouts", "bad", { date: "yesterday" }),
    doc("progress", "p1", { date: "2026-12-03", bodyWeightKg: 79.5 }),
    doc("prs", "ex_bankdruecken", { best1RM: 116.7 }),
  ];
  const model = modelOf(docs);
  expect(modelOf(docs)).toBe(model);
  expect(model.exercises).toHaveLength(323);
  expect(model.settings.e1rmFormula).toBe("brzycki");
  expect(model.templates.map((t) => t.id)).toEqual(["a", "b"]);
  expect(model.plans.map((p) => p.id)).toEqual(["p"]);
  expect(model.activePlan?.id).toBe("p");
  expect(model.workouts.map((w) => w.id)).toEqual(["w"]);
  expect(model.workoutFields.has("bad")).toBe(true);
  expect(model.index.sessions.get("ex_bankdruecken")?.[0]).toMatchObject({
    kind: "strength",
    best: 112.5,
  });
  expect(model.records.get("ex_bankdruecken")).toEqual({ best1RM: 116.7 });
  expect(model.bodyWeights).toEqual([
    { day: dayNumber("2026-12-01"), kg: 80 },
    { day: dayNumber("2026-12-03"), kg: 79.5 },
  ]);
  expect(recentBodyWeight(model, dayNumber("2026-12-16"))).toBe(79.5);
  expect(recentBodyWeight(model, dayNumber("2026-12-17"))).toBeNull();
  expect(lastBodyWeight(model)).toBe(79.5);
  expect(lastBodyWeight(model, "2026-12-03")).toBe(80);
  expect(lastBodyWeight(model, "2026-12-01")).toBeNull();
});

test("data the PWA left in this browser becomes docs, keeping its times", () => {
  const raw = JSON.stringify({
    owner: "local",
    savedAt: 900,
    colls: {
      workouts: { w1: { id: "w1", date: "2026-12-01", updatedAt: 700 } },
      meta: { settings: { id: "settings", unit: "lb" } },
      exercises: { ex_a: { name: "A", createdAt: 300 } },
      unknown: { x: { a: 1 } },
      photos: "broken",
    },
  });
  expect(fromLegacy(raw, 1000)).toEqual([
    { id: "exercises/ex_a", updatedAt: 300, data: { name: "A", createdAt: 300 } },
    { id: "workouts/w1", updatedAt: 700, data: { date: "2026-12-01", updatedAt: 700 } },
    { id: "meta/settings", updatedAt: 900, data: { unit: "lb" } },
  ]);
  expect(fromLegacy("{oops", 1)).toEqual([]);
  expect(fromLegacy(null, 1)).toEqual([]);
  expect(fromLegacy(JSON.stringify({ colls: [] }), 1)).toEqual([]);
});

test("progress scopes use the primary muscle and keep assisting sets separate", () => {
  const exerciseId = "ex_bankdruecken";
  const model = modelOf([
    ...seedDocs(5),
    doc("workouts", "w", {
      date: "2026-12-01",
      bodyWeightKg: 80,
      entries: [{ exerciseId, sets: [{ reps: 5, weightKg: 100, done: true }] }],
    }),
  ]);
  const today = dayNumber("2026-12-07");
  const range = rangeOf("4w", { from: "", to: "" }, [], model.index.rows, today);
  const selection = strengthSelection(model, "missing", "Brust");
  expect(selection.list).toEqual([exerciseId]);
  expect(selection.exId).toBe(exerciseId);
  expect(exerciseStrength(model, exerciseId, range)).toMatchObject({
    maxWeight: 100,
    relative: [{ x: dayNumber("2026-12-01"), y: 1.458 }],
    bestPrev: null,
  });
  const group = groupStrength(model.index, selection.list, range, "monday", today);
  expect(group.now).toBeNull();
  expect(group.firstDay).toBe(today - 6);
  const direct = volumeProgress(model, "muscle", "", "Brust", range, today, translator("en"));
  expect(direct.tonW.reduce((a, b) => a + b, 0)).toBe(500);
  expect(direct.share(0)).toContain(100);
  const helper = model.exerciseById.get(exerciseId)?.muscleGroups[1];
  expect(helper).toBeDefined();
  const assisting = volumeProgress(
    model,
    "muscle",
    "",
    helper ?? "",
    range,
    today,
    translator("en"),
  );
  expect(assisting.inRange).toHaveLength(0);
  expect(assisting.helpW).toContain(1);
});

test("a form fix resets intensity until a new weighted set establishes the baseline", () => {
  const exerciseId = "ex_bankdruecken";
  const model = modelOf([
    ...seedDocs(1),
    doc("workouts", "before", {
      date: "2026-12-01",
      entries: [{ exerciseId, sets: [{ reps: 5, weightKg: 100, done: true }] }],
    }),
    doc("workouts", "fix", {
      date: "2026-12-02",
      entries: [
        {
          exerciseId,
          formFix: { note: "" },
          sets: [{ reps: 5, weightKg: 20, done: true, fix: true }],
        },
      ],
    }),
  ]);
  const range = rangeOf("all", { from: "", to: "" }, [], model.index.rows, dayNumber("2026-12-02"));
  const summary = exerciseStrength(model, exerciseId, range);
  expect(summary.intensity.map((p) => p.x)).toEqual([dayNumber("2026-12-01")]);
  expect(summary.lastIntensity).toBeNull();
  expect(summary.maxWeight).toBe(0);
});

test("chart trends need three observations and smoothing uses elapsed days", () => {
  const points = [
    { x: 1, y: 2 },
    { x: 2, y: 4 },
    { x: 22, y: 44 },
  ];
  expect(trendLine(points.slice(0, 2))).toEqual([]);
  expect(trendLine(points)).toEqual([points[0], points[2]]);
  expect(timeAvg(points)).toEqual([
    { x: 1, y: 2 },
    { x: 2, y: 3 },
    { x: 22, y: 24 },
  ]);
});
