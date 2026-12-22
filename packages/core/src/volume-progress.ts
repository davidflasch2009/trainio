import { byExerciseName, exerciseName, type Translate } from "./i18n.ts";
import { isoWeek, weekday, weekStartOf } from "./dates.ts";
import { kindOf } from "./exercises.ts";
import type { Model } from "./model.ts";
import { previousRange, type Range } from "./progress.ts";
import { toUnit } from "./units.ts";
import { weeksOf, cumulative, volumeItems, workoutTypes, type Bins } from "./volume.ts";
export const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
export const mean = (list: readonly number[]) => sum(list) / list.length;
export function volumeProgress(
  model: Model,
  scope: "total" | "exercise" | "muscle",
  selectedExercise: string,
  muscle: string,
  range: Range,
  today: number,
  t: Translate,
) {
  const { index, settings } = model;
  const unit = settings.unit;
  const u = (v: number) => toUnit(v, unit);
  const name = (id: string) => exerciseName(t, model.exerciseById.get(id));
  const byName = byExerciseName(t, "de");
  const primaryOf = (id: string) => model.exerciseById.get(id)?.muscleGroups[0];
  const options = [...index.sessions.keys()]
    .filter((id) => {
      const ex = model.exerciseById.get(id);
      return ex !== undefined && kindOf(ex) !== "cardio";
    })
    .sort((a, b) => byName(model.exerciseById.get(a), model.exerciseById.get(b)));
  const exId = options.includes(selectedExercise)
    ? selectedExercise
    : (options.find((id) => kindOf(model.exerciseById.get(id)) === "kg") ?? options[0] ?? "");

  const items = volumeItems(index, scope, exId, muscle, primaryOf, name);
  const prev = previousRange(range);
  const inRange = items.filter((x) => x.day >= range.from && x.day <= range.to);
  const inPrev = prev ? items.filter((x) => x.day >= prev.from && x.day <= prev.to) : null;
  const start = settings.weekStart;
  const weeks = weeksOf(range, start);
  const running = weeks.indexOf(weekStartOf(today, start));
  const buckets = weeks.map(() => ({
    volume: 0,
    sets: 0,
    reps: 0,
    bins: [0, 0, 0, 0] satisfies Bins,
    assisting: 0,
  }));
  const bucketFor = (day: number) => buckets[Math.floor((day - (weeks[0] ?? range.from)) / 7)];
  for (const item of inRange) {
    const bucket = bucketFor(item.day);
    if (!bucket) continue;
    bucket.volume += item.volume;
    bucket.sets += item.sets;
    bucket.reps += item.reps;
    for (const i of [0, 1, 2, 3] as const) bucket.bins[i] += item.bins[i];
  }
  const tonW = buckets.map((b) => b.volume);
  const setsW = buckets.map((b) => b.sets);
  const repsW = buckets.map((b) => b.reps);
  const total = (of: (x: (typeof items)[number]) => number) => sum(inRange.map(of));
  const totalPrev = (of: (x: (typeof items)[number]) => number) =>
    inPrev ? sum(inPrev.map(of)) : null;
  const perWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const x of inRange)
    perWeekday[(weekday(x.day) + 6) % 7] = (perWeekday[(weekday(x.day) + 6) % 7] ?? 0) + x.volume;
  const rowsIn = index.rows.filter((w) => w.day >= range.from && w.day <= range.to);
  const byExercise = new Map<string, number>();
  for (const w of rowsIn)
    for (const [id, v] of Object.entries(w.exerciseVolume)) {
      if (scope === "muscle" && primaryOf(id) !== muscle) continue;
      byExercise.set(id, (byExercise.get(id) ?? 0) + v);
    }
  const top10 = [...byExercise]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  const year = new Date(today * 864e5).getUTCFullYear();
  const curWeek = isoWeek(today).week;
  const thisYear = cumulative(items, year).map((v, i) => (i < curWeek ? u(v) : null));
  const lastYear = cumulative(items, year - 1).map(u);
  const types = workoutTypes(index.rows, range);
  const density = rowsIn
    .filter((w) => !w.estimatedDuration && w.volume > 0 && w.durationSec >= 600 && !w.cardioOnly)
    .map((w) => {
      const perMin = u(w.volume) / (w.durationSec / 60);
      return {
        x: w.day,
        y: Math.round(perMin * 10) / 10,
        name: w.name,
        perMin,
      };
    });
  const helpEx = new Map<string, number>();
  if (scope === "muscle") {
    for (const w of rowsIn) {
      const bucket = bucketFor(w.day);
      if (bucket) bucket.assisting += w.secondary[muscle] ?? 0;
      for (const [id, n] of Object.entries(w.exerciseSets)) {
        if ((model.exerciseById.get(id)?.muscleGroups.findIndex((m) => m === muscle) ?? -1) > 0)
          helpEx.set(id, (helpEx.get(id) ?? 0) + n);
      }
    }
  }
  const helpW = scope === "muscle" ? buckets.map((b) => b.assisting) : [];
  const helpTop = [...helpEx]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => name(id));
  const perWeek = buckets.map((b) => b.bins);
  const share = (i: number) =>
    perWeek.map((b) => (sum(b) ? Math.round(((b[i] ?? 0) / sum(b)) * 1000) / 10 : 0));
  const ss = (index.sessions.get(exId) ?? []).filter(
    (s) => s.kind === "strength" && s.day >= range.from && s.day <= range.to && s.volume > 0,
  );

  const pts = ss.map((s) => ({ x: s.day, y: u(s.kind === "strength" ? s.volume : 0) }));
  return {
    options,
    exId,
    inRange,
    inPrev,
    weeks,
    running,
    tonW,
    setsW,
    repsW,
    total,
    totalPrev,
    perWeekday,
    top10,
    year,
    curWeek,
    thisYear,
    lastYear,
    types,
    density,
    helpW,
    helpTop,
    perWeek,
    share,
    trend: pts,
  };
}
