import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { keyOf, type Fields } from "./docs.ts";
import { seedDocs } from "./legacy.ts";
import { modelOf } from "./model.ts";
import { formatter } from "./format.ts";
import { translator } from "./i18n.ts";
import {
  entryLine,
  exerciseReport,
  rangeStart,
  reportExercises,
  reportSpec,
  trainingLog,
  pdfName,
} from "./pdf.ts";

const doc = (collection: Parameters<typeof keyOf>[0], id: string, data: Fields) => ({
  id: keyOf(collection, id),
  updatedAt: 1,
  data,
});
const bench = (reps: number, weightKg: number) => ({
  exerciseId: "ex_bankdruecken",
  sets: [{ reps, weightKg, done: true }],
});
const model = modelOf([
  ...seedDocs(1),
  doc("workouts", "late", {
    date: "2026-03-10",
    startedAt: 9,
    durationSec: 1800,
    entries: [bench(5, 100)],
  }),
  doc("workouts", "early", {
    date: "2026-03-10",
    startedAt: 1,
    durationSec: 600,
    entries: [bench(5, 90)],
  }),
  doc("workouts", "old", { date: "2026-01-02", durationSec: 900, entries: [bench(3, 80)] }),
]);
const today = dayNumber("2026-03-10");

test("the period starts that many days back, today included", () => {
  expect(rangeStart("28", today)).toBe(today - 27);
  expect(rangeStart("all", today)).toBe(Number.NEGATIVE_INFINITY);
});

test("the training log holds the period's workouts, oldest first, and sums them", () => {
  const all = trainingLog(model, rangeStart("all", today));
  expect(all.workouts.map((w) => w.id)).toEqual(["old", "early", "late"]);
  const month = trainingLog(model, rangeStart("28", today));
  expect(month.workouts.map((w) => w.id)).toEqual(["early", "late"]);
  expect(month.totals).toMatchObject({ workouts: 2, volume: 950, sets: 2, seconds: 2400 });
  expect(month.rowOf.get("late")?.volume).toBe(500);
});

test("the exercise report keeps the period's sessions and offers exercises with sessions", () => {
  const report = exerciseReport(model, "ex_bankdruecken", rangeStart("28", today));
  expect(report.kind).toBe("kg");
  expect(report.sessions).toHaveLength(2);
  expect(reportExercises(model, translator("en"))).toEqual(["ex_bankdruecken"]);
  const t = translator("en");
  const f = formatter("en", "kg");
  const spec = reportSpec(
    model,
    f,
    report.kind,
    report.sessions,
    report.record,
    { mode: "time", level: null },
    t,
  );
  expect(spec.boxes.at(-1)).toEqual([t("pdf.sessions"), "2"]);
  expect(spec.row(report.sessions[0] ?? report.sessions[1]!)[0]).toBe("90×5");
  const late = model.workouts.find((w) => w.id === "late");
  expect(late && entryLine(model, f, late, 0, t)).toEqual(["Bench Press", "100×5"]);
});

test("a report is named after its exercise and the day", () => {
  expect(pdfName("2026-12-22")).toBe("trainio-protokoll-2026-12-22.pdf");
  expect(pdfName("2026-12-22", "Bankdrücken (eng)")).toBe(
    "trainio-bankdruecken-eng-2026-12-22.pdf",
  );
});
