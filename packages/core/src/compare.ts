import { e1rm, kmhValid, type Row } from "./analytics.ts";
import { formatClock } from "./dates.ts";
import { cardioOf, kindOf } from "./exercises.ts";
import type { Format } from "./format.ts";
import type { Model } from "./model.ts";
import { toUnit } from "./units.ts";
import {
  isUnilateralSet,
  strengthReps,
  volumeReps,
  type Workout,
  type WorkoutSet,
} from "./workouts.ts";

export type Change = { diff: number; text: string };
export type SetField = "weight" | "reps" | "seconds" | "e1rm" | "km" | "kmh" | "level";
export type SetChanges = Partial<Record<SetField, Change>>;
export type EntryChanges = { sets: SetChanges[]; volume: Change | null };

/** Differences of what is on screen, so 104,8 next to 102 never says 2,7. */
const difference = (current: number, previous: number, digits: number) => {
  const scale = 10 ** digits;
  return (Math.round(current * scale) - Math.round(previous * scale)) / scale;
};

const signed = (diff: number, text: (value: number) => string) =>
  diff ? `${diff > 0 ? "+" : "-"}${text(Math.abs(diff))}` : "0";

const clock = (seconds: number) =>
  seconds < 60 ? `${seconds} s` : formatClock(seconds).replace(/^0/, "");

const sides = (set: WorkoutSet, field: "reps" | "seconds") =>
  field === "reps"
    ? [set.reps, ...(set.repsR === undefined ? [] : [set.repsR])]
    : [set.durationSec ?? 0, ...(set.durationSecR === undefined ? [] : [set.durationSecR])];

const speed = (set: WorkoutSet) => {
  const km = set.distKm ?? 0;
  const seconds = set.durationSec ?? 0;
  return kmhValid(km, seconds) ? km / (seconds / 3600) : 0;
};

const workSetsOf = (sets: readonly WorkoutSet[]) => sets.filter((s) => s.done && !s.warmup);

const volumeOf = (sets: readonly WorkoutSet[]) =>
  sets.reduce((sum, s) => sum + volumeReps(s) * s.weightKg, 0);

/** Below this share of the e1RM a set counts as weaker, as in the workout score. */
const steady = 0.995;

/** What got better or worse in the entry against the last time its exercise was done, for each of
 * its sets. A trade (more reps with less weight) says nothing unless the strength moved with it:
 * then only the values that went the same way are in. */
export function entryChanges(
  model: Model,
  workout: Workout,
  entryIndex: number,
  f: Format,
): EntryChanges | null {
  const entry = workout.entries[entryIndex];
  const { unit, e1rmFormula, showLast } = model.settings;
  if (!entry || !showLast || entry.formFix) return null;
  const id = entry.exerciseId;
  const sessions = model.index.sessions.get(id) ?? [];
  const last = sessions[sessions.findIndex((s) => s.workoutId === workout.id) - 1];
  const before = last && model.workouts.find((w) => w.id === last.workoutId);
  if (!before) return null;
  // The second time an exercise comes up in a workout compares with its second time back then.
  const turn = workout.entries.slice(0, entryIndex).filter((e) => e.exerciseId === id).length;
  const previous = before.entries.filter((e) => e.exerciseId === id)[turn];
  if (!previous) return null;

  const exercise = model.exerciseById.get(id);
  const kind = kindOf(exercise);
  const timed = kind === "cardio" && exercise && cardioOf(exercise).mode !== "dist";
  const best = (s: WorkoutSet) => e1rm(s.weightKg, strengthReps(s), e1rmFormula);

  let traded = false;
  const compare = (now: WorkoutSet, then: WorkoutSet): SetChanges => {
    const diffs: [SetField, number, string][] = [];
    const add = (
      field: SetField,
      current: number | undefined,
      old: number | undefined,
      digits: number,
    ) => {
      if (current === undefined || old === undefined) return;
      const diff = difference(current, old, digits);
      if (diff) diffs.push([field, diff, signed(diff, (n) => f.number(n, digits))]);
    };
    const addSides = (field: "reps" | "seconds", text: (value: number) => string) => {
      const a = sides(now, field);
      const b = sides(then, field);
      if (!a.some(Boolean) || !b.some(Boolean)) return;
      const each = a.map((n, i) => n - (b[i] ?? 0));
      const total = each.reduce((sum, n) => sum + n, 0);
      if (!total) return;
      const texts = each.map((n) => signed(n, text));
      diffs.push([field, total, new Set(texts).size === 1 ? (texts[0] ?? "") : texts.join("/")]);
    };
    const old = best(then);
    const strength = kind !== "cardio" && kind !== "sec" && best(now) > 0 && old > 0;
    if (kind === "cardio") {
      // A shorter time over a distance is faster, not less: the speed says it.
      if (timed) addSides("seconds", clock);
      add("km", now.distKm || undefined, then.distKm || undefined, 2);
      add("kmh", speed(now) || undefined, speed(then) || undefined, 1);
      add("level", now.level, then.level, 1);
    } else {
      add("weight", toUnit(now.weightKg, unit), toUnit(then.weightKg, unit), 1);
      if (kind === "sec") addSides("seconds", clock);
      else addSides("reps", String);
      if (strength) add("e1rm", toUnit(best(now), unit), toUnit(old, unit), 1);
    }
    const up = diffs.some(([, diff]) => diff > 0);
    const down = diffs.some(([, diff]) => diff < 0);
    let shown = diffs;
    if (up && down) {
      traded = true;
      const ratio = strength ? best(now) / old : 1;
      const lighter = now.weightKg < then.weightKg;
      const verdict = ratio < steady ? -1 : ratio > 2 - steady && !lighter ? 1 : 0;
      shown = diffs.filter(([, diff]) => Math.sign(diff) === verdict);
    }
    return Object.fromEntries(
      shown.map(([field, diff, text]) => [field, { diff, text } satisfies Change]),
    );
  };

  const done = workSetsOf(entry.sets);
  const doneBefore = workSetsOf(previous.sets);
  let n = 0;
  const sets = entry.sets.map((s) => {
    if (s.warmup) return {};
    const then = doneBefore[n++];
    return then && s.done && !s.fix && !then.fix && isUnilateralSet(s) === isUnilateralSet(then)
      ? compare(s, then)
      : {};
  });
  const all = [...done, ...doneBefore];
  const mixed = all.some((s) => s.fix) || new Set(all.map(isUnilateralSet)).size > 1;
  const volume = kind === "cardio" || kind === "sec" || mixed ? 0 : volumeOf(done);
  const volumeBefore = volumeOf(doneBefore);
  const diff =
    volume && volumeBefore ? Math.round(((volume - volumeBefore) / volumeBefore) * 100) : 0;
  return {
    sets,
    volume: diff && !traded ? { diff, text: `${signed(diff, String)} %` } : null,
  };
}

/** The last run of the same workout before this one. */
export function previousRun(
  model: Model,
  workout: Pick<Workout, "id" | "name" | "planId" | "planDayName">,
): Row | undefined {
  const { rows } = model.index;
  const at = rows.findIndex((r) => r.id === workout.id);
  return (at < 0 ? rows : rows.slice(0, at)).findLast((r) =>
    workout.planId
      ? r.planId === workout.planId && r.planDayName === workout.planDayName
      : r.name === workout.name,
  );
}
