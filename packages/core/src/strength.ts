import type { Index, StrengthSession } from "./analytics.ts";
import { weekStartOf, type WeekStart } from "./dates.ts";
import type { Range } from "./progress.ts";
import { sinceFix } from "./records.ts";

/** Relative strength (e1RM ÷ body weight) that counts as solid, advanced and elite. */
export const benchmarks: Partial<Record<string, readonly [number, number, number]>> = {
  ex_bankdruecken: [1.0, 1.5, 2.0],
  ex_kniebeuge: [1.25, 1.75, 2.5],
  ex_kniebeuge_lowbar: [1.25, 1.75, 2.5],
  ex_kreuzheben: [1.5, 2.0, 2.75],
  ex_sumo_kreuzheben: [1.5, 2.0, 2.75],
  ex_military_press: [0.6, 0.85, 1.1],
  ex_ohp_kh: [0.6, 0.85, 1.1],
};

/** A strength gain needs values from at least this many weeks per exercise. */
export const gainMinWeeks = 4;

export const median = (list: readonly number[]) => {
  const v = [...list].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? (v[m] ?? 0) : ((v[m - 1] ?? 0) + (v[m] ?? 0)) / 2;
};

export const strengthOf = (index: Index, id: string) =>
  (index.sessions.get(id) ?? []).filter((s): s is StrengthSession => s.kind === "strength");

export const lastFix = (sessions: readonly StrengthSession[]) =>
  sessions.findLast((s) => s.fix) ?? null;

/** Sessions of an exercise in the range, from its last form fix on (the technique differed before). */
export const gainPoints = (sessions: readonly StrengthSession[], r: Range) =>
  sinceFix(sessions, r.to).filter((s) => s.day >= r.from && s.day <= r.to && s.best > 0);

/** A robust strength curve: the best e1RM of each week; 100 % is the median of the first k weeks
 * (k = 2, from 6 weeks 3), then a running median of the last k weeks. Null below `gainMinWeeks` weeks. */
export function robustSeries(points: readonly StrengthSession[], start: WeekStart) {
  const weeks: { w: number; day: number; best: number }[] = [];
  for (const s of points) {
    const w = weekStartOf(s.day, start);
    const last = weeks.at(-1);
    if (last && last.w === w) {
      last.best = Math.max(last.best, s.best);
      last.day = s.day;
    } else weeks.push({ w, day: s.day, best: s.best });
  }
  if (weeks.length < gainMinWeeks) return null;
  const k = weeks.length >= 6 ? 3 : 2;
  const base = median(weeks.slice(0, k).map((w) => w.best));
  const series = weeks.map((w, i) => {
    const first = i < k;
    const v = first ? base : median(weeks.slice(i - k + 1, i + 1).map((p) => p.best));
    return { x: w.day, v, ratio: v / base, start: first };
  });
  return { base, cur: series.at(-1)?.v ?? base, k, weeks: weeks.length, series };
}

/** The gain of each exercise with enough weeks: current form against the start of the range. */
export function strengthGains(index: Index, ids: readonly string[], r: Range, start: WeekStart) {
  return ids.flatMap((id) => {
    const points = gainPoints(strengthOf(index, id), r);
    const rs = robustSeries(points, start);
    if (!rs) return [];
    return [
      {
        id,
        base: rs.base,
        cur: rs.cur,
        gain: (rs.cur / rs.base - 1) * 100,
        series: rs.series.map((p) => ({ x: p.x, ratio: p.ratio })),
        n: points.length,
      },
    ];
  });
}

/** A chained strength index in percent: exercises joining later start neutral; the geometric mean of
 * the changes keeps noise from adding up over many steps. */
export function gainIndex(gains: ReturnType<typeof strengthGains>) {
  const xs = [...new Set(gains.flatMap((g) => g.series.map((p) => p.x)))].sort((a, b) => a - b);
  let level = 1;
  let prev = new Map<string, number>();
  return xs.map((x) => {
    const cur = new Map<string, number>();
    for (const g of gains) {
      const v = g.series.findLast((p) => p.x <= x)?.ratio;
      if (v !== undefined) cur.set(g.id, v);
    }
    const changes = [...cur].flatMap(([id, v]) => {
      const before = prev.get(id);
      return before === undefined ? [] : [Math.log(v / before)];
    });
    if (changes.length) level *= Math.exp(changes.reduce((s, c) => s + c, 0) / changes.length);
    prev = cur;
    return { x, y: Math.round((level - 1) * 1000) / 10, n: cur.size };
  });
}

/** The heaviest weight for at least 1 to 12 reps since the last form fix (earlier day on a tie). */
export function repMaxima(sessions: readonly StrengthSession[]) {
  const out: { n: number; weight: number; reps: number; day: number }[] = [];
  for (let n = 1; n <= 12; n++) {
    let best: (typeof out)[number] | null = null;
    for (const s of sinceFix(sessions))
      for (const x of s.list)
        if (
          !x.fix &&
          x.reps >= n &&
          x.weight > 0 &&
          (!best || x.weight > best.weight || (x.weight === best.weight && s.day < best.day))
        )
          best = { n, weight: x.weight, reps: x.reps, day: s.day };
    if (best) out.push(best);
  }
  return out;
}

/** Least-squares line through the points. */
export function linearRegression(points: readonly { x: number; y: number }[]) {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) ** 2;
  }
  if (!den) return null;
  const slope = num / den;
  return { slope, intercept: my - slope * mx };
}

export function trendLine(points: readonly { x: number; y: number }[]) {
  const fit = points.length >= 3 ? linearRegression(points) : null;
  const first = points[0];
  const last = points.at(-1);
  return fit && first && last
    ? [first.x, last.x].map((x) => ({ x, y: fit.slope * x + fit.intercept }))
    : [];
}
