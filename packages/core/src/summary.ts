import { e1rm, kmhValid, workoutScore } from "./analytics.ts";
import { formatClock } from "./dates.ts";
import { cardioTotals as draftTotals, workSets, type Draft, type DraftEntry } from "./draft.ts";
import { cardioOf, kindOf, norm, type Cardio } from "./exercises.ts";
import type { Format } from "./format.ts";
import type { Goal } from "./goals.ts";
import { entryName, exerciseName, type Translate } from "./i18n.ts";
import { isObject, type Json, type JsonObject } from "./json.ts";
import type { Model } from "./model.ts";
import { cardioTotals, type RecordResult } from "./records.ts";
import { feature } from "./settings.ts";
import { parseNumber, toUnit } from "./units.ts";
import {
  repsText,
  secText,
  strengthReps,
  volumeReps,
  type Workout,
  type WorkoutEntry,
  type WorkoutSet,
} from "./workouts.ts";

/** Cardio as text: "30 min · 5,2 km · 10,4 km/h · Stufe 8". */
export function cardioText(
  f: Format,
  x: { seconds: number; km: number; level: number | null },
  info: Cardio,
  t: Translate,
) {
  const parts: string[] = [];
  if (x.seconds)
    parts.push(x.seconds % 60 ? `${formatClock(x.seconds)} min` : f.duration(x.seconds));
  if (x.km) parts.push(`${f.number(x.km, x.km < 100 ? 2 : 1)} km`);
  if (x.km && x.seconds && kmhValid(x.km, x.seconds))
    parts.push(`${f.number(x.km / (x.seconds / 3600), 1)} km/h`);
  if (x.level !== null && info.level)
    parts.push(
      `${t(`level.${info.level}`)} ${f.number(x.level, 1)}${info.level === "incline" ? " %" : info.level === "weight" ? " kg" : ""}`,
    );
  return parts.join(" · ") || "–";
}

export function cardioGoal(f: Format, en: DraftEntry, t: Translate) {
  const minutes = parseNumber(en.target.reps);
  return minutes ? t("cd.goal", { n: f.number(minutes, 0) }) : "";
}

/** The running total under a cardio card; one section only when it yields a speed. */
export function cardioSum(f: Format, en: DraftEntry, info: Cardio, t: Translate) {
  const total = draftTotals(en.sets.map((s) => ({ ...s, done: true })));
  if (!total.seconds && !total.km) return "";
  if (en.sets.length < 2 && !(info.mode === "dist" && total.kmh)) return "";
  const text = cardioText(
    f,
    { seconds: total.seconds, km: info.mode === "dist" ? total.km : 0, level: null },
    info,
    t,
  );
  return en.sets.length > 1 ? t("cd.sum", { text }) : text;
}

export const goalLabel = (f: Format, goal: Pick<Goal, "type" | "kg" | "reps">) =>
  goal.type === "wr" ? `${goal.reps} × ${f.weight(goal.kg)}` : `${f.weight(goal.kg)} 1RM`;

/** A new record as one line: what it is and the set that made it. */
export function prLabel(f: Format, model: Model, r: RecordResult, t: Translate) {
  const name = exerciseName(t, { id: r.exerciseId, name: r.name });
  if (r.kind === "cardio") {
    const c = r.totals;
    return `${name} ${r.kmh ? `${f.number(c.kmh, 1)} km/h` : r.km ? `${f.number(c.km, c.km < 100 ? 2 : 1)} km` : f.duration(c.seconds)}`;
  }
  const b = r.bests;
  if (r.kind === "better" && r.weight && b.heavy)
    return `${name} ${f.weight(b.heavy.weight)} × ${b.heavy.reps}`;
  if (r.kind === "better" && r.e1rm && b.bestSet)
    return t("pr.e1rm", {
      name,
      weight: f.weight(b.best1),
      set: `${f.weight(b.bestSet.weight)} × ${b.bestSet.reps}`,
    });
  if (r.kind === "better" && r.reps)
    return t("pr.reps", {
      name:
        kindOf(model.exerciseById.get(r.exerciseId)) === "reps" && !b.bestWeight
          ? name
          : `${name} ${f.weight(b.bestWeight)} ×`,
      reps: b.bestReps,
    });
  return t("pr.volume", { name, volume: f.volume(b.volume) });
}

/** What a record improved, as short words. */
export const improvements = (r: RecordResult, t: Translate) =>
  (r.kind === "better"
    ? [
        r.weight && t("sum.imp.weight"),
        r.e1rm && t("sum.imp.e1rm"),
        r.volume && t("sum.imp.volume"),
        r.reps && t("sum.imp.reps"),
      ]
    : r.kind === "cardio"
      ? [r.duration && t("sum.imp.duration"), r.km && t("sum.imp.km"), r.kmh && t("sum.imp.kmh")]
      : []
  ).filter((x) => typeof x === "string");

/** Records that count as new: better than before, or a cardio best that is not the first. */
export const realRecords = (model: Model, results: readonly RecordResult[]) =>
  feature(model.settingsFields, "f_prs")
    ? results.filter((r) => r.kind === "better" || (r.kind === "cardio" && !r.first))
    : [];

