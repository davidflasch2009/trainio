import type { Index, Row, SetItem } from "./analytics.ts";
import { isoWeek, weekStartOf, type WeekStart } from "./dates.ts";
import type { Range } from "./progress.ts";

export type Bins = [number, number, number, number];
/** One workout or session as the volume view counts it. */
export type VolumeItem = {
  day: number;
  volume: number;
  sets: number;
  reps: number;
  bins: Bins;
  name: string;
};

/** Sets by rep range: 1–5, 6–10, 11–15, 16+. */
export function repBins(list: readonly SetItem[]): Bins {
  const b: Bins = [0, 0, 0, 0];
  for (const x of list)
    if (x.reps > 0) b[x.reps <= 5 ? 0 : x.reps <= 10 ? 1 : x.reps <= 15 ? 2 : 3]++;
  return b;
}
const addBins = (a: Bins, b: Bins): Bins => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];

/** The items of a scope: every strength workout, the sessions of one exercise, or for a muscle the
 * workouts with direct sets for it, counting only the exercises it is the main muscle of. */
export function volumeItems(
  index: Index,
  scope: "total" | "exercise" | "muscle",
  exerciseId: string,
  muscle: string,
  primaryOf: (exerciseId: string) => string | undefined,
  name: (exerciseId: string) => string,
): VolumeItem[] {
  if (scope === "exercise")
    return (index.sessions.get(exerciseId) ?? []).flatMap((s) =>
      s.kind === "strength"
        ? [
            {
              day: s.day,
              volume: s.volume,
              sets: s.sets,
              reps: s.reps,
              bins: repBins(s.list),
              name: name(exerciseId),
            },
          ]
        : [],
    );
  if (scope === "muscle") {
    const byWorkout = new Map<string, { volume: number; reps: number; bins: Bins }>();
    for (const [id, sessions] of index.sessions) {
      if (primaryOf(id) !== muscle) continue;
      for (const s of sessions) {
        if (s.kind !== "strength") continue;
        const sum = byWorkout.get(s.workoutId) ?? { volume: 0, reps: 0, bins: [0, 0, 0, 0] };
        byWorkout.set(s.workoutId, {
          volume: sum.volume + s.volume,
          reps: sum.reps + s.reps,
          bins: addBins(sum.bins, repBins(s.list)),
        });
      }
    }
    return index.rows.flatMap((w) => {
      const sets = w.primary[muscle];
      if (!sets) return [];
      const sum = byWorkout.get(w.id) ?? { volume: 0, reps: 0, bins: [0, 0, 0, 0] };
      return [
        { day: w.day, volume: sum.volume, sets, reps: sum.reps, bins: sum.bins, name: w.name },
      ];
    });
  }
  return index.rows
    .filter((w) => !w.cardioOnly)
    .map((w) => ({
      day: w.day,
      volume: w.volume,
      sets: w.sets,
      reps: w.reps,
      bins: w.repBins,
      name: w.name,
    }));
}

/** The week starts that the range touches. */
export function weeksOf(r: Range, start: WeekStart) {
  const out: number[] = [];
  for (let w = weekStartOf(r.from, start); w <= r.to; w += 7) out.push(w);
  return out;
}

/** The mean without the week still running. */
export function meanDone(values: readonly number[], running: number) {
  const done = values.filter((_, i) => i !== running);
  return done.length ? done.reduce((s, v) => s + v, 0) / done.length : Number.NaN;
}

/** Volume summed up by ISO week of one year, 53 values. */
export function cumulative(items: readonly VolumeItem[], year: number) {
  const per = Array.from({ length: 53 }, () => 0);
  for (const x of items) {
    const w = isoWeek(x.day);
    if (w.year === year) per[w.week - 1] = (per[w.week - 1] ?? 0) + x.volume;
  }
  let sum = 0;
  return per.map((v) => (sum += v));
}

const mean = (list: readonly number[]) => list.reduce((s, v) => s + v, 0) / list.length;

/** Strength workouts in the range grouped by name, at least 2 each, the 5 most frequent; the trend
 * compares the last k with the first k (k = up to 3, half of them). */
export function workoutTypes(rows: readonly Row[], r: Range) {
  const byName = new Map<string, Row[]>();
  for (const w of rows)
    if (w.day >= r.from && w.day <= r.to && w.volume > 0 && !w.cardioOnly)
      byName.set(w.name, [...(byName.get(w.name) ?? []), w]);
  return [...byName]
    .filter(([, ws]) => ws.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 5)
    .map(([name, ws]) => {
      const k = Math.min(3, Math.floor(ws.length / 2));
      return {
        name,
        rows: ws,
        mean: mean(ws.map((w) => w.volume)),
        first: mean(ws.slice(0, k).map((w) => w.volume)),
        last: mean(ws.slice(-k).map((w) => w.volume)),
      };
    });
}
