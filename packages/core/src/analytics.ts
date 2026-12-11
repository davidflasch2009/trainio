import { dayNumber, weekStartOf, type WeekStart } from "./dates.ts";
import type { Category } from "./exercises.ts";
import type { Workout } from "./workouts.ts";

export const e1rmFormulas = ["epley", "brzycki", "avg"] as const;
export type E1rmFormula = (typeof e1rmFormulas)[number];

export const e1rm = (weight: number, reps: number, formula: E1rmFormula) => {
  if (!(weight > 0 && reps >= 1)) return 0;
  const epley = weight * (1 + reps / 30);
  const brzycki = reps < 36 ? (weight * 36) / (37 - reps) : epley;
  return formula === "brzycki" ? brzycki : formula === "avg" ? (epley + brzycki) / 2 : epley;
};

/** The reps the formula expects at `percent` of the 1RM: e1rm solved for the reps. */
export const repsAtPercent = (percent: number, formula: E1rmFormula) => {
  if (percent >= 100) return 1;
  const epley = 30 * (100 / percent - 1);
  const brzycki = 37 - (36 * percent) / 100;
  const reps = formula === "brzycki" ? brzycki : formula === "avg" ? (epley + brzycki) / 2 : epley;
  return Math.max(1, Math.round(reps));
};

export type ExerciseMeta = { category: Category; muscleGroups: readonly string[]; cardio: boolean };

export type SetItem = {
  reps: number;
  weight: number;
  rpe: number | null;
  seconds: number;
  fix: boolean;
  sides?: [left: number, right: number];
  secondsSides?: [left: number, right: number];
};

export type StrengthSession = {
  kind: "strength";
  workoutId: string;
  date: string;
  day: number;
  best: number;
  bestSet: { weight: number; reps: number } | null;
  maxWeight: number;
  repsAtMax: number;
  volume: number;
  sets: number;
  reps: number;
  seconds: number;
  list: SetItem[];
  volumeNoFix: number;
  setsNoFix: number;
  fix: { note: string } | null;
};

export type CardioSession = {
  kind: "cardio";
  workoutId: string;
  date: string;
  day: number;
  seconds: number;
  km: number;
  kmh: number;
  level: number;
  sets: number;
  list: { seconds: number; km: number; level: number | null }[];
};

export type Session = StrengthSession | CardioSession;

export type Row = {
  id: string;
  date: string;
  day: number;
  name: string;
  planDayName: string | null;
  planId: string | null;
  startedAt: number;
  durationSec: number;
  estimatedDuration: boolean;
  imported: boolean;
  bodyWeightKg: number | null;
  volume: number;
  sets: number;
  reps: number;
  rpeSum: number;
  rpeCount: number;
  rpeVolume: number;
  planned: number;
  done: number;
  cardioSec: number;
  cardioKm: number;
  cardioBy: Record<string, { seconds: number; km: number }>;
  cardioOnly: boolean;
  muscles: Record<string, number>;
  primary: Record<string, number>;
  secondary: Record<string, number>;
  categories: Record<string, number>;
  repBins: [number, number, number, number];
  restAvg: number | null;
  avgRpe: number | null;
  exercises: string[];
  exerciseVolume: Record<string, number>;
  exerciseSets: Record<string, number>;
  exerciseWeightedSets: Record<string, number>;
  exerciseReps: Record<string, number>;
};

export type PrEvent = {
  exerciseId: string;
  workoutId: string;
  date: string;
  day: number;
  e1rm: number;
  weight: number;
  reps: number;
  previous: number;
};

export type Index = {
  rows: Row[];
  sessions: Map<string, Session[]>;
  prEvents: PrEvent[];
};

const add = (record: Record<string, number>, key: string, value: number) => {
  record[key] = (record[key] ?? 0) + value;
};

const push = <T>(map: Map<string, T[]>, key: string, value: T) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

export const kmhValid = (km: number, seconds: number) =>
  km >= 0.1 && seconds >= 60 && km / (seconds / 3600) < 80;

