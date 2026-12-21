import { hasScore, workoutScore, type Index, type Row } from "./analytics.ts";
import { dayNumber, isoDate, weekStartOf, type WeekStart } from "./dates.ts";
import type { JsonObject } from "./json.ts";
import type { Model } from "./model.ts";
import { feature } from "./settings.ts";
import { plannedDays } from "./templates.ts";

/** The start page tiles in legacy's order, with the feature each needs. */
export const homeTiles = [
  ["streak", ""],
  ["volume", ""],
  ["workouts", ""],
  ["next", ""],
  ["score", "f_score"],
  ["sets", ""],
  ["time", ""],
  ["month", ""],
  ["last", ""],
  ["consistency", ""],
  ["prs", "f_prs"],
  ["lift", ""],
  ["bw", "f_body"],
  ["cardio", ""],
  ["rhr", "f_heart"],
  ["vo2", "f_heart"],
  ["heart", "f_heart"],
] as const;
export type TileKey = (typeof homeTiles)[number][0];
const tileKeys = homeTiles.map(([k]) => k);

/** Is the tile there at all (its feature on)? */
export const tileAvailable = (fields: JsonObject, k: string) => {
  const tile = homeTiles.find(([key]) => key === k);
  return tile !== undefined && (!tile[1] || feature(fields, tile[1]));
};

/** The chosen tiles (`all`, known ones in their order), the ones shown and the ones to add. */
export function tilesOf(chosen: readonly string[], fields: JsonObject) {
  const all = chosen.flatMap((k) => tileKeys.filter((x) => x === k));
  const on = all.filter((k) => tileAvailable(fields, k));
  const off = tileKeys.filter((k) => tileAvailable(fields, k) && !on.includes(k));
  return { all, on, off };
}

/** The chosen tiles with `k` shown or hidden. */
export const toggledTile = (all: readonly TileKey[], k: TileKey) =>
  all.includes(k) ? all.filter((x) => x !== k) : [...all, k];

/** The chosen tiles with `k` swapped with its shown neighbour `d` away; hidden ones keep their
 *  place. Null at either end. */
export function movedTile(all: readonly TileKey[], on: readonly TileKey[], k: TileKey, d: number) {
  const other = on[on.indexOf(k) + d];
  if (on.indexOf(k) + d < 0 || !other) return null;
  return all.map((x) => (x === k ? other : x === other ? k : x));
}

/** A sum over this week up to today, and over last week up to the same weekday (or yesterday's,
 *  before today's workout). */
export function weekPair(
  rows: readonly Row[],
  today: number,
  start: WeekStart,
  key: "sets" | "durationSec" | "cardioSec",
) {
  const week = weekStartOf(today, start);
  const end = rows.some((r) => r.day === today) ? today : today - 1;
  const sum = (a: number, b: number) =>
    rows.filter((r) => r.day >= a && r.day <= b).reduce((s, r) => s + r[key], 0);
  return { now: sum(week, today), before: sum(week - 7, week - 7 + (end - week)) };
}

/** Workouts this month so far and last month, `now` giving the month. */
export function monthCounts(rows: readonly Row[], today: number, now: Date) {
  const m0 = dayNumber(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const p0 = dayNumber(isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  const count = (a: number, b: number) => rows.filter((r) => r.day >= a && r.day <= b).length;
  return { now: count(m0, today), before: count(p0, m0 - 1) };
}

/** Of the last 8 full weeks, how many reached the weekly goal in training days: the active plan's
 *  days, else the weekly goal setting, else 4. */
export function consistency(model: Model, today: number) {
  const { settings, index } = model;
  const goal =
    (model.activePlan ? plannedDays(model.activePlan, model.templateById) : 0) ||
    settings.weeklyGoal ||
    4;
  const week = weekStartOf(today, settings.weekStart);
  let hit = 0;
  for (let i = 1; i <= 8; i++) {
    const w = week - 7 * i;
    const days = index.rows.filter((r) => r.day >= w && r.day <= w + 6 && !r.cardioOnly);
    if (new Set(days.map((r) => r.day)).size >= goal) hit++;
  }
  return { goal, hit };
}

/** The mean score of the last 4 weeks and the last workout's score. */
export function recentScore(index: Index, today: number) {
  const scored = index.rows.filter(hasScore);
  const recent = scored
    .filter((r) => r.day > today - 28)
    .flatMap((r) => workoutScore(index, r.id)?.score ?? []);
  const last = scored.at(-1);
  return {
    mean: recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null,
    last: last ? (workoutScore(index, last.id)?.score ?? 0) : null,
  };
}

/** The latest of these and the latest at least 4 weeks before it. */
export function latestAnd4wBefore<T extends { day: number }>(list: readonly T[]) {
  const last = list.at(-1);
  return { last, old: last ? list.findLast((x) => x.day <= last.day - 28) : undefined };
}

/** An exercise's best e1RM per session, for the strength tile. */
export const liftSessions = (index: Index, exerciseId: string) =>
  (index.sessions.get(exerciseId) ?? []).flatMap((s) =>
    s.kind === "strength" && s.best > 0 ? [s] : [],
  );
