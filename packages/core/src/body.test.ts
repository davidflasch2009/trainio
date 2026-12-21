import { expect, test } from "vite-plus/test";
import {
  generalRate,
  phaseFromForm,
  phasesWithout,
  rateIn,
  rateOut,
  rateRuleAt,
  validBodyWeight,
  weeklyChanges,
  weightTrend,
  weightEntry,
  bodyForm,
  comparePair,
  photoPut,
  savedBodyEntry,
  type BodyForm,
  bodyRatios,
  fatSeries,
  goalWeightOut,
  measureSeries,
  pickRateGoal,
  rateForm,
  rateState,
  rateText,
  savedRate,
  type Measure,
} from "./body.ts";
import { dayNumber } from "./dates.ts";
import { phasesOf } from "./progress.ts";

const mon = dayNumber("2026-11-02");

test("the weight trend per week and when it reaches the goal", () => {
  const points = [0, 7, 14, 21].map((d, i) => ({ day: mon + d, kg: 80 - i * 0.5 }));
  const latest = points.at(-1) ?? null;
  const { perWeek, eta } = weightTrend(points, 78, latest, mon + 21);
  expect(perWeek).toBeCloseTo(-0.5, 6);
  // 0.5 kg to go at 0.5 kg a week: 7 days
  expect(eta).toBe(mon + 28);
  expect(weightTrend(points, 82, latest, mon + 21).eta).toBeNull();
  expect(weightTrend(points.slice(0, 2), 78, latest, mon + 21)).toEqual({
    perWeek: null,
    eta: null,
  });
  expect([19, 20, 400, 401].map(validBodyWeight)).toEqual([false, true, true, false]);
});

test("weekly changes skip gaps over two weeks; the weekly goal comes from a phase, else the general one", () => {
  const points = [
    { day: mon, kg: 80 },
    { day: mon + 2, kg: 81 },
    { day: mon + 7, kg: 80 },
    { day: mon + 28, kg: 79 },
  ];
  expect(weeklyChanges(points, "monday", mon, mon + 30)).toEqual([{ w: mon + 7, d: -0.5 }]);
  const phases = phasesOf({
    phases: [
      {
        id: "c",
        name: "Cut",
        type: "cut",
        from: "2026-11-09",
        to: "",
        rateMin: -0.5,
        rateMax: -0.25,
      },
    ],
  });
  const settings = { bwRate: { type: "maintain", min: -0.2, max: 0.2 } };
  expect(generalRate(settings)).toEqual({ lo: -0.2, hi: 0.2, type: "maintain" });
  expect(rateRuleAt(mon, phases, settings, dayNumber)).toMatchObject({ lo: -0.2, phase: null });
  expect(rateRuleAt(mon + 7, phases, settings, dayNumber)).toMatchObject({ lo: -0.5, hi: -0.25 });
  expect(rateRuleAt(mon, [], {}, dayNumber)).toBeNull();
});

const fields = (id: string) => ({ id, notes: "x" });

test("today's weight joins today's entry, the one with a weight first, else starts one", () => {
  const entries = [
    { id: "a", date: "2026-12-11", bodyWeightKg: null },
    { id: "b", date: "2026-12-11", bodyWeightKg: 80 },
    { id: "c", date: "2026-12-10", bodyWeightKg: 81 },
  ];
  expect(weightEntry(entries, fields, "2026-12-11", 79.5, 5, () => "n")).toEqual({
    id: "b",
    fields: { id: "b", notes: "x", bodyWeightKg: 79.5 },
  });
  expect(weightEntry(entries.slice(0, 1), fields, "2026-12-11", 79.5, 5, () => "n").id).toBe("a");
  expect(weightEntry(entries, fields, "2026-12-12", 79.5, 5, () => "n")).toMatchObject({
    id: "n",
    fields: { date: "2026-12-12", bodyWeightKg: 79.5, createdAt: 5 },
  });
});