export function buildIndex(
  workouts: readonly Workout[],
  meta: ReadonlyMap<string, ExerciseMeta>,
  formula: E1rmFormula,
): Index {
  const sorted = workouts
    .slice()
    .sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startedAt || 0) - (b.startedAt || 0),
    );
  const rows: Row[] = [];
  const sessions = new Map<string, Session[]>();
  const prEvents: PrEvent[] = [];
  const runBest = new Map<string, number>();

  for (const w of sorted) {
    const day = dayNumber(w.date);
    const row: Row = {
      id: w.id,
      date: w.date,
      day,
      name: w.name,
      planDayName: w.planDayName,
      planId: w.planId,
      startedAt: w.startedAt,
      durationSec: w.durationSec,
      estimatedDuration: w.estimatedDuration,
      imported: w.imported,
      bodyWeightKg: w.bodyWeightKg,
      volume: 0,
      sets: 0,
      reps: 0,
      rpeSum: 0,
      rpeCount: 0,
      rpeVolume: 0,
      planned: 0,
      done: 0,
      cardioSec: 0,
      cardioKm: 0,
      cardioBy: {},
      cardioOnly: false,
      muscles: {},
      primary: {},
      secondary: {},
      categories: {},
      repBins: [0, 0, 0, 0],
      restAvg: null,
      avgRpe: null,
      exercises: [],
      exerciseVolume: {},
      exerciseSets: {},
      exerciseWeightedSets: {},
      exerciseReps: {},
    };
    const times: number[] = [];

    for (const entry of w.entries) {
      const exId = entry.exerciseId;
      const info = meta.get(exId);

      if (info?.cardio) {
        let seconds = 0;
        let km = 0;
        let timedSeconds = 0;
        let level = 0;
        const list: CardioSession["list"] = [];
        for (const s of entry.sets) {
          if (!s.done) continue;
          const sec = s.durationSec ?? 0;
          const dist = s.distKm ?? 0;
          if (!sec && !dist) continue;
          seconds += sec;
          km += dist;
          if (sec && dist) timedSeconds += sec;
          if ((s.level ?? 0) > level) level = s.level ?? 0;
          if (s.doneAt) times.push(s.doneAt);
          list.push({ seconds: sec, km: dist, level: s.level ?? null });
        }
        if (!list.length) continue;
        row.cardioSec += seconds;
        row.cardioKm += km;
        const by = (row.cardioBy[exId] ??= { seconds: 0, km: 0 });
        by.seconds += seconds;
        by.km += km;
        const timedKm = list.filter((x) => x.km && x.seconds).reduce((a, x) => a + x.km, 0);
        push(sessions, exId, {
          kind: "cardio",
          workoutId: w.id,
          date: w.date,
          day,
          seconds,
          km,
          kmh: timedSeconds ? timedKm / (timedSeconds / 3600) : 0,
          level,
          sets: list.length,
          list,
        });
        continue;
      }

      let best = 0;
      let bestSet: StrengthSession["bestSet"] = null;
      let maxWeight = 0;
      let repsAtMax = 0;
      let volume = 0;
      let volumeNoFix = 0;
      let setsNoFix = 0;
      let count = 0;
      let weighted = 0;
      let reps = 0;
      let seconds = 0;
      const list: SetItem[] = [];

      for (const s of entry.sets) {
        if (s.warmup) continue;
        row.planned++;
        if (!s.done) continue;
        row.done++;
        const sided = s.repsR !== undefined || s.durationSecR !== undefined;
        const left = s.reps;
        const right = s.repsR ?? left;
        const secLeft = s.durationSec ?? 0;
        const secRight = s.durationSecR ?? secLeft;
        const r = sided ? Math.min(left, right) : left;
        const repsTotal = sided ? left + right : left;
        const weight = s.weightKg;
        count++;
        reps += repsTotal;
        seconds += sided ? secLeft + secRight : secLeft;
        const v = repsTotal * weight;
        volume += v;
        if (!s.fix) {
          volumeNoFix += v;
          setsNoFix++;
        }
        if (s.rpe) {
          row.rpeSum += s.rpe;
          row.rpeCount++;
          row.rpeVolume += (v * s.rpe) / 10;
        }
        if (s.doneAt) times.push(s.doneAt);
        const e = s.fix ? 0 : e1rm(weight, r, formula);
        if (e > best) {
          best = e;
          bestSet = { weight, reps: r };
        }
        if (r >= 1 && !s.fix) {
          if (weight > maxWeight) {
            maxWeight = weight;
            repsAtMax = r;
          } else if (weight === maxWeight && r > repsAtMax) repsAtMax = r;
        }
        if (r > 0) row.repBins[r <= 5 ? 0 : r <= 10 ? 1 : r <= 15 ? 2 : 3]++;
        const setWeight = s.rpe && s.rpe <= 5 ? 0.5 : 1;
        weighted += setWeight;
        (info?.muscleGroups ?? []).forEach((m, i) => {
          add(row.muscles, m, 1);
          add(i ? row.secondary : row.primary, m, setWeight);
        });
        add(row.categories, info?.category ?? "Full Body", 1);
        const item: SetItem = {
          reps: r,
          weight,
          rpe: s.rpe,
          seconds: sided ? Math.min(secLeft, secRight) : secLeft,
          fix: s.fix,
        };
        if (sided) {
          item.sides = [left, right];
          item.secondsSides = [secLeft, secRight];
        }
        list.push(item);
      }
      if (!count) continue;
      row.sets += count;
      row.reps += reps;
      row.volume += volume;
      add(row.exerciseVolume, exId, volume);
      add(row.exerciseSets, exId, count);
      add(row.exerciseWeightedSets, exId, weighted);
      add(row.exerciseReps, exId, reps);
      if (!row.exercises.includes(exId)) row.exercises.push(exId);
      if (entry.formFix) runBest.delete(exId);
      push(sessions, exId, {
        kind: "strength",
        workoutId: w.id,
        date: w.date,
        day,
        best,
        bestSet,
        maxWeight,
        repsAtMax,
        volume,
        sets: count,
        reps,
        seconds,
        list,
        volumeNoFix,
        setsNoFix,
        fix: entry.formFix,
      });
      const before = runBest.get(exId);
      if (best > 0 && bestSet) {
        if (before === undefined) runBest.set(exId, best);
        else if (best > before + 1e-9) {
          prEvents.push({
            exerciseId: exId,
            workoutId: w.id,
            date: w.date,
            day,
            e1rm: best,
            weight: bestSet.weight,
            reps: bestSet.reps,
            previous: before,
          });
          runBest.set(exId, best);
        }
      }
    }

    times.sort((a, b) => a - b);
    const gaps = times
      .slice(1)
      .map((t, i) => (t - (times[i] ?? t)) / 1000)
      .filter((g) => g >= 15 && g <= 600);
    if (gaps.length) row.restAvg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    row.avgRpe = row.rpeCount ? row.rpeSum / row.rpeCount : null;
    row.cardioOnly = !row.done && (row.cardioSec > 0 || row.cardioKm > 0);
    rows.push(row);
  }
  return { rows, sessions, prEvents };
}

