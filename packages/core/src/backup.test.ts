import { expect, test } from "vite-plus/test";
import { backupCounts, backupOf, parseBackup, restoreOf, wipeOf, workoutsCsv } from "./backup.ts";
import type { Fields } from "./docs.ts";
import type { Doc } from "./store.ts";

const doc = (id: string, data: Fields): Doc<Fields> => ({ id, updatedAt: 1, data });
const docs = [
  doc("exercises/bench", { name: "Bankdrücken" }),
  doc("workouts/w2", {
    date: "2026-03-02",
    name: "Push",
    notes: 'heavy; "good"',
    entries: [
      {
        exerciseId: "bench",
        sets: [
          { reps: 5, weightKg: 82.5, rpe: 8.5 },
          { reps: 3, weightKg: 40, warmup: true, done: false },
        ],
      },
    ],
  }),
  doc("workouts/w1", {
    date: "2026-03-01",
    planDayName: "Tag A",
    entries: [{ exerciseId: "gone", exerciseName: "Rudern", sets: [{ reps: 10 }] }],
  }),
  doc("workouts/bad", { date: "später", entries: [{ exerciseId: "bench", sets: [{}] }] }),
  doc("meta/settings", { unit: "kg" }),
];

test("a backup round-trips every collection in legacy's format", () => {
  const text = backupOf(docs, Date.UTC(2026, 2, 3));
  const raw = JSON.parse(text);
  expect(raw).toMatchObject({ app: "Trainio", version: 1, exportedAt: "2026-03-03T00:00:00.000Z" });
  expect(raw.data.exercises).toEqual([{ id: "bench", name: "Bankdrücken" }]);
  const back = parseBackup(text);
  if (typeof back === "string") throw new Error(back);
  expect(back.docs.map((d) => d.key).toSorted()).toEqual(docs.map((d) => d.id).toSorted());
  expect(backupCounts(back)).toEqual([
    ["exercises", 1],
    ["workouts", 3],
    ["meta", 1],
  ]);
});

test("only Trainio and GymLog backups are read, broken entries are skipped", () => {
  expect(parseBackup("{nope")).toBe("json");
  expect(parseBackup('{"app":"Other","data":{}}')).toBe("foreign");
  expect(parseBackup('{"app":"Trainio"}')).toBe("foreign");
  expect(
    parseBackup('{"app":"GymLog","data":{"prs":[{"id":7,"e1rm":100},{"e1rm":1},"x"]}}'),
  ).toEqual({ exportedAt: null, docs: [{ key: "prs/7", fields: { e1rm: 100 } }] });
  expect(parseBackup('{"app":"Trainio","data":{"workouts":[]}}')).toBe("foreign");
  expect(
    parseBackup('{"app":"Trainio","data":{"workouts":[{"id":"a/b"},{"id":".."},{"id":"ok"}]}}'),
  ).toEqual({ exportedAt: null, docs: [{ key: "workouts/ok", fields: {} }] });
});

test("merging keeps other data, replacing removes it", () => {
  const backup = {
    exportedAt: null,
    docs: [{ key: "workouts/w1", fields: { date: "2026-01-01" } }],
  };
  expect(restoreOf(docs, backup, false).removes).toEqual([]);
  expect(restoreOf(docs, backup, true).removes).toEqual([
    "exercises/bench",
    "workouts/w2",
    "workouts/bad",
    "meta/settings",
  ]);
  expect(wipeOf(docs)).toEqual({
    removes: docs.map((d) => d.id),
    settings: { activePlanId: "", seedVersion: 8 },
  });
});

test("the CSV has one row per set, oldest first, quoted and with decimal commas", () => {
  const { sets, text } = workoutsCsv(docs, { workout: "Workout", exercise: "Übung" });
  const lines = text.split("\r\n");
  expect(sets).toBe(3);
  expect(lines[0]?.startsWith("﻿date;workoutName;exerciseName;setNumber")).toBe(true);
  expect(lines[1]).toBe("2026-03-01;Tag A;Rudern;1;10;;;true;;false;;;;;");
  expect(lines[2]).toBe(
    '2026-03-02;Push;Bankdrücken;1;5;82,5;8,5;true;"heavy; ""good""";false;;;;;',
  );
  expect(lines[3]).toBe('2026-03-02;Push;Bankdrücken;2;3;40;;false;"heavy; ""good""";true;;;;;');
});