test("the phase form checks dates and rate and fills the default name", () => {
  const form = {
    type: "cut" as const,
    name: " ",
    from: "2026-11-01",
    to: "",
    min: "-250",
    max: "-500",
  };
  expect(phaseFromForm("p", { ...form, from: "1.11." }, "kg", "Cut 2026")).toEqual({
    error: "phase.needStart",
  });
  expect(phaseFromForm("p", { ...form, to: "2026-10-01" }, "kg", "Cut 2026")).toEqual({
    error: "phase.endBeforeStart",
  });
  expect(phaseFromForm("p", { ...form, max: "" }, "kg", "Cut 2026")).toEqual({
    error: "phase.needBoth",
  });
  expect(phaseFromForm("p", form, "kg", "Cut 2026")).toEqual({
    phase: {
      id: "p",
      name: "Cut 2026",
      type: "cut",
      from: "2026-11-01",
      to: "",
      rateMin: -0.5,
      rateMax: -0.25,
    },
  });
  expect([rateIn(-0.25, "kg"), rateOut("−250", "kg"), rateIn(null, "lb")]).toEqual([
    "-250",
    -0.25,
    "",
  ]);
  expect(phasesWithout([{ id: "a" }, { id: "b" }, 3], "a")).toEqual([{ id: "b" }, 3]);
});

test("the body editor saves what is valid, in kg, and names the first problem", () => {
  const empty = bodyForm(null, 80, "kg", "2026-12-20");
  expect(empty).toMatchObject({ date: "2026-12-20", weight: "80", fat: "", notes: "" });
  const save = (patch: Partial<BodyForm>, photo: string | null = null) =>
    savedBodyEntry({ ...empty, ...patch }, "kg", "2026-12-20", photo, 5);
  expect(save({ date: "20.12.2026" })).toEqual({ problem: "badDate" });
  expect(save({ date: "2026-12-21" })).toEqual({ problem: "futureDate" });
  expect(save({ sizes: { waistCm: "abc" } })).toEqual({ problem: "measureRange" });
  expect(save({ sizes: { waistCm: "301" } })).toEqual({ problem: "measureRange" });
  expect(save({ weight: "5" })).toEqual({ problem: "weightRange" });
  expect(save({ fat: "71" })).toEqual({ problem: "fatRange" });
  expect(save({ weight: "" })).toEqual({ problem: "needValue" });
  expect(save({ weight: "" }, "p1").fields).toMatchObject({ bodyWeightKg: null, photoId: "p1" });
  expect(save({ weight: "80,456", fat: "15,5", sizes: { waistCm: "82" }, notes: " ok " })).toEqual({
    fields: {
      date: "2026-12-20",
      bodyWeightKg: 80.46,
      bodyFatPct: 15.5,
      measurements: {
        chestCm: null,
        waistCm: 82,
        hipCm: null,
        armCm: null,
        thighCm: null,
        shoulderCm: null,
        neckCm: null,
        calfCm: null,
      },
      photoUrl: null,
      photoId: null,
      notes: "ok",
      createdAt: 5,
    },
  });
  const lb = savedBodyEntry({ ...empty, weight: "200" }, "lb", "2026-12-20", null, 5);
  expect(lb.fields?.bodyWeightKg).toBe(90.72);
  const entry = {
    date: "2026-12-01",
    bodyWeightKg: 79.5,
    bodyFatPct: 14.2,
    measurements: new Map([["armCm", 38.5]]),
    notes: "n",
  };
  expect(bodyForm(entry, 80, "kg", "2026-12-20")).toMatchObject({
    date: "2026-12-01",
    weight: "79,5",
    fat: "14,2",
    sizes: { armCm: "38,5", waistCm: "" },
    notes: "n",
  });
});

