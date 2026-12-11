import type { Row } from "./analytics.ts";
import { weekStartOf } from "./dates.ts";
import { muscles as allMuscles, type Muscle } from "./exercises.ts";
import type { Model } from "./model.ts";
import { exerciseRegions, regionKeys, regionSets, type Region } from "./muscles.ts";
import { rowsIn, type Range } from "./progress.ts";

export const trainedMuscles = allMuscles.filter((m) => m !== "Ausdauer");
const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
const ratio = (a: number, b: number) => (b ? round(a / b, 2) : null);
const pushOf = (w: Row) => w.categories.Push ?? 0;
const pullOf = (w: Row) => w.categories.Pull ?? 0;
const legsOf = (w: Row) => w.categories.Legs ?? 0;

/** Everything the Muskeln tab shows for a range: sets per muscle and week (helpers count half),
 * the push/pull and legs/upper balance, neglected muscles, the regions of the running week. */
export function muscleProgress(model: Model, range: Range, today: number) {
  const { index, settings } = model;
  const rows = rowsIn(index.rows, range);
  const weeksN = Math.max(1, range.len / 7);
  const direct = new Map<Muscle, number>(
    trainedMuscles.map((m) => [m, sum(rows.map((w) => w.primary[m] ?? 0))]),
  );
  const helped = new Map<Muscle, number>(
    trainedMuscles.map((m) => [m, sum(rows.map((w) => w.secondary[m] ?? 0))]),
  );
  const pwD = (m: Muscle) => (direct.get(m) ?? 0) / weeksN;
  const pwH = (m: Muscle) => (helped.get(m) ?? 0) / weeksN;
  const perWeek = (m: Muscle) => pwD(m) + pwH(m) / 2;
  const push = sum(rows.map(pushOf));
  const pull = sum(rows.map(pullOf));
  const legs = sum(rows.map(legsOf));
  const start = settings.weekStart;
  const weeks: number[] = [];
  for (let w = weekStartOf(range.from, start); w <= range.to; w += 7) weeks.push(w);
  const weekly = <T>(of: (rs: readonly Row[]) => T) =>
    weeks.map((w) => of(rows.filter((x) => x.day >= w && x.day < w + 7)));
  const setsOf = (m: Muscle) => direct.get(m) ?? 0;
  const topMuscles = trainedMuscles
    .filter((m) => setsOf(m) > 0)
    .sort((a, b) => setsOf(b) - setsOf(a))
    .slice(0, 7);
  const usage = new Map([...index.sessions].map(([id, ss]) => [id, ss.length]));
  const suggest = (m: Muscle) =>
    model.exercises
      .filter((e) => e.muscleGroups.includes(m))
      .sort(
        (a, b) =>
          Number(b.muscleGroups[0] === m) - Number(a.muscleGroups[0] === m) ||
          (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0),
      )
      .slice(0, 2);
  const isPrimary = (id: string, m: Muscle) => model.exerciseById.get(id)?.muscleGroups[0] === m;
  const shares = trainedMuscles
    .map((m) => [m, setsOf(m)] as const)
    .filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1]);
  const weekRows = index.rows.filter((r) => r.day >= weekStartOf(today, start) && r.day <= today);
  const regions = regionSets(weekRows, (id) => model.exerciseById.get(id));
  const primaryWeekly = (m: string) => weekly((rs) => sum(rs.map((w) => w.primary[m] ?? 0)));
  return {
    rows,
    weeks,
    running: weeks.indexOf(weekStartOf(today, start)),
    pwD,
    pwH,
    perWeek,
    helped: (m: Muscle) => helped.get(m) ?? 0,
    push,
    pull,
    legs,
    pushPull: push ? pull / push : null,
    legsUpper: push + pull ? legs / (push + pull) : null,
    pushPullWeekly: weekly((rs) => ratio(sum(rs.map(pullOf)), sum(rs.map(pushOf)))),
    legsUpperWeekly: weekly((rs) =>
      ratio(sum(rs.map(legsOf)), sum(rs.map((w) => pushOf(w) + pullOf(w)))),
    ),
    neglected: trainedMuscles.filter((m) => perWeek(m) < 4),
    suggest,
    topMuscles,
    primaryWeekly,
    secondaryWeekly: (m: string) => weekly((rs) => sum(rs.map((w) => w.secondary[m] ?? 0))),
    otherWeekly: weekly((rs) =>
      sum(
        rs.map((w) =>
          sum(trainedMuscles.filter((m) => !topMuscles.includes(m)).map((m) => w.primary[m] ?? 0)),
        ),
      ),
    ),
    variety: trainedMuscles.map(
      (m) =>
        [
          m,
          new Set(rows.flatMap((w) => w.exercises.filter((id) => isPrimary(id, m)))).size,
        ] as const,
    ),
    exercisesUsed: new Set(rows.flatMap((w) => w.exercises)).size,
    top7: shares.slice(0, 7),
    rest: sum(shares.slice(7).map((x) => x[1])),
    weekRows,
    regionSets: (k: Region) => regions.get(k) ?? 0,
    regionList: regionKeys.toSorted((a, b) => (regions.get(b) ?? 0) - (regions.get(a) ?? 0)),
  };
}

/** One region in these workouts: weighted sets per exercise, and library exercises that train it
 * first but were not done. */
export function regionDetail(model: Model, rows: readonly Row[], region: Region) {
  const perExercise = new Map<string, number>();
  for (const w of rows)
    for (const [id, n] of Object.entries(w.exerciseWeightedSets)) {
      const weight = exerciseRegions(model.exerciseById.get(id)).get(region);
      if (weight) perExercise.set(id, (perExercise.get(id) ?? 0) + n * weight);
    }
  return {
    sets: sum([...perExercise.values()]),
    done: [...perExercise].sort((a, b) => b[1] - a[1]),
    main: (id: string) => exerciseRegions(model.exerciseById.get(id)).get(region) === 1,
    library: model.exercises
      .filter((e) => exerciseRegions(e).get(region) === 1 && !perExercise.has(e.id))
      .slice(0, 8),
  };
}
