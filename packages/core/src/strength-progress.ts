import type { Model } from "./model.ts";
import type { Index, StrengthSession } from "./analytics.ts";
import { weekStartOf, type WeekStart } from "./dates.ts";
import { kindOf, muscles } from "./exercises.ts";
import { big3, previousRange, type Range } from "./progress.ts";
import {
  gainPoints,
  robustSeries,
  strengthOf,
  lastFix,
  gainIndex,
  strengthGains,
  repMaxima,
  benchmarks,
} from "./strength.ts";
import { sinceFix } from "./records.ts";
import { weeksOf } from "./volume.ts";
const maxBest = (list: readonly StrengthSession[]) => Math.max(...list.map((s) => s.best));

export function sinceRecord(model: Model, ids: readonly string[], today: number, firstDay: number) {
  const last = model.index.prEvents.findLast((p) => ids.includes(p.exerciseId));
  const only = ids[0];
  const fix = ids.length === 1 && only ? lastFix(strengthOf(model.index, only)) : null;
  const fixNewer = fix && (!last || fix.day > last.day);
  const since = fixNewer ? today - fix.day : last ? today - last.day : today - firstDay;
  return { last, fix, fixNewer, since };
}
export function strengthSelection(model: Model, selectedExercise: string, selectedMuscle: string) {
  const { index } = model;
  const count = (id: string) => index.sessions.get(id)?.length ?? 0;
  const ids = [...index.sessions.keys()]
    .filter((id) => kindOf(model.exerciseById.get(id)) === "kg")
    .sort((a, b) => count(b) - count(a));
  const primary = (id: string, m: string | undefined) =>
    model.exerciseById.get(id)?.muscleGroups[0] === m;
  const muscleOptions = muscles.filter((m) => ids.some((id) => primary(id, m)));
  const muscle = muscleOptions.find((m) => m === selectedMuscle) ?? muscleOptions[0];
  const exId = ids.includes(selectedExercise) ? selectedExercise : (ids[0] ?? "");
  const chips = big3.flatMap((list, i) => {
    const id = list.find((x) => index.sessions.has(x));
    return id ? [[id, i] as const] : [];
  });
  return {
    ids,
    count,
    muscleOptions,
    muscle,
    exId,
    chips,
    list: ids.filter((id) => primary(id, muscle)),
  };
}
export function strengthComparison(
  index: Index,
  list: readonly string[],
  range: Range,
  start: WeekStart,
) {
  const series = list
    .flatMap((id) => {
      const points = gainPoints(strengthOf(index, id), range);
      const rs = robustSeries(points, start);
      return rs ? [{ id, n: points.length, rs }] : [];
    })
    .sort((a, b) => b.n - a.n)
    .slice(0, 4)
    .map(({ id, rs }) => ({
      id,
      k: rs.k,
      points: rs.series.map((p) => ({
        x: p.x,
        y: Math.round(p.ratio * 1000) / 10,
        v: p.v,
        ratio: p.ratio,
        start: p.start,
      })),
    }));
  const lastPercent = (item: (typeof series)[number]) => item.points.at(-1)?.y ?? 100;
  const leader = series.length
    ? series.reduce((a, b) => (lastPercent(b) > lastPercent(a) ? b : a))
    : null;
  return { series, leader: leader ? { id: leader.id, gain: lastPercent(leader) - 100 } : null };
}
export function groupStrength(
  index: Index,
  list: readonly string[],
  range: Range,
  start: WeekStart,
  today: number,
) {
  const prev = previousRange(range);
  const gains = strengthGains(index, list, range, start);
  const points = gainIndex(gains);
  const now = points.at(-1)?.y ?? null;
  const top = gains.toSorted((a, b) => b.gain - a.gain).slice(0, 8);
  const weeks = weeksOf(range, start);
  const running = weeks.indexOf(weekStartOf(today, start));
  const prs = index.prEvents.filter(
    (p) => list.includes(p.exerciseId) && p.day >= range.from && p.day <= range.to,
  );
  const prsBefore = prev
    ? index.prEvents.filter(
        (p) => list.includes(p.exerciseId) && p.day >= prev.from && p.day <= prev.to,
      ).length
    : null;
  const perWeek = weeks.map((w) => prs.filter((p) => p.day >= w && p.day < w + 7));
  const firstDay = list.length
    ? Math.min(...list.map((id) => strengthOf(index, id)[0]?.day ?? today))
    : today;
  return { gains, points, now, top, weeks, running, prs, prsBefore, perWeek, firstDay };
}
export function exerciseStrength(model: Model, exId: string, range: Range) {
  const {
    index,
    settings: { weekStart: start },
  } = model;
  const prev = previousRange(range);
  const sessions = strengthOf(index, exId);
  const inRange = sessions.filter((s) => s.day >= range.from && s.day <= range.to);
  const fix = lastFix(sessions.filter((s) => s.day <= range.to));
  const fixDay = fix ? fix.day : Number.NEGATIVE_INFINITY;
  const fixInRange = fix !== null && fix.day >= range.from;
  const sinceFixInRange = inRange.filter((s) => s.day >= fixDay);
  const inPrev =
    prev && (!fix || prev.from >= fixDay)
      ? sessions.filter((s) => s.day >= prev.from && s.day <= prev.to)
      : [];
  const bestNow = sinceFixInRange.length ? maxBest(sinceFixInRange) : null;
  const bestPrev = inPrev.length ? maxBest(inPrev) : null;
  const prs = index.prEvents.filter((p) => p.exerciseId === exId);
  const intensity: { x: number; y: number }[] = [];
  let lastIntensity: number | null = null;
  let runningBest = 0;
  for (const session of sessions) {
    if (session.day > range.to) break;
    runningBest = Math.max(session.fix ? 0 : runningBest, session.best);
    if (session.day < range.from) continue;
    lastIntensity = runningBest > 0 ? (session.maxWeight / runningBest) * 100 : null;
    if (lastIntensity !== null)
      intensity.push({ x: session.day, y: Math.round(lastIntensity * 10) / 10 });
  }
  const bench = benchmarks[exId];
  const weights = model.bodyWeights;
  const hasWeight = weights.length > 0;
  const weightsIn = weights.filter((p) => p.day >= range.from && p.day <= range.to);
  const weightAt = (day: number) =>
    (weights.findLast((p) => p.day <= day) ?? weights[0])?.kg ?? null;
  const reps = repMaxima(sessions);
  const sinceFixAll = sinceFix(sessions);
  const newest = reps.length ? reps.reduce((a, b) => (b.day > a.day ? b : a)) : null;
  const rs = robustSeries(gainPoints(sessions, range), start);
  const e1Delta = rs ? rs.cur - rs.base : null;
  const first = weightsIn[0];
  const lastW = weightsIn.at(-1);
  const weightDelta = weightsIn.length > 1 && first && lastW ? lastW.kg - first.kg : null;
  const lastSession = inRange.at(-1);
  const lastWeight = lastSession ? weightAt(lastSession.day) : null;
  const avg7 = weightsIn.map((p) => {
    const w = weights.filter((q) => q.day <= p.day && q.day > p.day - 7);
    return { x: p.day, y: w.reduce((s, q) => s + q.kg, 0) / w.length };
  });
  const relative = inRange.flatMap((s) => {
    const bw = weightAt(s.day);
    return bw ? [{ x: s.day, y: Math.round((s.best / bw) * 1000) / 1000 }] : [];
  });
  const maxWeight = sinceFixInRange.length
    ? Math.max(...sinceFixInRange.map((s) => s.maxWeight))
    : null;
  return {
    sessions,
    inRange,
    fix,
    beforeFixInRange: inRange.filter((s) => s.day < fixDay),
    fixInRange,
    sinceFixInRange,
    bestNow,
    bestPrev,
    prs: prs.filter((p) => p.day >= range.from && p.day <= range.to),
    bench,
    hasWeight,
    weightsIn,
    reps,
    sinceFixAll,
    newest,
    e1Delta,
    weightDelta,
    lastRelative: lastSession && lastWeight ? lastSession.best / lastWeight : null,
    avg7,
    relative,
    intensity,
    lastIntensity,
    maxWeight,
  };
}
