import { expect, test } from "vite-plus/test";
import { workoutOf, repsText, secText, workNumbers } from "./workouts.ts";

test("stored workouts are read leniently, as legacy/ reads them", () => {
  const w = workoutOf("w", {
    date: "2026-01-05",
    planDayName: "Push",
    bodyWeightKg: 0,
    importId: "imp1",
    entries: [
      { exerciseName: "no id", sets: [] },
      {
        exerciseId: "bench",
        formFix: { note: 3 },
        effort: "hard",
        hr: "150",
        hiit: { rounds: 4, work: "240" },
        sets: [
          { reps: "8", weightKg: "x", rpe: 0, kind: "drop" },
          { reps: 5, weightKg: 100, done: false, repsR: null, level: "4", warmup: true },
        ],
      },
    ],
  });
  expect(w).toEqual({
    id: "w",
    date: "2026-01-05",
    name: "Push",
    planDayName: "Push",
    planId: null,
    startedAt: 0,
    durationSec: 0,
    bodyWeightKg: null,
    imported: true,
    estimatedDuration: false,
    entries: [
      {
        exerciseId: "bench",
        exerciseName: "",
        formFix: { note: "" },
        uni: false,
        effort: "hard",
        hr: 150,
        hiit: { rounds: 4, work: 240 },
        sets: [
          { reps: 8, weightKg: 0, rpe: null, done: true, warmup: false, fix: false, kind: "drop" },
          { reps: 5, weightKg: 100, rpe: null, done: false, warmup: true, fix: false, level: 4 },
        ],
      },
    ],
  });
  expect(workoutOf("x", { date: "5.1.2026" })).toBeNull();
});

test("saved sets retain both sides and warm-ups do not count as working sets", () => {
  const sets =
    workoutOf("w", {
      date: "2026-01-05",
      entries: [
        {
          exerciseId: "x",
          sets: [
            { warmup: true },
            { reps: 8, repsR: 7, durationSec: 61, durationSecR: 45 },
            { warmup: true },
            {},
          ],
        },
      ],
    })?.entries[0]?.sets ?? [];
  expect(workNumbers(sets)).toEqual(["W", "1", "W", "2"]);
  const side = sets[1];
  if (!side) throw new Error("missing set");
  expect(repsText(side)).toBe("8/7");
  expect(secText(side)).toBe("01:01/00:45");
});
