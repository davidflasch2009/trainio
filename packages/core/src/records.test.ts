import { expect, test } from "vite-plus/test";
import { buildIndex, type ExerciseMeta, type StrengthSession } from "./analytics.ts";
import type { JsonObject } from "./json.ts";
import { parseRange, recordOf, recordsAfter, suggestion, weightStepKg } from "./records.ts";
import { entry, set, workout } from "./testing.ts";

const meta = new Map<string, ExerciseMeta>([
  ["bench", { category: "Push", muscleGroups: ["Brust"], cardio: false }],
  ["run", { category: "Cardio", muscleGroups: [], cardio: true }],
]);
const kindOf = (id: string) => (id === "run" ? "cardio" : "kg");

test("recordOf keeps the bests before the last form fix apart", () => {
  const index = buildIndex(
    [
      workout("a", "2026-01-01", [entry("bench", [set(5, 100), set(8, 100)])]),
      workout("b", "2026-01-08", [entry("bench", [set(5, 60)], { formFix: { note: "" } })]),
      workout("c", "2026-01-15", [entry("bench", [set(6, 70), set(3, 70)])]),
    ],
    meta,
    "epley",
  );
  expect(recordOf(index, "bench", "Bench")).toEqual({
    exerciseId: "bench",
    exerciseName: "Bench",
    bestWeightKg: 70,
    best1RM: 84,
    bestVolume: 630,
    bestReps: 6,
    fixDate: "2026-01-08",
    beforeFix: { bestWeightKg: 100, best1RM: 126.7, bestVolume: 1300, bestReps: 8 },
  });
  expect(recordOf(index, "missing", "")).toBeNull();
});

test("recordsAfter writes only improvements", () => {
  const old: Record<string, JsonObject> = {
    bench: {
      exerciseId: "bench",
      bestWeightKg: 100,
      bestReps: 5,
      best1RM: 116.7,
      bestVolume: 1500,
      note: "kept",
    },
  };
  const after = (sets: JsonObject[], extra: JsonObject = {}) =>
    recordsAfter(
      workout("w", "2026-02-01", [entry("bench", sets, extra)]),
      (id) => old[id] ?? null,
      kindOf,
      "epley",
    );

  expect(after([set(5, 90), set(5, 90)]).puts).toEqual([]);

  const reps = after([set(7, 100)]);
  expect(reps.results[0]).toMatchObject({
    kind: "better",
    weight: false,
    reps: true,
    e1rm: true,
    volume: false,
  });
  expect(reps.puts[0]?.fields).toMatchObject({
    bestWeightKg: 100,
    bestReps: 7,
    best1RM: 123.3,
    bestVolume: 1500,
    note: "kept",
  });

  const heavier = after([set(2, 105)]);
  expect(heavier.puts[0]?.fields).toMatchObject({ bestWeightKg: 105, bestReps: 2, best1RM: 116.7 });

  const fix = after([set(5, 60)], { formFix: { note: "" } });
  expect(fix.results[0]).toMatchObject({ kind: "first", fix: true });
  expect(fix.puts[0]?.fields).toEqual({
    exerciseId: "bench",
    exerciseName: "bench",
    bestWeightKg: 60,
    best1RM: 70,
    bestVolume: 300,
    bestReps: 5,
    fixDate: "2026-02-01",
    beforeFix: { best1RM: 116.7, bestWeightKg: 100, bestVolume: 1500, bestReps: 5 },
  });

  const fresh = recordsAfter(
    workout("w", "2026-02-01", [entry("bench", [set(5, 50, { warmup: true })])]),
    () => null,
    kindOf,
    "epley",
  );
  expect(fresh.puts).toEqual([]);
});

const run = (sec: number, km: number) =>
  workout("w", "2026-02-01", [entry("run", [set(0, 0, { durationSec: sec, distKm: km })])]);

