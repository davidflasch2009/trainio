import type { Json, JsonObject } from "./json.ts";
import { parseNumber } from "./units.ts";

/** Settings written by hand may hold numbers as text. */
const whole = (value: Json | undefined) =>
  typeof value === "number"
    ? Math.trunc(value)
    : Number.parseInt(typeof value === "string" ? value : "", 10);

export const efforts = ["easy", "mod", "hard"] as const;
export type Effort = (typeof efforts)[number];

/** Heart-rate zones as shares of the heart-rate reserve (Karvonen), or of the maximum without a resting pulse. */
const zoneShares = [0.5, 0.6, 0.7, 0.8, 0.9, 1] as const;

/** Maximum pulse: entered, else estimated from the age (Tanaka: 208 − 0.7 × age). */
export function maxHeartRate(settings: JsonObject, year: number) {
  const entered = whole(settings.hrMax);
  if (entered >= 120 && entered <= 230) return { bpm: entered, estimated: false };
  const born = whole(settings.birthYear);
  const age = year - born;
  return born > 1900 && age >= 8 && age <= 100
    ? { bpm: Math.round(208 - 0.7 * age), estimated: true }
    : null;
}

/** Average resting pulse of the 7 days up to `day`, smoothing day-to-day swings. */
export function restingAt(rates: readonly { day: number; bpm: number }[], day: number) {
  const week = rates.filter((r) => r.day <= day && r.day > day - 7);
  return week.length ? week.reduce((t, r) => t + r.bpm, 0) / week.length : null;
}

/** Upper bounds of zones 1–5 in beats per minute. */
export function zoneBounds(max: number, resting: number | null) {
  const rest = resting === null ? null : Math.round(resting);
  return zoneShares.slice(1).map((p) => Math.round(rest ? rest + (max - rest) * p : max * p));
}

export const zoneOf = (bpm: number, bounds: readonly number[]) => {
  const i = bounds.findIndex((hi) => bpm < hi);
  return i < 0 ? bounds.length : i + 1;
};

/* ---------- Interval timer ---------- */

/** Seconds per phase and the number of hard rounds; 0 leaves a phase out. */
export type HiitConfig = { warm: number; work: number; rest: number; rounds: number; cool: number };
export const hiitKeys = ["warm", "work", "rest", "rounds", "cool"] as const;
export const hiitPresets = [
  { key: "4x4", warm: 600, work: 240, rest: 180, rounds: 4, cool: 300 },
  { key: "8x1", warm: 600, work: 60, rest: 60, rounds: 8, cool: 300 },
  { key: "30-30", warm: 600, work: 30, rest: 30, rounds: 10, cool: 300 },
] as const;

/** The last config started, over the first preset. */
export function hiitConfigOf(stored: Json | undefined): HiitConfig {
  const o = typeof stored === "object" && stored !== null && !Array.isArray(stored) ? stored : {};
  const [first] = hiitPresets;
  const pick = (k: (typeof hiitKeys)[number]) => {
    const n = whole(o[k]);
    return Number.isFinite(n) && n >= 0 ? n : first[k];
  };
  return {
    warm: pick("warm"),
    work: pick("work"),
    rest: pick("rest"),
    rounds: pick("rounds"),
    cool: pick("cool"),
  };
}

/** A running interval timer of a cardio entry; the time paused so far is left out. */
export type HiitRun = {
  uid: string;
  cfg: HiitConfig;
  startedAt: number;
  pausedMs: number;
  pausedAt: number | null;
};

type Phase = { key: "warm" | "work" | "rest" | "cool"; len: number; round: number | null };

export function hiitPhases(cfg: HiitConfig) {
  const phases: Phase[] = [];
  if (cfg.warm) phases.push({ key: "warm", len: cfg.warm, round: null });
  for (let r = 1; r <= cfg.rounds; r++) {
    phases.push({ key: "work", len: cfg.work, round: r });
    if (r < cfg.rounds && cfg.rest) phases.push({ key: "rest", len: cfg.rest, round: r });
  }
  if (cfg.cool) phases.push({ key: "cool", len: cfg.cool, round: null });
  return phases;
}

export const hiitTotal = (cfg: HiitConfig) => hiitPhases(cfg).reduce((t, p) => t + p.len, 0);

/** Where the timer stands at `now`: the phase, its index and seconds left, or done. */
export function hiitState(run: HiitRun, now: number) {
  const phases = hiitPhases(run.cfg);
  const total = phases.reduce((t, p) => t + p.len, 0);
  const elapsed = ((run.pausedAt ?? now) - run.startedAt - run.pausedMs) / 1000;
  let t = elapsed;
  for (const [i, cur] of phases.entries()) {
    if (t < cur.len)
      return { done: false as const, i, phases, cur, left: cur.len - t, elapsed, total };
    t -= cur.len;
  }
  return { done: true as const, phases, elapsed: total, total };
}