export const scoreWeights = { progress: 45, done: 35, effort: 20 } as const;

const progressShare = (change: number) =>
  change >= 0.025
    ? 1
    : change >= 0.005
      ? 0.85
      : change >= -0.005
        ? 0.6
        : change >= -0.03
          ? 0.35
          : change >= -0.08
            ? 0.15
            : 0;

const effortShare = (rpe: number) =>
  rpe >= 7 && rpe <= 9
    ? 1
    : rpe < 7
      ? Math.max(0, 1 - (7 - rpe) * 0.35)
      : Math.max(0, 1 - (rpe - 9) * 0.3);

export const hasScore = (row: Row) => row.planned > 0 && !row.cardioOnly;

export type Score = {
  score: number;
  parts: { progress: number | null; done: number; effort: number | null };
  prs: number;
  bonus: number;
  scaled: boolean;
};

const change = (a: number, b: number) => (b > 0 && a > 0 ? a / b - 1 : null);

export function workoutScore(index: Index, workoutId: string): Score | null {
  const row = index.rows.find((r) => r.id === workoutId);
  if (!row || !hasScore(row)) return null;
  let weightSum = 0;
  let shareSum = 0;
  const rpes: number[] = [];
  for (const exId of row.exercises) {
    const list = strengthSessions(index, exId);
    const i = list.findIndex((s) => s.workoutId === workoutId);
    const current = list[i];
    if (!current) continue;
    for (const item of current.list) if (item.rpe) rpes.push(item.rpe);
    const weight = current.sets || 1;
    if (current.fix || current.setsNoFix === 0) {
      weightSum += weight;
      shareSum += progressShare(0) * weight;
      continue;
    }
    const previous = list
      .slice(0, i)
      .reverse()
      .find((s) => s.workoutId !== workoutId);
    if (!previous) continue;
    const withFix = current.setsNoFix < current.sets || previous.setsNoFix < previous.sets;
    const volumeChange = withFix
      ? change(
          current.volumeNoFix / current.setsNoFix,
          previous.setsNoFix ? previous.volumeNoFix / previous.setsNoFix : 0,
        )
      : change(current.volume, previous.volume);
    let changes = [change(current.best, previous.best), volumeChange].filter((c) => c !== null);
    if (!changes.length)
      changes = [
        change(current.reps, previous.reps),
        change(current.seconds, previous.seconds),
      ].filter((c) => c !== null);
    const [first, second] = changes;
    if (first === undefined) continue;
    let share = progressShare(second === undefined ? first : 0.6 * first + 0.4 * second);
    if (second !== undefined && first >= 0.005) share = Math.max(share, 0.6);
    weightSum += weight;
    shareSum += share * weight;
  }
  const parts = {
    progress: weightSum ? shareSum / weightSum : null,
    done: row.done / row.planned,
    effort: rpes.length ? rpes.reduce((a, r) => a + effortShare(r), 0) / rpes.length : null,
  };
  let got = 0;
  let max = 0;
  for (const key of ["progress", "done", "effort"] as const) {
    const part = parts[key];
    if (part === null) continue;
    got += part * scoreWeights[key];
    max += scoreWeights[key];
  }
  const prs = index.prEvents.filter((p) => p.workoutId === workoutId).length;
  const bonus = Math.min(9, prs * 3);
  return {
    score: Math.min(100, Math.round((got / max) * 100 + bonus)),
    parts,
    prs,
    bonus,
    scaled: max < 100,
  };
}

