import { e1rm, strengthSessions, type E1rmFormula } from "./analytics.ts";
import { isObject, text, type Json, type JsonObject } from "./json.ts";
import { sinceFix } from "./records.ts";
import type { Index } from "./analytics.ts";
import { fromUnit, parseNumber, toUnit, type Unit } from "./units.ts";
import { strengthReps, type Workout } from "./workouts.ts";

export type Goal = {
  id: string;
  exerciseId: string;
  type: "wr" | "e1rm";
  kg: number;
  reps: number;
  reachedAt: number | null;
};

export const goalsOf = (settings: JsonObject): Goal[] =>
  (Array.isArray(settings.goals) ? settings.goals.filter(isObject) : []).flatMap((g) => {
    const exerciseId = text(g.exId);
    const kg = typeof g.kg === "number" ? g.kg : 0;
    if (!exerciseId) return [];
    return [
      {
        id: text(g.id),
        exerciseId,
        type: g.type === "wr" ? "wr" : "e1rm",
        kg,
        reps: typeof g.reps === "number" ? g.reps : 0,
        reachedAt: typeof g.reachedAt === "number" ? g.reachedAt : null,
      },
    ];
  });

export function bestForReps(workouts: readonly Workout[], exerciseId: string, reps: number) {
  let best: { weight: number; reps: number } | null = null;
  for (const w of workouts)
    for (const entry of w.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const s of entry.sets) {
        const r = strengthReps(s);
        if (!s.done || s.warmup || !s.weightKg || r < reps) continue;
        if (!best || s.weightKg > best.weight || (s.weightKg === best.weight && r > best.reps))
          best = { weight: s.weightKg, reps: r };
      }
    }
  return best;
}

export function goalState(goal: Goal, index: Index, workouts: readonly Workout[]) {
  const sessions = strengthSessions(index, goal.exerciseId);
  const reached = (current: number) => goal.reachedAt !== null || current >= goal.kg - 1e-6;
  const share = (current: number) => (goal.kg ? Math.min(1, current / goal.kg) : 0);
  if (goal.type === "wr") {
    const fix = sessions.findLast((s) => s.fix);
    const best = bestForReps(
      fix ? workouts.filter((w) => w.date >= fix.date) : workouts,
      goal.exerciseId,
      goal.reps,
    );
    const current = best ? best.weight : 0;
    return { current, best, progress: share(current), reached: reached(current) };
  }
  const recent = sinceFix(sessions).filter((s) => s.bestSet);
  const top = recent.reduce<(typeof recent)[number] | null>(
    (a, b) => (!a || b.best > a.best ? b : a),
    null,
  );
  const current = Math.max(0, ...recent.map((s) => s.best));
  return {
    current,
    best: top?.bestSet ? { weight: top.bestSet.weight, reps: top.bestSet.reps } : null,
    progress: share(current),
    reached: reached(current),
  };
}

/** Goals this workout reaches for the first time, with the weight or e1RM that reached them. */
export function goalsReached(goals: readonly Goal[], workout: Workout, formula: E1rmFormula) {
  return goals.flatMap((goal) => {
    if (goal.reachedAt !== null) return [];
    if (goal.type === "wr") {
      const best = bestForReps([workout], goal.exerciseId, goal.reps);
      return best && best.weight >= goal.kg - 1e-6 ? [{ goal, best: best.weight }] : [];
    }
    const best = Math.max(
      0,
      ...workout.entries
        .filter((e) => e.exerciseId === goal.exerciseId)
        .flatMap((e) => e.sets)
        .filter((s) => s.done && !s.warmup)
        .map((s) => e1rm(s.weightKg, strengthReps(s), formula)),
    );
    return best >= goal.kg - 1e-6 ? [{ goal, best }] : [];
  });
}

/** The best estimated 1RM of an exercise since its last Form-Fix. */
export const best1rm = (index: Index, exerciseId: string) =>
  Math.max(0, ...sinceFix(strengthSessions(index, exerciseId)).map((s) => s.best));

/** The weight the goal editor suggests, in the user's unit: a little over the heaviest set with
 * enough reps, else back from the 1RM (Epley); for an e1RM goal 10 % over the current one. */
export function goalSuggestion(
  type: Goal["type"],
  reps: number,
  best: { weight: number } | null,
  oneRm: number,
  unit: Unit,
) {
  if (type === "e1rm") return oneRm ? Math.ceil(toUnit(oneRm * 1.1, unit) / 5) * 5 : null;
  const step = unit === "lb" ? 5 : 2.5;
  const v = best
    ? toUnit(best.weight, unit) + step / 2
    : oneRm && reps
      ? toUnit(oneRm, unit) / (1 + reps / 30)
      : 0;
  return v ? Math.ceil(v / step) * step : null;
}

/** The goal the editor saves, as stored, or the message key of what is wrong. A goal that is
 * reached already gets a date, kept from before when nothing about it changed. */
export function goalFromForm(
  form: { type: Goal["type"]; weight: string; reps: string },
  ctx: {
    id: string;
    exerciseId: string;
    old: JsonObject | null;
    unit: Unit;
    now: number;
    reached: (goal: Goal) => boolean;
  },
) {
  const w = parseNumber(form.weight);
  const reps = Math.round(parseNumber(form.reps) ?? 0);
  if (!w || w <= 0) return { error: "goals.needWeight" } as const;
  if (form.type === "wr" && !(reps >= 1 && reps <= 100))
    return { error: "goals.needReps" } as const;
  const kg = fromUnit(w, ctx.unit);
  const goal: Goal = {
    id: ctx.id,
    exerciseId: ctx.exerciseId,
    type: form.type,
    kg,
    reps: form.type === "wr" ? reps : 0,
    reachedAt: null,
  };
  const old = ctx.old;
  const same =
    old !== null &&
    typeof old.reachedAt === "number" &&
    old.type === form.type &&
    old.kg === kg &&
    (form.type !== "wr" || old.reps === reps);
  const reachedAt = ctx.reached(goal)
    ? same && typeof old.reachedAt === "number"
      ? old.reachedAt
      : ctx.now
    : null;
  return {
    reachedAt,
    fields: {
      id: ctx.id,
      exId: ctx.exerciseId,
      type: form.type,
      kg,
      ...(form.type === "wr" ? { reps } : {}),
      createdAt: old && typeof old.createdAt === "number" ? old.createdAt : ctx.now,
      reachedAt,
    } satisfies JsonObject,
  };
}

/** The stored goals with one put in place of the goal with its id. */
export const goalsWith = (stored: Json | undefined, goal: JsonObject) => [
  ...goalsWithout(stored, text(goal.id)),
  goal,
];

/** The stored goals without the one with this id. */
export const goalsWithout = (stored: Json | undefined, id: string) =>
  (Array.isArray(stored) ? stored : []).filter((g) => !(isObject(g) && g.id === id));
