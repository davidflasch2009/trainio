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