/** What the summary after a workout shows: the score, the numbers and the records. */
export function workoutSummary(model: Model, workout: Workout, results: readonly RecordResult[]) {
  const isCardio = (id: string) => kindOf(model.exerciseById.get(id)) === "cardio";
  const done = workout.entries
    .filter((e) => !isCardio(e.exerciseId))
    .flatMap((e) => e.sets.filter((s) => s.done && !s.warmup));
  const rpes = done.flatMap((s) => (s.rpe ? [s.rpe] : []));
  const prsOn = feature(model.settingsFields, "f_prs");
  return {
    score: feature(model.settingsFields, "f_score") ? workoutScore(model.index, workout.id) : null,
    sets: done.length,
    volume: done.reduce((sum, s) => sum + volumeReps(s) * s.weightKg, 0),
    rpe: rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null,
    cardio: cardioTotals(
      workout.entries.filter((e) => isCardio(e.exerciseId)).flatMap((e) => e.sets),
    ),
    real: realRecords(model, results),
    firsts: prsOn
      ? results.filter((r) => (r.kind === "first" && !r.fix) || (r.kind === "cardio" && r.first))
      : [],
    fixes: results.filter((r) => r.kind === "first" && r.fix),
    before: model.index.rows.findLast(
      (r) =>
        r.id !== workout.id &&
        (workout.planId
          ? r.planId === workout.planId && r.planDayName === workout.planDayName
          : r.name === workout.name),
    ),
  };
}

/** The stored goals with these marked as reached now. */
export function goalsWithReached(goals: Json | undefined, ids: ReadonlySet<string>, now: number) {
  return (Array.isArray(goals) ? goals : []).map((g) =>
    isObject(g) && typeof g.id === "string" && ids.has(g.id)
      ? Object.assign({}, g, { reachedAt: now })
      : g,
  );
}

/** The running or finished workout as a workout to start again; a workout of the same name is
 * replaced. */
export function draftTemplate(model: Model, draft: Draft, name: string, now: number) {
  const same = model.templates.find((x) => norm(x.name) === norm(name));
  const fields: JsonObject = {
    name,
    exercises: draft.entries.map((en) => ({
      exerciseId: en.exerciseId,
      sets: Math.max(1, workSets(en).length || 3),
      reps: en.target.reps || String(en.sets.find((s) => s.reps)?.reps ?? "8-12"),
      restSec: en.target.restSec || model.settings.defaultRestSec,
      notes: "",
      uni: en.uni,
    })),
    createdAt: same ? same.createdAt : now,
    updatedAt: now,
  };
  return { id: same?.id ?? null, fields };
}

const doneSets = (en: WorkoutEntry) => en.sets.filter((s) => s.done && !s.warmup);

/** The workout as plain text, for sharing without the image. */
export function workoutText(model: Model, workout: Workout, f: Format, t: Translate, app: string) {
  const lines = [
    `${workout.name || t("sum.untitled")} – ${f.day(workout.date, { day: "2-digit", month: "2-digit", year: "2-digit" })}`,
    t("share.duration", { value: f.duration(workout.durationSec) }),
  ];
  let volume = 0;
  for (const en of workout.entries) {
    const done = doneSets(en);
    if (!done.length) continue;
    volume += done.reduce((sum, s) => sum + volumeReps(s) * s.weightKg, 0);
    const exercise = model.exerciseById.get(en.exerciseId);
    const name = exerciseName(t, exercise) || entryName(t, en) || t("exercise.unknown");
    const kind = kindOf(exercise);
    if (kind === "cardio" && exercise) {
      lines.push(`• ${name}: ${cardioText(f, cardioTotals(done), cardioOf(exercise), t)}`);
      continue;
    }
    const text = done
      .map((s) =>
        kind === "sec"
          ? secText(s)
          : s.weightKg
            ? `${f.number(toUnit(s.weightKg, model.settings.unit))}×${repsText(s)}`
            : repsText(s),
      )
      .join(", ");
    lines.push(`• ${name}${en.uni ? " (L/R)" : ""}: ${text}`);
  }
  if (volume) lines.splice(2, 0, t("share.volume", { value: f.volume(volume) }));
  lines.push("", t("share.tracked", { app }));
  return lines.join("\n");
}

/** The best effort of an entry for the share image: "80 kg × 8", "1:30", "30:00 min · 5,2 km". */
export function shareBest(model: Model, en: WorkoutEntry, f: Format, t: Translate) {
  const exercise = model.exerciseById.get(en.exerciseId);
  const kind = kindOf(exercise);
  const done = doneSets(en);
  const [first] = done;
  if (!first) return null;
  const top = (score: (s: WorkoutSet) => number) =>
    done.reduce((a, b) => (score(b) > score(a) ? b : a), first);
  const sub = t("sets.count", { count: done.length });
  if (kind === "cardio" && exercise)
    return { best: cardioText(f, cardioTotals(done), cardioOf(exercise), t), sub: t("sum.cardio") };
  if (kind === "sec") return { best: secText(top((s) => s.durationSec ?? 0)), sub };
  if (kind === "reps") {
    const b = top(strengthReps);
    return {
      best: `${t("share.reps", { reps: repsText(b) })}${b.weightKg ? ` · +${f.weight(b.weightKg)}` : ""}`,
      sub,
    };
  }
  const b = top((s) => e1rm(s.weightKg, strengthReps(s), model.settings.e1rmFormula) || s.weightKg);
  return {
    best: b.weightKg
      ? `${f.number(toUnit(b.weightKg, model.settings.unit))} ${model.settings.unit} × ${repsText(b)}`
      : t("share.reps", { reps: repsText(b) }),
    sub,
  };
}

/** Exercises with a new record in this workout. */
export const workoutRecordIds = (model: Model, workoutId: string) =>
  new Set(model.index.prEvents.filter((p) => p.workoutId === workoutId).map((p) => p.exerciseId));
