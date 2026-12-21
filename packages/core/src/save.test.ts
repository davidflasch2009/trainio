import { expect, test } from "vite-plus/test";
import { keyOf, type Fields } from "./docs.ts";
import {
  completeSet,
  draftFromWorkout,
  isDraft,
  setValue,
  startDraft,
  type DraftContext,
} from "./draft.ts";
import { seedDocs } from "./legacy.ts";
import { modelOf, type Model } from "./model.ts";
import { recordWrites } from "./records.ts";
import { saveWorkout, workoutRemoval } from "./save.ts";

const doc = (collection: Parameters<typeof keyOf>[0], id: string, data: Fields) => ({
  id: keyOf(collection, id),
  updatedAt: 1,
  data,
});
const bench = {
  exerciseId: "ex_bankdruecken",
  exerciseName: "Bankdrücken",
  sets: [{ reps: 5, weightKg: 100, done: true }],
};
const model = modelOf([
  ...seedDocs(1),
  doc("workouts", "old", { date: "2026-12-01", entries: [bench] }),
  doc("prs", "ex_bankdruecken", {
    exerciseId: "ex_bankdruecken",
    bestWeightKg: 100,
    bestReps: 5,
    best1RM: 116.7,
    bestVolume: 500,
  }),
  doc("prs", "ex_gone", { exerciseId: "ex_gone", best1RM: 1 }),
]);
const ctx = (m: Model): DraftContext => ({
  settings: m.settings,
  exercise: (id) => m.exerciseById.get(id),
  sessions: (id) => m.index.sessions.get(id) ?? [],
  now: 5000,
  newId: () => "new-workout-id",
});

test("a new workout saves its doc and only the records it beat", () => {
  const draft = draftFromWorkout(
    "old",
    { date: "2026-12-01", entries: [bench] },
    "repeat",
    ctx(model),
  );
  const heavier = setValue(setValue(draft, 0, 0, "weightKg", 105), 0, 0, "reps", 5);
  const done = completeSet(heavier, ctx(model), 0, 0).draft;
  const saved = saveWorkout(model, done, ctx(model));
  expect(saved.id).toBe("new-workout-id");
  expect(saved.fields.entries).toHaveLength(1);
  expect(saved.writes.puts.map((p) => [p.key, p.fields.bestWeightKg])).toEqual([
    ["workouts/new-workout-id", undefined],
    ["prs/ex_bankdruecken", 105],
  ]);
  expect(saved.results[0]).toMatchObject({ kind: "better", weight: true });
  expect(saved.writes.removes).toEqual([]);
});

test("an edit recomputes every record and drops the ones without sessions", () => {
  const draft = draftFromWorkout(
    "old",
    { date: "2026-12-01", entries: [bench] },
    "edit",
    ctx(model),
  );
  const saved = saveWorkout(model, setValue(draft, 0, 0, "weightKg", 90), ctx(model));
  expect(saved.id).toBe("old");
  expect(saved.writes.puts.slice(1)).toEqual([
    {
      key: "prs/ex_bankdruecken",
      fields: expect.objectContaining({
        bestWeightKg: 90,
        exerciseName: "Bankdrücken",
        updatedAt: 5000,
      }),
    },
  ]);
  expect(saved.writes.puts[0]?.key).toBe("workouts/old");
  expect(saved.writes.removes).toEqual(["prs/ex_gone"]);
  expect(saved.results).toEqual([]);
});

test("a stored draft is recognised, junk is not", () => {
  expect(isDraft(startDraft({ name: "Free" }, ctx(model), null))).toBe(true);
  expect(isDraft({ id: "x", entries: [] })).toBe(false);
  expect(isDraft(null)).toBe(false);
  expect(
    isDraft(
      JSON.parse('{"id":"x","name":"","date":"2026-12-01","startedAt":1,"entries":[{"sets":[]}]}'),
    ),
  ).toBe(false);
});

test("removing the only workout of an exercise drops it and its records", () => {
  expect(workoutRemoval(model, "old", 9000)).toEqual({
    puts: [],
    removes: ["workouts/old", "prs/ex_bankdruecken", "prs/ex_gone"],
  });
});

test("recomputing the records follows the workouts there are, by the formula given", () => {
  const epley = recordWrites(model, 7);
  expect(epley.puts.map((p) => [p.key, p.fields.best1RM])).toEqual([
    ["prs/ex_bankdruecken", 116.7],
  ]);
  expect(epley.removes).toEqual(["prs/ex_gone"]);
  expect(recordWrites(model, 7, model.workouts, "brzycki").puts[0]?.fields.best1RM).toBe(112.5);
});
