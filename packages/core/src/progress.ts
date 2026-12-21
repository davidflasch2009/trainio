import { workoutScore, type Index, type Row, type StrengthSession } from "./analytics.ts";
import { dayNumber, isoDate } from "./dates.ts";
import type { Json, JsonObject } from "./json.ts";

/* ---------- Period: the range every progress view looks at ---------- */

export const periods = ["4w", "3m", "6m", "1y", "all", "custom"] as const;
export type Period = (typeof periods)[number];
const periodDays: Partial<Record<string, number>> = { "4w": 28, "3m": 91, "6m": 182, "1y": 365 };

export const phaseTypes = ["bulk", "cut", "maintain", "other"] as const;
export type PhaseType = (typeof phaseTypes)[number];
export const phaseColors: Record<PhaseType, string> = {
  bulk: "#22c55e",
  cut: "#f97316",
  maintain: "#3b82f6",
  other: "#a855f7",
};
/** A named stretch of time (bulk, cut …), stored in the settings as `phases`. */
export type Phase = {
  id: string;
  name: string;
  type: PhaseType;
  from: string;
  to: string;
  rateMin: number | null;
  rateMax: number | null;
};

const iso = (value: Json | undefined) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
const num = (value: Json | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** The phases, newest start first. */
export function phasesOf(settings: JsonObject) {
  const list = Array.isArray(settings.phases) ? settings.phases : [];
  return list
    .flatMap((p): Phase[] => {
      if (typeof p !== "object" || p === null || Array.isArray(p)) return [];
      const from = iso(p.from);
      if (typeof p.id !== "string" || !from) return [];
      return [
        {
          id: p.id,
          name: typeof p.name === "string" ? p.name : "",
          type: phaseTypes.find((x) => x === p.type) ?? "other",
          from,
          to: iso(p.to),
          rateMin: num(p.rateMin),
          rateMax: num(p.rateMax),
        },
      ];
    })
    .sort((a, b) => b.from.localeCompare(a.from));
}

/** The period shown until one is chosen: the setting `progPeriod` (a deleted phase: everything), else 3 months. */
export function startPeriod(settings: JsonObject, phases: readonly Phase[]) {
  const v = typeof settings.progPeriod === "string" ? settings.progPeriod : "last";
  if (v.startsWith("ph:")) return phases.some((p) => p.id === v.slice(3)) ? v : "all";
  return periods.some((k) => k === v && k !== "custom") ? v : "3m";
}

export type Range = {
  from: number;
  to: number;
  len: number;
  all: boolean;
  custom: boolean;
  phase: Phase | null;
};

/** The range of a chosen period: a preset, a phase ("ph:<id>"), a custom range, else everything. */
export function rangeOf(
  period: string,
  custom: { from: string; to: string },
  phases: readonly Phase[],
  rows: readonly Row[],
  today: number,
): Range {
  const base = { all: false, custom: false, phase: null };
  const days = periodDays[period];
  if (days) return { ...base, from: today - days + 1, to: today, len: days };
  const phase = period.startsWith("ph:") ? phases.find((p) => p.id === period.slice(3)) : undefined;
  if (phase) {
    const a = dayNumber(phase.from);
    const b = Math.max(a, Math.min(today, phase.to ? dayNumber(phase.to) : today));
    return { ...base, from: a, to: b, len: b - a + 1, phase };
  }
  if (period === "custom" && iso(custom.from) && iso(custom.to)) {
    const a = dayNumber(custom.from);
    const b = dayNumber(custom.to);
    return {
      ...base,
      from: Math.min(a, b),
      to: Math.max(a, b),
      len: Math.abs(b - a) + 1,
      custom: true,
    };
  }
  const first = rows[0] ? Math.min(rows[0].day, today) : today - 27;
  return { ...base, from: first, to: today, len: today - first + 1, all: true };
}

/** The same length right before, to compare with; none for everything. */
export const previousRange = (r: Range): Range | null =>
  r.all ? null : { ...r, from: r.from - r.len, to: r.from - 1 };

export const rowsIn = (rows: readonly Row[], r: Range | null) =>
  r ? rows.filter((w) => w.day >= r.from && w.day <= r.to) : [];

/** Workouts, sets, volume and records between two days. */
export function statsBetween(index: Index, from: number, to: number) {
  const rows = index.rows.filter((r) => r.day >= from && r.day <= to);
  return {
    workouts: rows.length,
    sets: rows.reduce((s, r) => s + r.sets, 0),
    volume: rows.reduce((s, r) => s + r.volume, 0),
    prs: index.prEvents.filter((p) => p.day >= from && p.day <= to).length,
  };
}

const strengthOf = (index: Index, id: string) =>
  (index.sessions.get(id) ?? []).filter((s): s is StrengthSession => s.kind === "strength");
const maxBest = (list: readonly StrengthSession[]) =>
  list.reduce((m, s) => Math.max(m, s.best), Number.NEGATIVE_INFINITY);

/** The weighted exercise closest to a new record, trained lately, and a set to try (≈ +1.5 % e1RM at 3 reps). */
export function nextPrAttempt(
  index: Index,
  weighted: (exerciseId: string) => boolean,
  today: number,
  stepKg: number,
) {
  let best: { exerciseId: string; pr: number; score: number } | null = null;
  for (const id of index.sessions.keys()) {
    const ss = strengthOf(index, id);
    const last = ss.at(-1);
    if (ss.length < 3 || !last || !weighted(id)) continue;
    const pr = maxBest(ss);
    const days = today - last.day;
    if (!(pr > 0) || days < 1 || days > 120) continue;
    const recent = maxBest(ss.filter((s) => s.day > last.day - 28));
    const score = ((recent / pr) ** 5 * (Math.min(days, 21) + 2)) / 23;
    if (!best || score > best.score) best = { exerciseId: id, pr, score };
  }
  if (!best) return null;
  const reps = 3;
  const weight = Math.ceil((best.pr * 1.015) / (1 + reps / 30) / stepKg) * stepKg;
  return { exerciseId: best.exerciseId, reps, weight };
}

/** Heat level 1–4 of a day's volume against the quartiles of all training days given. */
export function heatLevels(volumes: readonly number[]) {
  const sorted = volumes.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  return (v: number) => (!v || v <= q1 ? 1 : v <= q2 ? 2 : v <= q3 ? 3 : 4);
}

export type Light = "green" | "yellow" | "red";
/** Best e1RM of the last 4 weeks against the 4 before: better, the same, or over 3 % worse. Worst first. */
export function trafficLights(
  index: Index,
  weighted: (exerciseId: string) => boolean,
  today: number,
) {
  const order: Light[] = ["red", "yellow", "green"];
  return [...index.sessions.keys()]
    .flatMap((id) => {
      const ss = strengthOf(index, id);
      const last = ss.at(-1);
      if (!weighted(id) || ss.length < 3 || !last || today - last.day > 56) return [];
      const recent = ss.filter((s) => s.day > today - 28);
      const before = ss.filter((s) => s.day <= today - 28);
      const prior = before.filter((s) => s.day > today - 56);
      const recentMax = recent.length ? maxBest(recent) : 0;
      const priorMax = prior.length ? maxBest(prior) : maxBest(before);
      const pr = index.prEvents.some((p) => p.exerciseId === id && p.day > today - 28);
      const light: Light =
        pr || (recentMax && priorMax && recentMax > priorMax * 1.01)
          ? "green"
          : recentMax && priorMax && recentMax < priorMax * 0.97
            ? "red"
            : "yellow";
      return [{ exerciseId: id, light, recentMax, priorMax, sessions: ss.length }];
    })
    .sort((a, b) => order.indexOf(a.light) - order.indexOf(b.light) || b.sessions - a.sessions)
    .slice(0, 12);
}

/** The exercise with the most sessions in these workouts, and how many. */
export function favourite(rows: readonly Row[]) {
  const counts = new Map<string, number>();
  for (const r of rows) for (const id of r.exercises) counts.set(id, (counts.get(id) ?? 0) + 1);
  let top: [string, number] | null = null;
  for (const entry of counts) if (!top || entry[1] > top[1]) top = entry;
  return top;
}

const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);