/** Hard rounds done by `now`; a hard phase counts once half of it is behind. */
export function hiitRounds(run: HiitRun, now: number) {
  const st = hiitState(run, now);
  if (st.done) return run.cfg.rounds;
  const before = st.phases.slice(0, st.i).filter((p) => p.key === "work").length;
  return before + (st.cur.key === "work" && st.left < st.cur.len / 2 ? 1 : 0);
}

/** "4 min", "30 s", "1:30 min". */
export const intervalLength = (s: number) =>
  s % 60 === 0
    ? `${s / 60} min`
    : s < 60
      ? `${s} s`
      : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`;

/* ---------- Resting pulse, VO2max and the heart plan ---------- */

/** Age from the stored birth year, when plausible. */
export function ageOf(settings: JsonObject, year: number) {
  const born = whole(settings.birthYear);
  const age = year - born;
  return born > 1900 && age >= 8 && age <= 100 ? age : null;
}

type Rate = { day: number; bpm: number };

/** The last resting pulse, its 7-day average and whether it was measured today. */
export function restingNow(rates: readonly Rate[], today: number) {
  const last = rates.at(-1);
  if (!last) return null;
  return { last, base: restingAt(rates, last.day) ?? last.bpm, today: last.day === today };
}

/** Zones 1–5 with their lower and upper bound. */
export function zonesOf(max: number, resting: number | null) {
  const rest = resting === null ? null : Math.round(resting);
  const at = (p: number) => Math.round(rest ? rest + (max - rest) * p : max * p);
  return zoneShares
    .slice(0, 5)
    .map((p, i) => ({ i: i + 1, lo: at(p), hi: at(zoneShares[i + 1] ?? 1) }));
}

/** Pulse to effort: up to zone 2 easy, zone 3 moderate, from zone 4 hard. */
export const effortOfPulse = (
  bpm: number | null,
  bounds: readonly number[] | null,
): Effort | null => {
  if (!bpm || bpm <= 0 || !bounds) return null;
  const n = zoneOf(bpm, bounds);
  return n <= 2 ? "easy" : n === 3 ? "mod" : "hard";
};

/** VO2max estimate after Uth et al. (2004): 15.3 × max pulse ÷ resting pulse. */
export const vo2Estimate = (max: number, resting: number) =>
  Math.round(((15.3 * max) / resting) * 10) / 10;

/** Lower bounds from "low" to "excellent" per age group (up to … years), Shvartz & Reibold (1990). */
const vo2Norms: Record<"m" | "f", readonly (readonly [number, readonly number[]])[]> = {
  m: [
    [24, [32, 38, 44, 51, 57, 63]],
    [29, [31, 36, 43, 49, 54, 60]],
    [34, [29, 35, 41, 46, 52, 57]],
    [39, [28, 33, 39, 44, 49, 55]],
    [44, [26, 32, 36, 42, 47, 52]],
    [49, [25, 30, 35, 40, 44, 49]],
    [54, [24, 28, 33, 37, 42, 47]],
    [59, [22, 27, 31, 35, 40, 44]],
    [200, [21, 25, 29, 33, 37, 41]],
  ],
  f: [
    [24, [27, 32, 37, 42, 47, 52]],
    [29, [26, 31, 36, 41, 45, 50]],
    [34, [25, 30, 34, 38, 43, 47]],
    [39, [24, 28, 32, 36, 41, 45]],
    [44, [22, 26, 30, 34, 38, 42]],
    [49, [21, 24, 28, 32, 36, 39]],
    [54, [19, 23, 26, 30, 33, 37]],
    [59, [18, 21, 24, 28, 31, 34]],
    [200, [16, 19, 22, 25, 28, 31]],
  ],
};
/** The VO2max class 0 (very low) to 6 (excellent) for age and sex. */
export function vo2Class(v: number, age: number | null, sex: Json | undefined) {
  if (!age || !(v > 0)) return null;
  const rows = vo2Norms[sex === "f" ? "f" : "m"];
  const row = (rows.find((r) => age <= r[0]) ?? rows.at(-1))?.[1] ?? [];
  let i = 0;
  while (i < row.length && v >= (row[i] ?? Number.POSITIVE_INFINITY)) i++;
  return i;
}

/** The weekly heart goal, stored in the settings as `heartPlan`. */
export type HeartPlan = {
  sessions: number;
  hard: number;
  z2: number;
  rhrGoal: number | null;
  vo2Goal: number | null;
};
const numberOr = (v: Json | undefined, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const goalOf = (v: Json | undefined) => (typeof v === "number" && v > 0 ? v : null);
export function heartPlanOf(settings: JsonObject): HeartPlan | null {
  const p = settings.heartPlan;
  if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
  return {
    sessions: numberOr(p.sessions, 3),
    hard: numberOr(p.hard, 1),
    z2: numberOr(p.z2, 90),
    rhrGoal: goalOf(p.rhrGoal),
    vo2Goal: goalOf(p.vo2Goal),
  };
}

export const heartPlanLimits = { sessions: [1, 14], hard: [0, 7], z2: [0, 900] } as const;
export const heartPlanStart: HeartPlan = {
  sessions: 3,
  hard: 1,
  z2: 90,
  rhrGoal: null,
  vo2Goal: null,
};

/** − / + on the plan: within the limits, hard sessions never more than sessions. */
export function stepHeartPlan(p: HeartPlan, k: keyof typeof heartPlanLimits, d: number) {
  const [lo, hi] = heartPlanLimits[k];
  const next = { ...p, [k]: Math.min(hi, Math.max(lo, p[k] + d)) };
  if (k === "sessions" && next.hard > next.sessions) next.hard = next.sessions;
  if (k === "hard" && next.hard > next.sessions) next.sessions = next.hard;
  return next;
}

/** The plan as stored, with the typed goals kept only when plausible. */
export function heartPlanFields(p: HeartPlan, rhrText: string, vo2Text: string) {
  const rg = Number.parseInt(rhrText, 10);
  const vg = parseNumber(vo2Text);
  return {
    sessions: p.sessions,
    hard: p.hard,
    z2: p.z2,
    rhrGoal: rg >= 30 && rg <= 120 ? rg : null,
    vo2Goal: vg !== null && vg >= 10 && vg <= 95 ? Math.round(vg * 10) / 10 : null,
  };
}

/** A cardio entry with its done time and effort (stated, else from its pulse, else none). */
export type CardioItem = {
  workoutId: string;
  day: number;
  seconds: number;
  effort: Effort | "none";
};

/** The week of a heart plan: sessions from 10 minutes or hard, hard ones, and easy minutes. */
export function planWeek(items: readonly CardioItem[]) {
  const byWorkout = new Map<string, { seconds: number; hard: boolean }>();
  for (const it of items) {
    const b = byWorkout.get(it.workoutId) ?? { seconds: 0, hard: false };
    byWorkout.set(it.workoutId, {
      seconds: b.seconds + it.seconds,
      hard: b.hard || it.effort === "hard",
    });
  }
  const units = [...byWorkout.values()];
  return {
    sessions: units.filter((b) => b.seconds >= 600 || b.hard).length,
    hard: units.filter((b) => b.hard).length,
    z2: Math.round(
      items.filter((i) => i.effort === "easy").reduce((s, i) => s + i.seconds, 0) / 60,
    ),
  };
}

/** Beats per minute from tap times: the median interval, without double taps and missed beats. */
export function bpmOf(taps: readonly number[]) {
  const gaps = taps.slice(1).map((t, i) => t - (taps[i] ?? t));
  if (gaps.length < 4) return null;
  const median = [...gaps].sort((a, b) => a - b)[gaps.length >> 1] ?? 0;
  const ok = gaps.filter((x) => x > median * 0.7 && x < median * 1.3);
  const mean = ok.length >= 4 ? ok.reduce((s, x) => s + x, 0) / ok.length : median;
  return { bpm: Math.round(60000 / mean), shaky: ok.length < gaps.length * 0.75 };
}

type CardioSource = {
  id: string;
  date: string;
  entries: readonly {
    exerciseId: string;
    effort: Effort | null;
    hr: number | null;
    sets: readonly { done: boolean; warmup: boolean; durationSec?: number | null }[];
  }[];
};

/** Cardio entries between two days with their done seconds and effort. */
export function cardioItems(
  workouts: readonly CardioSource[],
  from: number,
  to: number,
  isCardio: (exerciseId: string) => boolean,
  bounds: readonly number[] | null,
  dayOf: (date: string) => number,
) {
  const out: CardioItem[] = [];
  for (const w of workouts) {
    const day = dayOf(w.date);
    if (day < from || day > to) continue;
    for (const en of w.entries) {
      if (!isCardio(en.exerciseId)) continue;
      const seconds = en.sets
        .filter((s) => s.done && !s.warmup)
        .reduce((t, s) => t + (s.durationSec ?? 0), 0);
      if (seconds)
        out.push({
          workoutId: w.id,
          day,
          seconds,
          effort: en.effort ?? effortOfPulse(en.hr, bounds) ?? "none",
        });
    }
  }
  return out;
}
