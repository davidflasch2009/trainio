import type { ExerciseMeta } from "./analytics.ts";
import { muscles, type Muscle } from "./exercises.ts";
import { templateMinutes, templateSets, type Template } from "./templates.ts";

/** Muscles that should be trained directly on two days a week. */
export const majorMuscles = [
  "Brust",
  "Rücken",
  "Schulter",
  "Bizeps",
  "Trizeps",
  "Quadrizeps",
  "Beinbeuger",
] as const satisfies readonly Muscle[];
/** Muscles that recover fast enough to be trained on consecutive days. */
const quickMuscles: ReadonlySet<string> = new Set(["Bauch", "Unterarme", "Waden"]);
export const maxDaySets = 25;
export const maxDayMinutes = 90;

/**
 * A balance check: `ok` is null when nothing in the plan is relevant, `missing` when the
 * denominator side is absent, and `more` names how many sets of which side would balance it.
 */
export type Balance<Side extends string> = {
  ok: boolean | null;
  value: number | null;
  missing: "both" | "base" | null;
  more: { side: Side; sets: number } | null;
};

export type PlanDay = { day: number; template: Template };
export type PlanDayLoad = PlanDay & { exercises: number; sets: number; minutes: number };
export type Overlap = { muscle: string; from: number; to: number; sets: [number, number] };

export type PlanAnalysis = ReturnType<typeof analyzePlan>;

function balance<Side extends string>(
  part: number,
  base: number,
  [lo, hi]: readonly [number, number],
  low: (part: number, base: number) => { side: Side; sets: number },
  high: (part: number, base: number) => { side: Side; sets: number },
): Balance<Side> {
  if (!part && !base) return { ok: null, value: null, missing: "both", more: null };
  if (!base) return { ok: false, value: null, missing: "base", more: null };
  const value = part / base;
  return {
    ok: value >= lo && value <= hi,
    value,
    missing: null,
    more: value < lo ? low(part, base) : value > hi ? high(part, base) : null,
  };
}

/**
 * Analyses a weekly plan from its planned working sets (cardio excluded). Push/pull/legs come
 * from the exercise category; frequency and recovery count only the primary muscle.
 */
export function analyzePlan(
  schedule: readonly (string | null)[],
  templates: ReadonlyMap<string, Template>,
  meta: ReadonlyMap<string, ExerciseMeta>,
  defaultRestSec: number,
) {
  const days = schedule.flatMap((id, day): PlanDay[] => {
    const template = id ? templates.get(id) : undefined;
    return template ? [{ day, template }] : [];
  });
  const isCardio = (id: string) => meta.get(id)?.cardio === true;
  const categories = { Push: 0, Pull: 0, Legs: 0 };
  const dayMuscles = Array.from({ length: 7 }, () => new Map<string, number>());
  for (const { day, template } of days)
    for (const x of template.exercises) {
      const exercise = meta.get(x.exerciseId);
      if (!exercise || !x.sets || exercise.cardio) continue;
      const { category } = exercise;
      if (category === "Push" || category === "Pull" || category === "Legs")
        categories[category] += x.sets;
      const muscle = exercise.muscleGroups[0];
      const sets = dayMuscles[day];
      if (muscle && sets) sets.set(muscle, (sets.get(muscle) ?? 0) + x.sets);
    }
  const { Push: push, Pull: pull, Legs: legs } = categories;
  const upper = push + pull;

  const pushPull = balance<"pull" | "push">(
    pull,
    push,
    [0.8, 1.2],
    (part, base) => ({ side: "pull", sets: Math.ceil(0.8 * base - part) }),
    (part, base) => ({ side: "push", sets: Math.ceil(part / 1.2 - base) }),
  );
  const legsUpper = balance<"legs" | "upper">(
    legs,
    upper,
    [0.4, 0.8],
    (part, base) => ({ side: "legs", sets: Math.ceil(0.4 * base - part) }),
    (part, base) => ({ side: "upper", sets: Math.ceil(part / 0.8 - base) }),
  );

  const frequency = new Map<string, number>(
    muscles.map((m) => [m, dayMuscles.filter((d) => d.has(m)).length]),
  );
  const once = majorMuscles.filter((m) => frequency.get(m) === 1);
  const never = majorMuscles.filter((m) => !frequency.get(m));

  const overlaps: Overlap[] = [];
  for (let from = 0; from < 7; from++) {
    const to = (from + 1) % 7;
    for (const [muscle, sets] of dayMuscles[from] ?? []) {
      const next = dayMuscles[to]?.get(muscle) ?? 0;
      if (!quickMuscles.has(muscle) && sets >= 3 && next >= 3)
        overlaps.push({ muscle, from, to, sets: [sets, next] });
    }
  }

  const loads = days.map((d): PlanDayLoad => ({
    ...d,
    exercises: d.template.exercises.length,
    sets: templateSets(d.template, isCardio),
    minutes: templateMinutes(d.template, isCardio, defaultRestSec),
  }));
  const long = loads.filter((d) => d.sets > maxDaySets || d.minutes > maxDayMinutes);
  const planned = days.length > 0;

  return {
    days,
    push,
    pull,
    legs,
    pushPull,
    legsUpper,
    frequency,
    once,
    never,
    frequencyOk: planned ? !once.length && !never.length : null,
    overlaps,
    recoveryOk: planned ? !overlaps.length : null,
    loads,
    long,
    noRestDay: days.length >= 7,
    volumeOk: planned ? !long.length && days.length < 7 : null,
    sets: loads.reduce((sum, d) => sum + d.sets, 0),
    minutes: loads.reduce((sum, d) => sum + d.minutes, 0),
  };
}