/** Sets of push, pull, legs and everything else over the last 4 weeks. */
export function pplSplit(rows: readonly Row[], today: number) {
  const recent = rows.filter((r) => r.day > today - 28);
  const cat = (k: string) => sum(recent.map((r) => r.categories[k] ?? 0));
  return [cat("Push"), cat("Pull"), cat("Legs"), cat("Core") + cat("Cardio") + cat("Full Body")];
}

/** How many exercises set a record in the last 4 weeks. */
export const activePrs = (index: Index, today: number) =>
  new Set(index.prEvents.filter((p) => p.day > today - 28).map((p) => p.exerciseId)).size;

/** The last 7 days up to today: their workouts, volume and heat 0–4 against the busiest day of
 *  the last 90. */
export function lastDays(rows: readonly Row[], today: number) {
  const busiest = Math.max(1, ...rows.filter((r) => r.day > today - 90).map((r) => r.volume));
  return Array.from({ length: 7 }, (_, i) => {
    const day = today - 6 + i;
    const list = rows.filter((r) => r.day === day);
    const volume = sum(list.map((r) => r.volume));
    return {
      day,
      rows: list,
      volume,
      level: list.length ? Math.max(1, Math.ceil((volume / busiest) * 4)) : 0,
    };
  });
}

/** Workout lengths in minutes, from under 30 to over 120. */
export const durationBins = [
  [0, 30, "< 30"],
  [30, 45, "30–45"],
  [45, 60, "45–60"],
  [60, 75, "60–75"],
  [75, 90, "75–90"],
  [90, 120, "90–120"],
  [120, 1e9, "120+"],
] as const;

