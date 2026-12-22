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
  bodyEntryLabel,
  bodyForm,
  savedBodyEntry,
  type BodyForm,
  goalWeightOut,
  pickRateGoal,
  rateForm,
  rateState,
  rateText,
  savedRate,
} from "./body.ts";
import { dayNumber } from "./dates.ts";
import { formatter } from "./format.ts";
import type { JsonObject } from "./json.ts";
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
  expect([rateIn(-0.25, "kg", "de"), rateOut("−250", "kg"), rateIn(null, "lb", "de")]).toEqual([
    "-250",
    -0.25,
    "",
  ]);
  expect(phasesWithout([{ id: "a" }, { id: "b" }, 3], "a")).toEqual([{ id: "b" }, 3]);
});

test("the body editor saves what is valid, in kg, keeps what it does not show, and names the first problem", () => {
  const empty = bodyForm(null, 80, "kg", "2026-12-20", "de");
  expect(empty).toEqual({ date: "2026-12-20", weight: "80", notes: "" });
  const save = (patch: Partial<BodyForm>, raw?: JsonObject) =>
    savedBodyEntry({ ...empty, ...patch }, "kg", "2026-12-20", raw, 5);
  expect(save({ date: "20.12.2026" })).toEqual({ problem: "badDate" });
  expect(save({ date: "2026-12-21" })).toEqual({ problem: "futureDate" });
  expect(save({ weight: "5" })).toEqual({ problem: "weightRange" });
  expect(save({ weight: "" })).toEqual({ problem: "needValue" });
  expect(save({ weight: "80,456", notes: " ok " })).toEqual({
    fields: {
      date: "2026-12-20",
      bodyWeightKg: 80.46,
      bodyFatPct: null,
      measurements: null,
      photoUrl: null,
      photoId: null,
      notes: "ok",
      createdAt: 5,
    },
  });
  // body fat, measurements and a photo from the former app survive an edit, and count as a value
  const old = {
    date: "2026-12-01",
    bodyWeightKg: 79.5,
    bodyFatPct: 14.2,
    measurements: { armCm: 38.5 },
    photoId: "p1",
    notes: "n",
    createdAt: 1,
  };
  expect(save({ weight: "79" }, old).fields).toEqual({
    ...old,
    photoUrl: null,
    date: "2026-12-20",
    bodyWeightKg: 79,
    notes: "",
    createdAt: 5,
  });
  expect(save({ weight: "" }, { bodyFatPct: 14.2 }).fields).toMatchObject({ bodyWeightKg: null });
  const lb = savedBodyEntry({ ...empty, weight: "200" }, "lb", "2026-12-20", undefined, 5);
  expect(lb.fields?.bodyWeightKg).toBe(90.72);
  expect(
    bodyForm({ date: "2026-12-01", bodyWeightKg: 79.5, notes: "n" }, 80, "kg", "", "de"),
  ).toEqual({
    date: "2026-12-01",
    weight: "79,5",
    notes: "n",
  });
  const f = formatter("en", "kg");
  expect([
    bodyEntryLabel(f, { bodyWeightKg: 80, notes: "ok" }),
    bodyEntryLabel(f, { bodyWeightKg: null, notes: "" }),
  ]).toEqual([`${f.weight(80)} · ok`, "–"]);
});

test("the rate goal editor suggests, keeps typed ranges and saves in order", () => {
  expect(rateForm({}, "kg", "de")).toEqual({ type: "", min: "", max: "" });
  const stored = rateForm({ bwRate: { type: "cut", min: -0.5, max: -0.25 } }, "kg", "de");
  expect(stored).toEqual({ type: "cut", min: "-500", max: "-250" });
  // the suggested cut range follows to bulk; a typed range stays
  expect(pickRateGoal(stored, "bulk", "kg", "de")).toEqual({ type: "bulk", min: "0", max: "200" });
  const typed = { type: "cut", min: "-300", max: "-100" } as const;
  expect(pickRateGoal(typed, "bulk", "kg", "de")).toEqual({ ...typed, type: "bulk" });
  expect(pickRateGoal({ type: "", min: "", max: "" }, "maintain", "kg", "de").min).toBe("-200");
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
