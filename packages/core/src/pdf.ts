import { dayNumber } from "./dates.ts";
import { kindOf } from "./exercises.ts";
import type { Model } from "./model.ts";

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
export const reportExercises = (model: Model) =>
  [...model.index.sessions.keys()]
    .filter((id) => model.exerciseById.has(id))
    .toSorted((a, b) =>
      (model.exerciseById.get(a)?.name ?? "").localeCompare(
        model.exerciseById.get(b)?.name ?? "",
        "de",
      ),
    );
