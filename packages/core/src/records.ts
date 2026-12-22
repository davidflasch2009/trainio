import {
  buildIndex,
  e1rm,
  kmhValid,
  strengthSessions,
  type E1rmFormula,
  type Index,
  type StrengthSession,
} from "./analytics.ts";
import { keyOf, type Writes } from "./docs.ts";
import type { ExerciseKind } from "./exercises.ts";
import type { JsonObject } from "./json.ts";
import type { Model } from "./model.ts";
import { strengthReps, volumeReps, type Workout, type WorkoutSet } from "./workouts.ts";

const round = (value: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

type Bests = { bestWeightKg: number; best1RM: number; bestVolume: number; bestReps: number };

/** A workout counts once, however many times it lists the exercise. */
const byWorkout = <T extends { workoutId: string }>(sessions: readonly T[]) => {
  const groups = new Map<string, T[]>();
  for (const s of sessions) groups.set(s.workoutId, [...(groups.get(s.workoutId) ?? []), s]);
  return [...groups.values()];
};

const bestsOf = (sessions: readonly StrengthSession[]): Bests => {
  let weight = 0;
  let best1 = 0;
  let reps = 0;
  for (const s of sessions) {
    best1 = Math.max(best1, s.best);
    weight = Math.max(weight, s.maxWeight);
  }
  const volume = Math.max(
    0,
    ...byWorkout(sessions).map((same) => same.reduce((sum, s) => sum + s.volume, 0)),
  );
  for (const s of sessions)
    for (const x of s.list)
      if (!x.fix && x.reps >= 1 && x.weight === weight && x.reps > reps) reps = x.reps;
  return {
    bestWeightKg: round(weight, 2),
    best1RM: round(best1, 1),
    bestVolume: round(volume, 1),
    bestReps: reps,
  };
};

export const sinceFix = <T extends { fix?: unknown; day: number }>(
  sessions: readonly T[],
  to = Infinity,
) => {
  let start = 0;
  sessions.forEach((s, i) => {
    if (s.fix && s.day <= to) start = i;
  });
  return sessions.slice(start);
};

export function recordOf(index: Index, exerciseId: string, name: string): JsonObject | null {
  const sessions = index.sessions.get(exerciseId) ?? [];
  const first = sessions[0];
  if (!first) return null;
  if (first.kind === "cardio") {
    let seconds = 0;
    let km = 0;
    let kmh = 0;
    for (const same of byWorkout(sessions.filter((s) => s.kind === "cardio"))) {
      const totals = cardioTotals(
        same
          .flatMap((s) => s.list)
          .map((s) => ({ done: true, warmup: false, durationSec: s.seconds, distKm: s.km })),
      );
      seconds = Math.max(seconds, totals.seconds);
      km = Math.max(km, totals.km);
      kmh = Math.max(kmh, totals.kmh);
    }
    return {
      exerciseId,
      exerciseName: name,
      cardio: true,
      bestDurSec: seconds,
      bestKm: round(km, 3),
      bestKmh: round(kmh, 2),
    };
  }
  const strength = strengthSessions(index, exerciseId);
  const current = sinceFix(strength);
  const before = strength.slice(0, strength.length - current.length);
  return {
    exerciseId,
    exerciseName: name,
    ...bestsOf(current),
    ...(before.length && current[0]
      ? { fixDate: current[0].date, beforeFix: bestsOf(before) }
      : {}),
  };
}

export type EntryBests = {
  bestWeight: number;
  best1: number;
  volume: number;
  bestReps: number;
  bestSet: { weight: number; reps: number } | null;
  heavy: { weight: number; reps: number } | null;
};

export function entryBests(sets: readonly WorkoutSet[], formula: E1rmFormula): EntryBests {
  const out: EntryBests = {
    bestWeight: 0,
    best1: 0,
    volume: 0,
    bestReps: 0,
    bestSet: null,
    heavy: null,
  };
  for (const s of sets) {
    if (s.warmup || !s.done) continue;
    const reps = strengthReps(s);
    const weight = s.weightKg;
    out.volume += volumeReps(s) * weight;
    if (s.fix) continue;
    const e = e1rm(weight, reps, formula);
    if (e > out.best1) {
      out.best1 = e;
      out.bestSet = { weight, reps };
    }
    if (
      reps >= 1 &&
      (weight > out.bestWeight || (weight === out.bestWeight && reps > out.bestReps))
    ) {
      out.bestWeight = weight;
      out.bestReps = reps;
      out.heavy = { weight, reps };
    }
  }
  return out;
}

export const cardioTotals = (
  sets: readonly Pick<WorkoutSet, "done" | "warmup" | "durationSec" | "distKm" | "level">[],
) => {
  let seconds = 0;
  let km = 0;
  let timedSeconds = 0;
  let timedKm = 0;
  let count = 0;
  let level: number | null = null;
  for (const s of sets) {
    if (s.warmup || !s.done) continue;
    const a = s.durationSec ?? 0;
    const b = s.distKm ?? 0;
    if (!a && !b) continue;
    count++;
    seconds += a;
    km += b;
    if (a && b) {
      timedSeconds += a;
      timedKm += b;
    }
    if (s.level !== undefined && (level === null || s.level > level)) level = s.level;
  }
  return {
    seconds,
    km,
    count,
    level,
    kmh: kmhValid(timedKm, timedSeconds) ? timedKm / (timedSeconds / 3600) : 0,
  };
};

const num = (value: unknown) => (typeof value === "number" ? value : 0);

export type RecordResult =
  | { exerciseId: string; name: string; kind: "first"; fix: boolean; bests: EntryBests }
  | {
      exerciseId: string;
      name: string;
      kind: "better";
      weight: boolean;
      e1rm: boolean;
      volume: boolean;
      reps: boolean;
      bests: EntryBests;
    }
  | {
      exerciseId: string;
      name: string;
      kind: "cardio";
      first: boolean;
      duration: boolean;
      km: boolean;
      kmh: boolean;
      totals: { seconds: number; km: number; kmh: number };
    };

export function recordsAfter(
  workout: Workout,
  old: (exerciseId: string) => JsonObject | null,
  kindOf: (exerciseId: string) => ExerciseKind,
  formula: E1rmFormula,
) {
  const puts: { id: string; fields: JsonObject }[] = [];
  const results: RecordResult[] = [];
  const seen = new Set<string>();
  for (const entry of workout.entries) {
    const id = entry.exerciseId;
    if (seen.has(id)) continue;
    seen.add(id);
    const same = workout.entries.filter((e) => e.exerciseId === id);
    const sets = same.flatMap((e) => e.sets);
    const name = entry.exerciseName;
    const previous = old(id);

    if (kindOf(id) === "cardio") {
      const c = cardioTotals(sets);
      if (!c.seconds && !c.km) continue;
      const totals = { seconds: c.seconds, km: c.km, kmh: c.kmh };
      if (!previous || previous.cardio !== true) {
        puts.push({
          id,
          fields: {
            exerciseId: id,
            exerciseName: name,
            cardio: true,
            bestDurSec: c.seconds,
            bestKm: round(c.km, 3),
            bestKmh: round(c.kmh, 2),
          },
        });
        results.push({
          exerciseId: id,
          name,
          kind: "cardio",
          first: true,
          duration: false,
          km: false,
          kmh: false,
          totals,
        });
        continue;
      }
      const duration = c.seconds > num(previous.bestDurSec) + 0.5;
      const km = c.km > num(previous.bestKm) + 1e-4;
      const kmh = c.kmh > num(previous.bestKmh) + 0.005;
      if (!duration && !km && !kmh) continue;
      puts.push({
        id,
        fields: {
          ...previous,
          exerciseName: name,
          bestDurSec: duration ? c.seconds : num(previous.bestDurSec),
          bestKm: km ? round(c.km, 3) : num(previous.bestKm),
          bestKmh: kmh ? round(c.kmh, 2) : num(previous.bestKmh),
        },
      });
      results.push({
        exerciseId: id,
        name,
        kind: "cardio",
        first: false,
        duration,
        km,
        kmh,
        totals,
      });
      continue;
    }

    const s = entryBests(sets, formula);
    if (!s.bestReps && !s.volume) continue;
    const fresh = {
      exerciseId: id,
      exerciseName: name,
      bestWeightKg: round(s.bestWeight, 2),
      best1RM: round(s.best1, 1),
      bestVolume: round(s.volume, 1),
      bestReps: s.bestReps,
    };
    if (same.some((e) => e.formFix)) {
      const pb = previous?.beforeFix;
      const before = typeof pb === "object" && pb !== null && !Array.isArray(pb) ? pb : {};
      const most = (key: string) => Math.max(num(previous?.[key]), num(before[key]));
      const beforeFix = previous
        ? {
            best1RM: most("best1RM"),
            bestWeightKg: most("bestWeightKg"),
            bestVolume: most("bestVolume"),
            bestReps:
              num(previous.bestWeightKg) >= num(before.bestWeightKg)
                ? num(previous.bestReps)
                : num(before.bestReps),
          }
        : null;
      puts.push({
        id,
        fields: {
          ...fresh,
          fixDate: workout.date,
          ...(beforeFix ? { beforeFix } : {}),
        },
      });
      results.push({ exerciseId: id, name, kind: "first", fix: true, bests: s });
      continue;
    }
    if (!previous) {
      puts.push({ id, fields: fresh });
      results.push({ exerciseId: id, name, kind: "first", fix: false, bests: s });
      continue;
    }
    const oldWeight = num(previous.bestWeightKg);
    const better = {
      weight: s.bestWeight > oldWeight + 1e-6,
      e1rm: s.best1 > num(previous.best1RM) + 0.05,
      volume: s.volume > num(previous.bestVolume) + 0.05,
      reps: Math.abs(s.bestWeight - oldWeight) < 1e-6 && s.bestReps > num(previous.bestReps),
    };
    if (!better.weight && !better.e1rm && !better.volume && !better.reps) continue;
    puts.push({
      id,
      fields: {
        ...previous,
        exerciseName: name,
        bestWeightKg: better.weight ? fresh.bestWeightKg : oldWeight,
        bestReps: better.weight
          ? s.bestReps
          : Math.max(num(previous.bestReps), better.reps ? s.bestReps : 0),
        best1RM: better.e1rm ? fresh.best1RM : num(previous.best1RM),
        bestVolume: better.volume ? fresh.bestVolume : num(previous.bestVolume),
      },
    });
    results.push({ exerciseId: id, name, kind: "better", ...better, bests: s });
  }
  return { puts, results };
}

export const parseRange = (reps: string): [low: number, high: number] | null => {
  const match = /(\d+)\s*(?:[-–]\s*(\d+))?/.exec(reps);
  if (!match) return null;
  const a = Number(match[1]);
  const b = match[2] ? Number(match[2]) : a;
  return [Math.min(a, b), Math.max(a, b)];
};

export type Suggestion =
  | { type: "up"; weightKg: number; reps: number }
  | { type: "keep"; weightKg: number; repsTo: number };

export function suggestion(
  sessions: readonly StrengthSession[],
  target: { sets: number; reps: string },
  stepKg: number,
): Suggestion | null {
  const last = sessions.at(-1);
  const range = parseRange(target.reps);
  if (!last || !range) return null;
  const work = last.list.filter((s) => !s.fix && s.reps > 0 && s.weight > 0);
  if (!work.length) return null;
  const [low, high] = range;
  const top = Math.max(...work.map((s) => s.weight));
  const atTop = work.filter((s) => s.weight === top);
  const needed = Math.min(target.sets || atTop.length, atTop.length);
  if (atTop.length >= needed && atTop.every((s) => s.reps >= high))
    return { type: "up", weightKg: top + stepKg, reps: low };
  return { type: "keep", weightKg: top, repsTo: high };
}

export const weightStepKg = (
  exercise: { id: string; category: string; equipment: string },
  baseKg: number,
) =>
  (exercise.category === "Legs" || exercise.id.includes("kreuzheben")) &&
  exercise.equipment !== "Kurzhantel"
    ? baseKg * 2
    : baseKg;

/** The `prs` docs that make the records follow these workouts: every exercise with sessions
 *  rewritten, every record without one removed. */
export function recordWrites(
  model: Model,
  workouts = model.workouts,
  formula = model.settings.e1rmFormula,
): Writes {
  const index =
    workouts === model.workouts && formula === model.settings.e1rmFormula
      ? model.index
      : buildIndex(workouts, model.meta, formula);
  const puts = [...index.sessions.keys()].flatMap((id) => {
    const fields = recordOf(index, id, model.exerciseById.get(id)?.name ?? "");
    return fields ? [{ key: keyOf("prs", id), fields }] : [];
  });
  const removes = [...model.records.keys()]
    .filter((id) => !index.sessions.has(id))
    .map((id) => keyOf("prs", id));
  return { puts, removes };
}