test("cardio records: first time, then longer, farther or faster", () => {
  const first = recordsAfter(run(1800, 5), () => null, kindOf, "epley");
  expect(first.puts[0]?.fields).toEqual({
    exerciseId: "run",
    exerciseName: "run",
    cardio: true,
    bestDurSec: 1800,
    bestKm: 5,
    bestKmh: 10,
  });
  const previous = first.puts[0]?.fields ?? null;
  expect(recordsAfter(run(1800, 5), () => previous, kindOf, "epley").puts).toEqual([]);
  const faster = recordsAfter(run(1500, 5), () => previous, kindOf, "epley");
  expect(faster.results[0]).toMatchObject({
    kind: "cardio",
    first: false,
    duration: false,
    km: false,
    kmh: true,
  });
  expect(faster.puts[0]?.fields).toMatchObject({ bestDurSec: 1800, bestKm: 5, bestKmh: 12 });
});

const session = (list: [reps: number, weight: number][]): StrengthSession => ({
  kind: "strength",
  workoutId: "w",
  date: "2026-01-01",
  day: 0,
  best: 0,
  bestSet: null,
  maxWeight: 0,
  repsAtMax: 0,
  volume: 0,
  sets: list.length,
  reps: 0,
  seconds: 0,
  list: list.map(([reps, weight]) => ({ reps, weight, rpe: null, seconds: 0, fix: false })),
  volumeNoFix: 0,
  setsNoFix: list.length,
  fix: null,
});

test("an exercise twice in a workout counts together, saved or worked out again", () => {
  const twice = workout("w1", "2026-01-01", [
    entry("bench", [set(5, 100)]),
    entry("bench", [set(10, 80)]),
    entry("run", [set(0, 0, { durationSec: 600, distKm: 5 })]),
    entry("run", [set(0, 0, { durationSec: 900 })]),
  ]);
  const { puts } = recordsAfter(twice, () => null, kindOf, "epley");
  expect(puts.map((p) => p.fields)).toMatchObject([
    { bestVolume: 1300 },
    { bestDurSec: 1500, bestKm: 5, bestKmh: 30 },
  ]);
  const index = buildIndex([twice], meta, "epley");
  for (const { id, fields } of puts) expect(recordOf(index, id, id)).toEqual(fields);
});

test("double progression goes up once every top set reaches the top of the range", () => {
  const target = { sets: 3, reps: "8-12" };
  expect(
    suggestion(
      [
        session([
          [12, 60],
          [12, 60],
          [12, 60],
        ]),
      ],
      target,
      2.5,
    ),
  ).toEqual({ type: "up", weightKg: 62.5, reps: 8 });
  expect(
    suggestion(
      [
        session([
          [12, 60],
          [11, 60],
          [12, 60],
        ]),
      ],
      target,
      2.5,
    ),
  ).toEqual({ type: "keep", weightKg: 60, repsTo: 12 });
  expect(
    suggestion(
      [
        session([
          [12, 60],
          [12, 50],
        ]),
      ],
      target,
      2.5,
    ),
  ).toEqual({ type: "up", weightKg: 62.5, reps: 8 });
  expect(suggestion([], target, 2.5)).toBeNull();
  expect(suggestion([session([[12, 60]])], { sets: 3, reps: "" }, 2.5)).toBeNull();
});

test("rep ranges and weight steps", () => {
  expect(parseRange("8-12")).toEqual([8, 12]);
  expect(parseRange("12 – 8")).toEqual([8, 12]);
  expect(parseRange("5")).toEqual([5, 5]);
  expect(parseRange("AMRAP")).toBeNull();
  expect(weightStepKg({ id: "ex_kniebeuge", category: "Legs", equipment: "Langhantel" }, 2.5)).toBe(
    5,
  );
  expect(
    weightStepKg({ id: "ex_kreuzheben", category: "Pull", equipment: "Langhantel" }, 2.5),
  ).toBe(5);
  expect(weightStepKg({ id: "ex_lunges", category: "Legs", equipment: "Kurzhantel" }, 2.5)).toBe(
    2.5,
  );
});
