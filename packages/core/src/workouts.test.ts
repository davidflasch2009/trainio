import { expect, test } from "vite-plus/test";
import { workoutOf } from "./workouts.ts";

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
