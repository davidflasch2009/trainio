import { isObject, text, type Json, type JsonObject } from "./json.ts";

export type WorkoutSet = {
  reps: number;
  weightKg: number;
  rpe: number | null;
  done: boolean;
  warmup: boolean;
  fix: boolean;
  repsR?: number;
  durationSec?: number;
  durationSecR?: number;
  distKm?: number;
  level?: number;
  doneAt?: number;
};

export type WorkoutEntry = {
  exerciseId: string;
  exerciseName: string;
  formFix: { note: string } | null;
  sets: WorkoutSet[];
};

export type Workout = {
  id: string;
  date: string;
  name: string;
  planDayName: string | null;
  planId: string | null;
  startedAt: number;
  durationSec: number;
  bodyWeightKg: number | null;
  imported: boolean;
  estimatedDuration: boolean;
  entries: WorkoutEntry[];
};

const loose = (value: Json | undefined) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const present = (value: Json | undefined) =>
  value === undefined || value === null ? undefined : loose(value);

const setOf = (fields: JsonObject): WorkoutSet => {
  const rpe = loose(fields.rpe);
  const set: WorkoutSet = {
    reps: loose(fields.reps),
    weightKg: loose(fields.weightKg),
    rpe: rpe > 0 ? rpe : null,
    done: fields.done !== false,
    warmup: fields.warmup === true,
    fix: fields.fix === true,
  };
  const optional = ["repsR", "durationSec", "durationSecR", "distKm", "level", "doneAt"] as const;
  for (const key of optional) {
    const value = present(fields[key]);
    if (value !== undefined) set[key] = value;
  }
  return set;
};

const objectsOf = (value: Json | undefined) => (Array.isArray(value) ? value.filter(isObject) : []);

export const workoutOf = (id: string, fields: JsonObject): Workout | null => {
  const date = text(fields.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const planDayName = text(fields.planDayName) || null;
  const bodyWeightKg = loose(fields.bodyWeightKg);
  return {
    id,
    date,
    name: text(fields.name) || planDayName || "",
    planDayName,
    planId: text(fields.planId) || null,
    startedAt: loose(fields.startedAt),
    durationSec: loose(fields.durationSec),
    bodyWeightKg: bodyWeightKg > 0 ? bodyWeightKg : null,
    imported: Boolean(fields.importId),
    estimatedDuration: fields.durationEstimated === true,
    entries: objectsOf(fields.entries).flatMap((entry) => {
      const exerciseId = text(entry.exerciseId);
      if (!exerciseId) return [];
      const formFix = entry.formFix ?? null;
      return [
        {
          exerciseId,
          exerciseName: text(entry.exerciseName),
          formFix: isObject(formFix) ? { note: text(formFix.note) } : null,
          sets: objectsOf(entry.sets).map(setOf),
        },
      ];
    }),
  };
};

export const isUnilateralSet = (set: WorkoutSet) =>
  set.repsR !== undefined || set.durationSecR !== undefined;

export const strengthReps = (set: WorkoutSet) =>
  set.repsR === undefined ? set.reps : Math.min(set.reps, set.repsR);

export const volumeReps = (set: WorkoutSet) => set.reps + (set.repsR ?? 0);
