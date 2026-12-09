import type { JsonObject } from "./json.ts";
import { workoutOf, type Workout } from "./workouts.ts";

export const set = (reps: number, weightKg: number, extra: JsonObject = {}): JsonObject => ({
  reps,
  weightKg,
  rpe: null,
  done: true,
  ...extra,
});

export const workout = (id: string, date: string, entries: JsonObject[]): Workout => {
  const parsed = workoutOf(id, { date, startedAt: 0, entries });
  if (!parsed) throw new Error(`bad workout ${id}`);
  return parsed;
};

export const entry = (
  exerciseId: string,
  sets: JsonObject[],
  extra: JsonObject = {},
): JsonObject => ({
  exerciseId,
  exerciseName: exerciseId,
  sets,
  ...extra,
});