test("the rate goal editor suggests, keeps typed ranges and saves in order", () => {
  expect(rateForm({}, "kg")).toEqual({ type: "", min: "", max: "" });
  const stored = rateForm({ bwRate: { type: "cut", min: -0.5, max: -0.25 } }, "kg");
  expect(stored).toEqual({ type: "cut", min: "-500", max: "-250" });
  // the suggested cut range follows to bulk; a typed range stays
  expect(pickRateGoal(stored, "bulk", "kg")).toEqual({ type: "bulk", min: "0", max: "200" });
  const typed = { type: "cut", min: "-300", max: "-100" } as const;
  expect(pickRateGoal(typed, "bulk", "kg")).toEqual({ ...typed, type: "bulk" });
  expect(pickRateGoal({ type: "", min: "", max: "" }, "maintain", "kg").min).toBe("-200");
  expect(savedRate({ type: "", min: "1", max: "" }, "kg")).toEqual({ bwRate: null });
  expect(savedRate({ type: "cut", min: " ", max: "" }, "kg")).toEqual({ problem: "body.rateNeed" });
  expect(savedRate({ type: "cut", min: "-100", max: "" }, "kg")).toEqual({
    problem: "phase.needBoth",
  });
  expect(savedRate({ type: "cut", min: "−100", max: "-400" }, "kg")).toEqual({
    bwRate: { type: "cut", min: -0.4, max: -0.1 },
  });
  expect([rateState(0.1, null), rateState(-0.5, { lo: -0.4, hi: 0 })]).toEqual(["none", "low"]);
  expect([rateState(0, { lo: -0.4, hi: 0 }), rateState(0.1, { lo: -0.4, hi: 0 })]).toEqual([
    "ok",
    "high",
  ]);
  expect([goalWeightOut("75,5", "kg"), goalWeightOut("20", "kg"), goalWeightOut("", "kg")]).toEqual(
    [75.5, null, null],
  );
  expect(goalWeightOut("165", "lb")).toBeCloseTo(74.84, 2);
  expect([
    rateText(0.15, "kg", fixed),
    rateText(-0.25, "lb", fixed),
    rateText(0, "kg", fixed),
  ]).toEqual(["+150 g", "−0.55 lb", "0 g"]);
});

const fixed = (v: number, d: number) => v.toFixed(d);

const entry = (date: string, kg: number | null, pct: number | null, m: [Measure, number][]) => ({
  date,
  bodyWeightKg: kg,
  bodyFatPct: pct,
  measurements: new Map(m),
});

test("body fat, lean mass, measurements and ratios from the entries", () => {
  const entries = [
    entry("2026-11-02", 80, 20, [
      ["waistCm", 90],
      ["hipCm", 100],
    ]),
    entry("2026-11-09", null, 19, [["waistCm", 88]]),
    entry("2026-11-16", 79, null, [["shoulderCm", 120]]),
  ];
  const { fat, lean } = fatSeries(entries, mon, mon + 10);
  expect(fat).toEqual([
    { x: mon, y: 20 },
    { x: mon + 7, y: 19 },
  ]);
  // lean mass needs the weight of the same entry
  expect(lean).toEqual([{ x: mon, y: 64 }]);
  expect(fatSeries(entries, mon + 1, mon + 5).fat).toEqual([]);
  expect(measureSeries(entries, mon, mon + 30).map((s) => [s.k, s.data.length])).toEqual([
    ["waistCm", 2],
    ["hipCm", 1],
    ["shoulderCm", 1],
  ]);
  // the latest of each measurement, even from different entries
  const r = bodyRatios(entries, "m");
  expect(r.waistHip).toBeCloseTo(0.88, 6);
  expect(r.shoulderWaist).toBeCloseTo(120 / 88, 6);
  expect([r.waistHipHealthy, bodyRatios(entries, "f").waistHipHealthy, r.armThigh]).toEqual([
    true,
    false,
    null,
  ]);
});

test("a saved entry writes its new photo or moves its photo to the new date", () => {
  expect(photoPut("e1", null, "2026-11-02", null, undefined, 5)).toBeNull();
  expect(photoPut("e1", "p1", "2026-11-02", "data:x", undefined, 5)).toEqual({
    key: "photos/p1",
    fields: { date: "2026-11-02", data: "data:x", entryId: "e1", createdAt: 5 },
  });
  const raw = { date: "2026-11-01", data: "data:y", entryId: "e1", createdAt: 1 };
  expect(photoPut("e1", "p1", "2026-11-01", null, raw, 5)).toBeNull();
  expect(photoPut("e1", "p1", "2026-11-02", null, raw, 5)?.fields).toEqual({
    ...raw,
    date: "2026-11-02",
  });
});

test("a comparison starts with the photo against the first other one, older first", () => {
  const photos = [
    { id: "a", date: "2026-01-01" },
    { id: "b", date: "2026-02-01" },
    { id: "c", date: "2026-03-01" },
  ];
  expect(comparePair(photos, "c")).toEqual({ before: "a", after: "c" });
  expect(comparePair(photos, "a")).toEqual({ before: "a", after: "b" });
  expect(comparePair(photos, "gone")).toEqual({ before: "a", after: "c" });
  expect(comparePair([], "a")).toEqual({ before: "", after: "" });
});