export function streak(rows: readonly Row[], today: number, start: WeekStart) {
  const strength = rows.filter((r) => !r.cardioOnly);
  const weeks = new Set(strength.map((r) => weekStartOf(r.day, start)));
  const thisWeek = weekStartOf(today, start);
  let current = 0;
  for (let w = weeks.has(thisWeek) ? thisWeek : thisWeek - 7; weeks.has(w); w -= 7) current++;
  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const w of [...weeks].sort((a, b) => a - b)) {
    run = previous !== null && w - previous === 7 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = w;
  }
  const inWeek = strength.filter((r) => r.day >= thisWeek);
  return { current, best, thisWeek: inWeek.length, days: new Set(inWeek.map((r) => r.day)) };
}

export function weekVolume(rows: readonly Row[], today: number, start: WeekStart) {
  const week = weekStartOf(today, start);
  const between = (from: number, to: number) =>
    rows.filter((r) => r.day >= from && r.day <= to).reduce((sum, r) => sum + r.volume, 0);
  const end = rows.some((r) => r.day === today) ? today : today - 1;
  return { volume: between(week, today), before: between(week - 7, week - 7 + (end - week)) };
}

export const strengthSessions = (index: Index, exerciseId: string) =>
  (index.sessions.get(exerciseId) ?? []).filter((s): s is StrengthSession => s.kind === "strength");
