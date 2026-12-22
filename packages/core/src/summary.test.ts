import { expect, test } from "vite-plus/test";
import { keyOf, type Fields } from "./docs.ts";
import { draftFromWorkout } from "./draft.ts";
import { formatter } from "./format.ts";
import { translator } from "./i18n.ts";
import { seedDocs } from "./legacy.ts";
import { modelOf } from "./model.ts";
import type { RecordResult } from "./records.ts";
import {
  cardioSum,
  cardioText,
  draftTemplate,
  goalsWithReached,
  prLabel,
  workoutSummary,
  workoutText,
} from "./summary.ts";
import { workoutOf } from "./workouts.ts";

const t = translator("en");
const f = formatter("en", "kg");
const doc = (collection: Parameters<typeof keyOf>[0], id: string, data: Fields) => ({
  id: keyOf(collection, id),
  updatedAt: 1,
  data,
});
const bench = (weightKg: number, rpe: number | null) => ({
  exerciseId: "ex_bankdruecken",
  exerciseName: "Bankdrücken",
  sets: [
    { reps: 10, weightKg: 40, done: true, warmup: true },
    { reps: 5, weightKg, done: true, rpe },
    { reps: 5, weightKg, done: false },
  ],
});
const fields = { date: "2026-12-08", name: "Push", durationSec: 3600, entries: [bench(105, 8)] };
const docs = [
  ...seedDocs(1),
  doc("workouts", "old", { date: "2026-12-01", name: "Push", entries: [bench(100, null)] }),
  doc("workouts", "new", fields),
];
const model = modelOf(docs);
const workout = workoutOf("new", fields);
const better: RecordResult = {
  exerciseId: "ex_bankdruecken",
  name: "Bankdrücken",
  kind: "better",
  weight: true,
  e1rm: false,
  volume: false,
  reps: false,
  bests: {
    heavy: { weight: 105, reps: 5 },
    bestSet: null,
    best1: 0,
    bestWeight: 105,
    bestReps: 5,
    volume: 525,
  },
};

test("the summary counts done work sets and compares with the same workout before", () => {
  if (!workout) throw new Error("no workout");
  const s = workoutSummary(model, workout, [better]);
  expect(s).toMatchObject({ sets: 1, volume: 525, rpe: 8, real: [better], firsts: [] });
  expect(s.before?.id).toBe("old");
  expect(s.cardio.count).toBe(0);
  expect(prLabel(f, model, better, t)).toBe("Bench Press 105 kg × 5");
  expect(workoutText(model, workout, f, t, "Trainio")).toBe(
    [
      "Push – 12/08/26",
      t("share.duration", { value: "1 h 00 min" }),
      t("share.volume", { value: "525 kg" }),
      "• Bench Press: 105×5",
      "",
      t("share.tracked", { app: "Trainio" }),
    ].join("\n"),
  );
  expect(
    cardioText(f, { seconds: 1800, km: 5, level: null }, { mode: "dist", level: null }, t),
  ).toBe("30 min · 5 km · 10 km/h");
});

test("reached goals get a date; a workout saved again replaces the one of the same name", () => {
  const goals = [{ id: "a", reachedAt: null }, { id: "b", reachedAt: null }, "junk"];
  expect(goalsWithReached(goals, new Set(["b"]), 7)).toEqual([
    { id: "a", reachedAt: null },
    { id: "b", reachedAt: 7 },
    "junk",
  ]);
  const ctx = {
    settings: model.settings,
    exercise: (id: string) => model.exerciseById.get(id),
    sessions: () => [],
    now: 1,
    newId: () => "x",
  };
  const draft = draftFromWorkout("new", fields, "repeat", ctx);
  const first = draftTemplate(model, draft, "Push", 5);
  expect(first).toMatchObject({
    id: null,
    fields: { name: "Push", exercises: [{ exerciseId: "ex_bankdruecken", sets: 2, restSec: 120 }] },
  });
  const again = modelOf([...docs, doc("templates", "t1", { name: " push ", createdAt: 2 })]);
  expect(draftTemplate(again, draft, "Push", 5)).toMatchObject({
    id: "t1",
    fields: { createdAt: 2, updatedAt: 5 },
  });
});

test("a cardio card sums its sections, a single one only when it yields a speed", () => {
  const sum = (sets: { durationSec: number; distKm?: number }[], mode: "dist" | "time") => {
    const entries = [{ exerciseId: "run", sets: sets.map((s) => ({ ...s, done: false })) }];
    const ctx = {
      settings: model.settings,
      exercise: () => undefined,
      sessions: () => [],
      now: 1,
      newId: () => "x",
    };
    const [en] = draftFromWorkout("w", { entries }, "edit", ctx).entries;
    return en && cardioSum(f, en, { mode, level: null }, t);
  };
  expect(sum([{ durationSec: 1800 }], "time")).toBe("");
  expect(sum([{ durationSec: 1800, distKm: 5 }], "dist")).toBe("30 min · 5 km · 10 km/h");
  expect(sum([{ durationSec: 1800 }, { durationSec: 600 }], "time")).toBe(
    t("cd.sum", { text: "40 min" }),
  );
});
