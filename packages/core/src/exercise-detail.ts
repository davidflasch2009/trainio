import {
  kmhValid,
  strengthSessions,
  type StrengthSession,
  type CardioSession,
} from "./analytics.ts";
import { formatClock } from "./dates.ts";
import { cardioOf, kindOf, type Exercise } from "./exercises.ts";
import { relativeDay, type Format } from "./format.ts";
import type { Translate } from "./i18n.ts";
import type { Model } from "./model.ts";
import { toUnit, fromUnit } from "./units.ts";

export function exerciseChartOptions(exercise: Exercise, t: Translate): [string, string][] {
  const kind = kindOf(exercise);
  if (kind === "kg")
    return [
      ["e1rm", t("chart.tab.e1rm")],
      ["vol", t("chart.tab.volume")],
      ["maxw", t("chart.tab.maxWeight")],
    ];
  if (kind !== "cardio")
    return [
      ["reps", t(kind === "sec" ? "chart.tab.duration" : "chart.tab.reps")],
      ["sets", t("chart.tab.sets")],
    ];
  const info = cardioOf(exercise);
  const keys: [string, string][] = [["cdur", t("chart.durationShort")]];
  if (info.mode === "dist")
    keys.push(["ckm", t("chart.distanceShort")], ["ckmh", t("chart.paceShort")]);
  if (info.level) keys.push(["clvl", t(`level.${info.level}`)]);
  return keys;
}
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const maxOf = <T>(list: readonly T[], f: (x: T) => number) =>
  list.reduce((m, x) => Math.max(m, f(x)), Number.NEGATIVE_INFINITY);

export function exerciseSeries(
  model: Model,
  exercise: Exercise,
  key: string,
  f: Format,
  t: Translate,
) {
  const sessions = model.index.sessions.get(exercise.id) ?? [];
  if (!sessions.length) return null;
  const kind = kindOf(exercise);
  const unit = model.settings.unit;
  const level = cardioOf(exercise).level;
  const strength = (g: (s: StrengthSession) => number) => (s: (typeof sessions)[number]) =>
    s.kind === "strength" ? g(s) : 0;
  const cardio = (g: (s: CardioSession) => number) => (s: (typeof sessions)[number]) =>
    s.kind === "cardio" ? g(s) : 0;
  const map: Record<
    string,
    [string, (s: (typeof sessions)[number]) => number, (v: number) => string]
  > = {
    e1rm: [
      t("chart.e1rm"),
      strength((s) => toUnit(s.best, unit)),
      (v) => `${f.number(v, 1)} ${unit}`,
    ],
    vol: [
      t("chart.volume"),
      strength((s) => toUnit(s.volume, unit)),
      (v) => f.volume(fromUnit(v, unit)),
    ],
    maxw: [
      t("chart.maxWeight"),
      strength((s) => toUnit(s.maxWeight, unit)),
      (v) => `${f.number(v, 1)} ${unit}`,
    ],
    reps: [
      kind === "sec" ? t("chart.longestSet") : t("chart.maxReps"),
      strength((s) =>
        kind === "sec" ? maxOf(s.list, (x) => x.seconds) : maxOf(s.list, (x) => x.reps),
      ),
      (v) => (kind === "sec" ? formatClock(v) : f.number(v, 0)),
    ],
    sets: [t("chart.sets"), (s) => s.sets, (v) => f.number(v, 0)],
    cdur: [
      t("chart.duration"),
      cardio((s) => round(s.seconds / 60, 1)),
      (v) => `${f.number(v, 0)} min`,
    ],
    ckm: [
      t("chart.distance"),
      cardio((s) => round(s.km, 2)),
      (v) => `${f.number(v, v < 100 ? 2 : 1)} km`,
    ],
    ckmh: [
      t("chart.pace"),
      cardio((s) => (kmhValid(s.km, s.seconds) ? round(s.kmh, 2) : 0)),
      (v) => `${f.number(v, 1)} km/h`,
    ],
    clvl: [
      t("chart.levelMax", { level: t(`level.${level ?? "level"}`) }),
      cardio((s) => s.level || 0),
      (v) => f.number(v, 1),
    ],
  };
  const entry = map[key] ?? map.e1rm;
  if (!entry) return null;
  const [label, value, show] = entry;
  const data = sessions.map((s) => ({ x: s.day, y: value(s) })).filter((p) => p.y > 0);
  if (!data.length) return null;
  return { label, data, show };
}

