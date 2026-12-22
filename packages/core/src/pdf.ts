import type { CardioSession, Session, SetItem, StrengthSession } from "./analytics.ts";
import { dayNumber, formatClock } from "./dates.ts";
import { cardioOf, kindOf, type Cardio } from "./exercises.ts";
import type { Format } from "./format.ts";
import { entryName, exerciseName, type Translate } from "./i18n.ts";
import type { Model } from "./model.ts";
import { cardioTotals } from "./records.ts";
import { cardioText } from "./summary.ts";
import { toUnit } from "./units.ts";
import type { Workout } from "./workouts.ts";

/** The periods the PDF dialog offers, in days back from today; `all` has no start. */
export const pdfRanges = ["all", "28", "91", "182", "365"] as const;
export type PdfRange = (typeof pdfRanges)[number];
export const rangeStart = (range: PdfRange, today: number) =>
  range === "all" ? Number.NEGATIVE_INFINITY : today - Number(range) + 1;

/** The training log: the workouts from `from` on, oldest first, with the cover's totals. */
export function trainingLog(model: Model, from: number) {
  const workouts = model.workouts
    .filter((w) => dayNumber(w.date) >= from)
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
  const rows = model.index.rows.filter((r) => r.day >= from);
  const sum = (pick: (r: (typeof rows)[number]) => number) =>
    rows.reduce((total, r) => total + pick(r), 0);
  return {
    workouts,
    rowOf: new Map(rows.map((r) => [r.id, r])),
    totals: {
      workouts: workouts.length,
      volume: sum((r) => r.volume),
      sets: sum((r) => r.sets),
      prs: model.index.prEvents.filter((p) => p.day >= from).length,
      seconds: sum((r) => r.durationSec),
    },
  };
}

/** The exercise report: the exercise's sessions from `from` on and what kind of report it gets. */
export function exerciseReport(model: Model, exerciseId: string, from: number) {
  const exercise = model.exerciseById.get(exerciseId);
  return {
    kind: kindOf(exercise),
    sessions: (model.index.sessions.get(exerciseId) ?? []).filter((s) => s.day >= from),
    record: model.records.get(exerciseId) ?? null,
  };
}

/** The exercises with sessions, by name: the report's choice. */
export const reportExercises = (model: Model, t: Translate) =>
  [...model.index.sessions.keys()]
    .filter((id) => model.exerciseById.has(id))
    .toSorted((a, b) =>
      exerciseName(t, model.exerciseById.get(a)).localeCompare(
        exerciseName(t, model.exerciseById.get(b)),
        "de",
      ),
    );

const km = (f: Format, v: number) => `${f.number(v, v < 100 ? 2 : 1)} km`;
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const max = <T>(list: readonly T[], pick: (x: T) => number) =>
  list.reduce((best, x) => Math.max(best, pick(x)), Number.NEGATIVE_INFINITY);
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

const repsOf = (s: { reps: number; sides?: readonly [number, number] }) =>
  s.sides ? s.sides.join("/") : String(s.reps);
const secOf = (s: SetItem) =>
  s.secondsSides
    ? `${formatClock(s.secondsSides[0])}/${formatClock(s.secondsSides[1])}`
    : formatClock(s.seconds || 0);

/** One exercise of a workout in the log: its done sets as a line, or the cardio summary. */
export function entryLine(model: Model, f: Format, w: Workout, i: number, t: Translate) {
  const en = w.entries[i];
  if (!en) return null;
  const sets = en.sets.filter((s) => s.done);
  if (!sets.length) return null;
  const exercise = model.exerciseById.get(en.exerciseId);
  const kind = kindOf(exercise);
  const name = exerciseName(t, exercise) || entryName(t, en) || t("exercise.unknown");
  if (kind === "cardio" && exercise)
    return [name, cardioText(f, cardioTotals(sets), cardioOf(exercise), t)] as const;
  const line = sets
    .map((s) => {
      const reps = s.repsR !== undefined ? `${s.reps}/${s.repsR}` : `${s.reps}`;
      const value =
        kind === "sec"
          ? s.durationSecR !== undefined
            ? `${formatClock(s.durationSec ?? 0)}/${formatClock(s.durationSecR)}`
            : formatClock(s.durationSec ?? 0)
          : s.weightKg
            ? `${f.number(toUnit(s.weightKg, model.settings.unit))}×${reps}`
            : reps;
      return `${s.warmup ? "W " : ""}${value}${s.rpe ? ` @${f.number(s.rpe, 1)}` : ""}`;
    })
    .join("   ");
  return [name, line] as const;
}

export type ReportSpec = {
  boxes: [string, string][];
  chart: [string, (s: Session) => number, string?, ((s: Session) => number)?];
  yUnit: string;
  cols: [string, string, string, string];
  row: (s: Session) => [string, string, string, string];
};

