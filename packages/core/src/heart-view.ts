import { dayNumber, weekStartOf } from "./dates.ts";
import type { Draft } from "./draft.ts";
import { kindOf } from "./exercises.ts";
import {
  ageOf,
  cardioItems,
  heartPlanOf,
  maxHeartRate,
  planWeek,
  restingAt,
  restingNow,
  vo2Class,
  vo2Estimate,
  zonesOf,
} from "./heart.ts";
import type { Model } from "./model.ts";

/** Everything the heart views derive from the model at a day. */
export function heartOf(model: Model, today: number, draft: Draft | null) {
  const settings = model.settingsFields;
  const year = new Date(today * 864e5).getUTCFullYear();
  const age = ageOf(settings, year);
  const max = maxHeartRate(settings, year);
  const rates = model.restingRates;
  const now = restingNow(rates, today);
  const zones = max ? zonesOf(max.bpm, now ? now.base : null) : null;
  const bounds = zones ? zones.map((z) => z.hi) : null;
  const estimates = max
    ? rates.map((r) => ({ x: r.day, y: vo2Estimate(max.bpm, restingAt(rates, r.day) ?? r.bpm) }))
    : [];
  const measured = model.heartEntries.flatMap((h) =>
    h.vo2 ? [{ x: dayNumber(h.date), y: h.vo2 }] : [],
  );
  const lastEstimate = estimates.at(-1);
  const lastMeasured = measured.at(-1);
  const vo2 =
    lastMeasured && (!lastEstimate || lastMeasured.x >= lastEstimate.x)
      ? { v: lastMeasured.y, day: lastMeasured.x, estimated: false }
      : lastEstimate
        ? { v: lastEstimate.y, day: lastEstimate.x, estimated: true }
        : null;
  const isCardio = (id: string) => kindOf(model.exerciseById.get(id)) === "cardio";
  const sources = [
    ...model.workouts,
    ...(draft && !draft.editing
      ? [
          {
            id: draft.id,
            date: draft.date,
            entries: draft.entries.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })),
          },
        ]
      : []),
  ];
  const items = (from: number, to: number) =>
    cardioItems(sources, from, to, isCardio, bounds, dayNumber);
  const plan = heartPlanOf(settings);
  const week = weekStartOf(today, model.settings.weekStart);
  const thisWeek = items(week, week + 6);
  return {
    age,
    max,
    rates,
    now,
    zones,
    estimates,
    measured,
    vo2,
    vo2Class: vo2 ? vo2Class(vo2.v, age, settings.sex) : null,
    items,
    plan,
    planWeek: plan ? { ...planWeek(thisWeek), plan } : null,
    thisWeek,
  };
}
