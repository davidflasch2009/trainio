import type { Json, JsonObject } from "./json.ts";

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
