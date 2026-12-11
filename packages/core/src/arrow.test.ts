import { expect, test } from "vite-plus/test";
import {
  analyzeArrow,
  arrowCommitOf,
  arrowExample,
  guessCategory,
  guessMuscles,
  jsonErrorAt,
  previousArrow,
  type ArrowAnalysis,
} from "./arrow.ts";
import { keyOf, type Fields } from "./docs.ts";
import { exerciseOf, seedExercises } from "./exercises.ts";
import { entriesOf } from "./docs.ts";

const doc = (key: string, data: Fields) => ({ id: key, updatedAt: 1, data });
const counter = (prefix = "id") => {
  let n = 0;
  return () => `${prefix}${++n}`;
};
const exercises = seedExercises();
const ok = (a: ReturnType<typeof analyzeArrow>): ArrowAnalysis => {
  if (a.error) throw new Error(a.error.kind);
  return a;
};

test("a new exercise's category and muscles are guessed from its name", () => {
  expect(guessCategory("Reverse Pec Deck Machine")).toBe("Pull");
  expect(guessMuscles("Reverse Pec Deck Machine")).toEqual(["Hintere Schulter"]);
  expect(guessMuscles("Leg Curl")).toEqual(["Beinbeuger"]);
  expect(guessMuscles("Cable Curl")).toEqual(["Bizeps"]);
  expect(guessCategory("Zumba")).toBeNull();
});

test("a JSON error is found where the text stops being JSON", () => {
  expect(jsonErrorAt('{"a": [1, 2,]}')).toBe(12);
  expect(jsonErrorAt('{"a": "b"}')).toBeNull();
  const a = analyzeArrow('```json\n{\n  "a": 1,\n  oops\n}\n```', [], exercises, null);
  expect(a.error).toMatchObject({ kind: "json", line: 3, column: 3, source: "oops" });
});

test("the export's head, workouts, sets and body entries are checked", () => {
  expect(analyzeArrow("  ", [], exercises, null).error).toEqual({ kind: "empty" });
  expect(analyzeArrow("[]", [], exercises, null).error).toEqual({ kind: "object" });
  expect(analyzeArrow('{"version": 2}', [], exercises, null).error).toEqual({
    kind: "head",
    problems: ["source", "version", "workouts"],
  });
  const a = ok(
    analyzeArrow(
      JSON.stringify({
        source: "arrow",
        version: 1,
        workouts: [
          {
            date: "2026-07-14",
            entries: [{ exerciseName: "Squat", sets: [{ reps: 5, weightLb: 200 }] }],
          },
          {
            date: "14.07.2026",
            entries: [{ exerciseName: "X", sets: [{ reps: -1, weightKg: 5 }] }],
          },
          5,
        ],
        progressEntries: [{ date: "2026-07-01", bodyWeightLb: 180 }, { date: "x" }],
      }),
      [],
      exercises,
      null,
    ),
  );
  expect(a.lb).toBe(true);
  expect(a.items).toHaveLength(1);
  expect(a.items[0]).toMatchObject({ durationSec: 60, estimated: true });
  expect(a.items[0]?.entries[0]?.sets[0]).toEqual({
    reps: 5,
    weightKg: 90.72,
    rpe: null,
    done: true,
  });
  expect(a.broken).toEqual([
    {
      index: 1,
      date: "14.07.2026",
      reasons: [{ kind: "date" }, { kind: "setNumber", exercise: "X", set: 1 }],
    },
    { index: 2, date: "", reasons: [{ kind: "object" }] },
  ]);
  expect(a.progress).toMatchObject([{ date: "2026-07-01", bodyWeightKg: 81.65 }]);
  expect(a.progressSkipped).toEqual([2]);
});

test("names match library exercises, unknown ones become new, and repeats are duplicates", () => {
  const text = JSON.stringify(arrowExample).replace("Reverse Pec Deck Machine", "Reverse Band Fly");
  const fresh = ok(analyzeArrow(text, [], exercises, null));
  expect(fresh.mapping.get("bankdrücken")?.id).toBe("ex_bankdruecken");
  expect(fresh.newExercises.map((e) => [e.name, e.category, e.guessed])).toEqual([
    ["Reverse Band Fly", "Pull", true],
  ]);
  expect(fresh.items.map((w) => w.duplicate)).toEqual([false, false]);

  const commit = arrowCommitOf(fresh, [], null, "Arrow-Workout", 100, counter());
  expect(commit).toMatchObject({ workouts: 2, replaced: 0, fallback: 1 });
  const docs = commit.puts.map((p) => doc(p.key, p.fields));
  const pull = docs.find((d) => d.data.name === "Pull A");
  expect(pull?.data.entries).toMatchObject([
    { exerciseId: expect.any(String) },
    { exerciseId: "id2", exerciseName: "Reverse Band Fly" },
  ]);

  const library = [
    ...exercises,
    ...entriesOf(docs, "exercises").map((e) => exerciseOf(e.id, e.fields)),
  ];
  const again = ok(analyzeArrow(text, docs, library, null));
  expect(again.dupes).toEqual(["2026-07-14", "2026-07-17"]);
  expect(again.progressDupes).toBe(1);

  const prev = previousArrow(docs);
  expect(prev).toMatchObject({ id: "id1", workouts: ["id3", "id4"], exercises: ["id2"] });
  const replacing = ok(analyzeArrow(text, docs, library, prev?.id ?? null));
  expect(replacing.dupes).toEqual([]);
  const swap = arrowCommitOf(replacing, docs, prev, "Arrow-Workout", 200, counter("new"));
  expect(swap.removes).toEqual([keyOf("workouts", "id3"), keyOf("workouts", "id4")]);
  expect(swap.puts.find((p) => p.key === keyOf("imports", "id1"))?.fields).toMatchObject({
    undoneAt: 200,
    replacedBy: "new1",
  });
});