const isCardio = (s: Session): s is CardioSession => s.kind === "cardio";
const isStrength = (s: Session): s is StrengthSession => s.kind === "strength";
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** What the exercise report shows for each way of recording: boxes, curves, table columns and rows. */
/** What the exercise report shows for its kind: tiles, chart series, table columns and rows. */
export function reportSpec(
  model: Model,
  f: Format,
  kind: string,
  ss: readonly Session[],
  record: Record<string, unknown> | null,
  info: Cardio,
  t: Translate,
): ReportSpec {
  const unit = model.settings.unit;
  const w = (kg: number) => f.number(toUnit(kg, unit));
  const strength = ss.filter(isStrength);
  if (kind === "cardio") {
    const cardio = ss.filter(isCardio);
    const secT = sum(cardio.map((s) => s.seconds));
    const kmT = sum(cardio.map((s) => s.km));
    const dist = kmT > 0;
    const bestKmh = max(cardio, (s) => s.kmh);
    const longest = max(cardio, (s) => s.seconds);
    return {
      boxes: [
        [t("pdf.totalTime"), secT ? f.duration(secT) : "-"],
        dist
          ? [t("pdf.totalDist"), km(f, kmT)]
          : [t("pdf.longest"), longest > 0 ? f.duration(longest) : "-"],
        dist
          ? [t("pdf.bestPace"), bestKmh > 0 ? `${f.number(bestKmh, 1)} km/h` : "-"]
          : [
              t("pdf.topLevel"),
              cardio.some((s) => s.level > 0)
                ? f.number(
                    max(cardio, (s) => s.level),
                    1,
                  )
                : "-",
            ],
        [t("pdf.sessions"), String(ss.length)],
      ],
      chart: dist
        ? [
            t("pdf.distKm"),
            (s) => (isCardio(s) ? round(s.km, 2) : 0),
            t("pdf.durMin"),
            (s) => round(num(s.seconds) / 60, 1),
          ]
        : [t("pdf.durMin"), (s) => round(num(s.seconds) / 60, 1)],
      yUnit: dist ? "" : "min",
      cols: [t("pdf.parts"), t("pdf.duration"), t("pdf.distance"), t("pdf.pace")],
      row: (s) => {
        const c = isCardio(s) ? s : null;
        return [
          c?.list.map((x) => cardioText(f, x, info, t)).join("  ·  ") || "-",
          s.seconds
            ? s.seconds % 60
              ? `${formatClock(s.seconds)} min`
              : f.duration(s.seconds)
            : "-",
          c?.km ? km(f, c.km) : "-",
          c && c.kmh > 0 ? `${f.number(c.kmh, 1)} km/h` : "-",
        ];
      },
    };
  }
  const list = (s: Session) => (isStrength(s) ? s.list : []);
  if (kind === "sec") {
    const hold = (s: Session) =>
      Math.max(
        0,
        max(list(s), (x) => x.seconds),
      );
    const best = max(ss, hold);
    const total = sum(ss.map((s) => s.seconds));
    return {
      boxes: [
        [t("pdf.longestSet"), best > 0 ? `${formatClock(best)} min` : "-"],
        [t("pdf.totalTime"), total ? f.duration(total) : "-"],
        [t("pdf.sets"), f.number(sum(ss.map((s) => s.sets)), 0)],
        [t("pdf.sessions"), String(ss.length)],
      ],
      chart: [t("pdf.longestSetS"), hold],
      yUnit: "s",
      cols: [t("pdf.sets"), t("pdf.longestCol"), t("pdf.count"), t("pdf.total")],
      row: (s) => [
        list(s).map(secOf).join("  "),
        hold(s) > 0 ? formatClock(hold(s)) : "-",
        String(s.sets || 0),
        s.seconds ? formatClock(s.seconds) : "-",
      ],
    };
  }
  const setLine = (s: Session) =>
    list(s)
      .map((x) => (x.weight ? `${w(x.weight)}×${repsOf(x)}` : repsOf(x)))
      .join("  ");
  if (kind === "reps") {
    const top = (s: Session) =>
      Math.max(
        0,
        max(list(s), (x) => x.reps),
      );
    const best = max(ss, top);
    return {
      boxes: [
        [t("pdf.mostReps"), best > 0 ? f.number(best, 0) : "-"],
        [t("pdf.totalReps"), f.number(sum(strength.map((s) => s.reps)), 0)],
        [t("pdf.sets"), f.number(sum(ss.map((s) => s.sets)), 0)],
        [t("pdf.sessions"), String(ss.length)],
      ],
      chart: [t("pdf.mostReps"), top, t("pdf.totalReps"), (s) => (isStrength(s) ? s.reps : 0)],
      yUnit: "",
      cols: [t("pdf.sets"), t("pdf.bestSeries"), t("pdf.count"), t("pdf.reps")],
      row: (s) => [
        setLine(s),
        top(s) > 0 ? f.number(top(s), 0) : "-",
        String(s.sets || 0),
        f.number(isStrength(s) ? s.reps : 0, 0),
      ],
    };
  }
  const bestW = num(record?.bestWeightKg);
  return {
    boxes: [
      [t("pdf.bestE1rm"), num(record?.best1RM) > 0 ? f.weight(num(record?.best1RM)) : "-"],
      [
        t("pdf.maxWeight"),
        bestW > 0
          ? `${f.weight(bestW)}${num(record?.bestReps) ? ` × ${num(record?.bestReps)}` : ""}`
          : "-",
      ],
      [t("pdf.bestVolume"), num(record?.bestVolume) > 0 ? f.volume(num(record?.bestVolume)) : "-"],
      [t("pdf.sessions"), String(ss.length)],
    ],
    chart: [
      "e1RM",
      (s) => (isStrength(s) ? round(toUnit(s.best, unit), 1) : 0),
      t("pdf.maxWeight"),
      (s) => (isStrength(s) ? round(toUnit(s.maxWeight, unit), 1) : 0),
    ],
    yUnit: unit,
    cols: [t("pdf.sets"), t("pdf.bestSet"), "e1RM", t("pdf.volume")],
    row: (s) => {
      const st = isStrength(s) ? s : null;
      return [
        setLine(s),
        st?.bestSet ? `${w(st.bestSet.weight)}×${st.bestSet.reps}` : "-",
        st?.best ? w(st.best) : "-",
        f.volume(st?.volume ?? 0),
      ];
    },
  };
}

/** What the file is called: the log, or the report of one exercise. */
export const pdfName = (today: string, exercise = "protokoll") => {
  const slug = exercise
    .toLowerCase()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
  return `trainio-${slug}-${today}.pdf`;
};