type Tile = { label: string; value: string | number; hint?: string | undefined };
export function exerciseTiles(
  model: Model,
  exercise: Exercise,
  today: number,
  f: Format,
  t: Translate,
): Tile[] {
  const id = exercise.id;
  const sessions = model.index.sessions.get(id) ?? [];
  const kind = kindOf(exercise);
  const pr = model.records.get(id);
  const num = (key: string) => (typeof pr?.[key] === "number" ? pr[key] : 0);
  const last = sessions.at(-1);
  if (!last) return [];
  const tiles: Tile[] = [];
  if (kind === "cardio") {
    const info = cardioOf(exercise);
    const cs = sessions.flatMap((s) => (s.kind === "cardio" ? [s] : []));
    const best = (
      g: (s: CardioSession) => number,
      ok: (s: CardioSession) => boolean = () => true,
    ) =>
      cs.filter(ok).reduce<CardioSession | null>((b, x) => (g(x) > (b ? g(b) : 0) ? x : b), null);
    const bD = best((x) => x.seconds);
    const bK = best((x) => x.km);
    const bS = best(
      (x) => x.kmh,
      (x) => kmhValid(x.km, x.seconds),
    );

    const short = (day: string) => f.day(day, { day: "2-digit", month: "2-digit" });
    tiles.push({
      label: t("cardio.longest"),
      value: bD ? f.duration(bD.seconds) : "–",
      hint: bD ? short(bD.date) : "",
    });
    if (info.mode === "dist")
      tiles.push(
        {
          label: t("cardio.farthest"),
          value: bK ? `${f.number(bK.km, bK.km < 100 ? 2 : 1)} km` : "–",
          hint: bK ? short(bK.date) : "",
        },
        {
          label: t("cardio.fastest"),
          value: bS ? `${f.number(bS.kmh, 1)} km/h` : "–",
          hint: bS ? short(bS.date) : "",
        },
      );
    else
      tiles.push({
        label: t("cardio.total"),
        value: f.duration(cs.reduce((a, x) => a + x.seconds, 0)),
      });
  } else if (kind === "kg") {
    tiles.push(
      {
        label: t("detail.best1rm"),
        value: pr ? f.weight(num("best1RM")) : "–",
        hint: pr?.fixDate ? t("detail.sinceFix") : undefined,
      },
      {
        label: t("detail.maxWeight"),
        value: pr ? f.weight(num("bestWeightKg")) : "–",
        hint: num("bestReps") ? t("detail.timesReps", { reps: num("bestReps") }) : "",
      },
      { label: t("detail.bestVolume"), value: pr ? f.volume(num("bestVolume")) : "–" },
    );
  } else {
    tiles.push(
      {
        label: t(kind === "sec" ? "detail.longestSet" : "detail.maxReps"),
        value:
          kind === "sec"
            ? formatClock(
                maxOf(strengthSessions(model.index, id), (s) => maxOf(s.list, (x) => x.seconds)),
              )
            : pr
              ? num("bestReps")
              : "–",
      },
      {
        label: t("detail.extraWeight"),
        value: num("bestWeightKg") ? f.weight(num("bestWeightKg")) : "–",
      },
      { label: t("detail.totalSets"), value: sessions.reduce((a, s) => a + s.sets, 0) },
    );
  }
  tiles.push({
    label: t(kind === "cardio" ? "cardio.units" : "detail.sessions"),
    value: sessions.length,
    hint: t("detail.lastTime", { when: relativeDay(t, last.day, today) }),
  });
  return tiles;
}