/** The measured lengths of these workouts in minutes and how many fall in each bin. */
export function durationsOf(rows: readonly Row[]) {
  const minutes = rows
    .filter((w) => w.durationSec > 60 && !w.estimatedDuration)
    .map((w) => w.durationSec / 60);
  return {
    minutes,
    bins: durationBins.map(([lo, hi]) => minutes.filter((d) => d >= lo && d < hi).length),
  };
}

/** Records per month over the 12 months up to `now`'s, oldest first. */
export function prsPerMonth(index: Index, now: Date) {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const key = isoDate(d).slice(0, 7);
    return {
      month: d.getMonth(),
      count: index.prEvents.filter((p) => p.date.startsWith(key)).length,
    };
  });
}

/** The workout that moved the most. */
export const recordWorkout = (rows: readonly Row[]) =>
  rows.reduce<Row | null>((a, r) => (!a || r.volume > a.volume ? r : a), null);

/** These workouts with their score, the ones without one left out. */
export const scoredRows = (index: Index, rows: readonly Row[]) =>
  rows.flatMap((x) => {
    const s = workoutScore(index, x.id);
    return s ? [{ x, s }] : [];
  });

/* ---------- Milestones ---------- */

export const tierColors = ["#cd7f32", "#b8c0cc", "#f5c542", "#6ee7d8", "#a78bfa"] as const;
/** Big 3 lifts by their exercise ids, as legacy matches them. */
export const big3 = [
  ["ex_bankdruecken"],
  ["ex_kniebeuge", "ex_kniebeuge_lowbar"],
  ["ex_kreuzheben", "ex_sumo_kreuzheben"],
] as const;

/** Tiers reached of a value against its thresholds, and the progress to the next one. */
export function tierOf(value: number, thresholds: readonly number[]) {
  const n = thresholds.filter((x) => value >= x).length;
  const next = thresholds[n];
  const prev = n ? (thresholds[n - 1] ?? 0) : 0;
  const share = next === undefined ? 1 : Math.min(1, Math.max(0, (value - prev) / (next - prev)));
  return { n, next: next ?? null, share };
}

/** Mean over a time window (days): smooths alternating training days. */
export const timeAvg = (points: readonly { x: number; y: number }[], days = 21) =>
  points.map((p) => {
    const w = points.filter((q) => q.x <= p.x && q.x > p.x - days);
    return { x: p.x, y: Math.round((w.reduce((s, q) => s + q.y, 0) / w.length) * 100) / 100 };
  });
