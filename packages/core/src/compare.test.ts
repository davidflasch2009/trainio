import { expect, test } from "vite-plus/test";
import { entryChanges, previousRun } from "./compare.ts";
import { keyOf, type Fields } from "./docs.ts";
import { formatter } from "./format.ts";
import type { JsonObject } from "./json.ts";
import { seedDocs } from "./legacy.ts";
import { modelOf, settingsKey } from "./model.ts";
import { entry, set } from "./testing.ts";

const bench = "ex_bankdruecken";
const f = formatter("de", "kg");

const doc = (key: string, data: Fields) => ({ id: key, updatedAt: 2, data });

const setup = (runs: JsonObject[][], settings: Fields = {}) => {
  const model = modelOf([
    ...seedDocs(1).filter((d) => d.id !== settingsKey),
    doc(settingsKey, settings),
    ...runs.map((entries, i) =>
      doc(keyOf("workouts", `w${i}`), { date: `2026-12-0${i + 1}`, name: "Push", entries }),
    ),
  ]);
  const changes = (run: number, index = 0) => {
    const workout = model.workouts.find((w) => w.id === `w${run}`);
    if (!workout) throw new Error("no workout");
    return entryChanges(model, workout, index, f);
  };
  return { model, changes };
};

test("each work set compares with the same one last time, warm-ups and equal values stay empty", () => {
  const { changes } = setup([
    [entry(bench, [set(5, 40, { warmup: true }), set(6, 85), set(6, 85)])],
    [
      entry(bench, [
        set(8, 40, { warmup: true }),
        set(6, 60, { warmup: true }),
        set(7, 85),
        set(6, 85),
        set(5, 85),
      ]),
    ],
  ]);
  expect(changes(0)).toBeNull();
  expect(changes(1)).toMatchObject({
    sets: [{}, {}, { reps: { text: "+1" }, e1rm: { text: "+2,8" } }, {}, {}],
    volume: { text: "+50 %" },
  });
  expect(changes(1)?.sets.map((s) => Object.keys(s).length)).toEqual([0, 0, 2, 0, 0]);
});

const against = (before: [number, number], now: [number, number]) => {
  const runs = [before, now].map((values) => [entry(bench, [set(...values)])]);
  const change = setup(runs).changes(1);
  return [
    Object.entries(change?.sets[0] ?? {}).map(([field, c]) => `${field} ${c.text}`),
    change?.volume,
  ];
};

test("trading weight for reps shows only when the strength moved", () => {
  // The same strength, both ways, and lighter for more reps without losing any.
  expect(against([7, 97.5], [6, 100])).toEqual([[], null]);
  expect(against([6, 100], [7, 97.5])).toEqual([[], null]);
  expect(against([8, 80], [15, 70])).toEqual([[], null]);
  expect(against([8, 80], [9, 70])).toEqual([["weight -10", "e1rm -10,3"], null]);
  expect(against([8, 80], [6, 90])).toEqual([["weight +10", "e1rm +6,7"], null]);
  expect(against([6, 100], [5, 100])).toEqual([
    ["reps -1", "e1rm -3,3"],
    { diff: -17, text: "-17 %" },
  ]);
});

test("a form fix, the setting and a missing turn give no comparison", () => {
  const runs = [
    [entry(bench, [set(5, 100)])],
    [entry(bench, [set(8, 60, { fix: true }), set(8, 60)]), entry(bench, [set(5, 50)])],
    [entry(bench, [set(8, 65)], { formFix: { note: "" } }), entry(bench, [set(6, 50)])],
  ];
  const { changes } = setup(runs);
  expect(changes(1)).toEqual({ sets: [{}, {}], volume: null });
  expect(changes(1, 1)).toBeNull();
  expect(changes(2)).toBeNull();
  expect(changes(2, 1)?.sets[0]?.reps?.text).toBe("+1");
  expect(setup(runs, { woPrev: false }).changes(2, 1)).toBeNull();
});

test("both sides show when they differ, one side never compares with two", () => {
  const { changes } = setup([
    [entry(bench, [set(8, 20, { repsR: 8 }), set(8, 20, { repsR: 8 })])],
    [entry(bench, [set(9, 20, { repsR: 9 }), set(9, 20, { repsR: 8 })])],
  ]);
  expect(changes(1)?.sets.map((s) => s.reps?.text)).toEqual(["+1", "+1/0"]);
  const switched = setup([
    [entry(bench, [set(8, 60)])],
    [entry(bench, [set(8, 20, { repsR: 8 })])],
  ]);
  expect(switched.changes(1)).toEqual({ sets: [{}], volume: null });
});

const run = (durationSec: number, distKm: number) => [
  entry("ex_laufen", [set(0, 0, { durationSec, distKm })]),
];

test("a run compares distance and speed, not its time", () => {
  const { changes } = setup([run(1800, 5), run(1500, 5), run(1500, 4), run(2400, 5)]);
  const texts = (at: number) =>
    Object.entries(changes(at)?.sets[0] ?? {}).map(([field, c]) => `${field} ${c.text}`);
  expect(texts(1)).toEqual(["kmh +2"]);
  expect(texts(2)).toEqual(["km -1", "kmh -2,4"]);
  // Further but slower says nothing.
  expect(texts(3)).toEqual([]);
});

test("the previous run of a workout lies before it", () => {
  const { model } = setup([[], [], []]);
  const before = (id: string) =>
    previousRun(model, { id, name: "Push", planId: null, planDayName: null });
  expect(before("w0")).toBeUndefined();
  expect(before("w1")?.id).toBe("w0");
  expect(before("new")?.id).toBe("w2");
});
