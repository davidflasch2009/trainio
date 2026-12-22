import { isDay, weekStartOf, type WeekStart } from "./dates.ts";
import type { Format } from "./format.ts";
import { isObject, type Json, type JsonObject } from "./json.ts";
import type { Phase, PhaseType } from "./progress.ts";
import { linearRegression } from "./strength.ts";
import { decimalText, fromUnit, parseNumber, toUnit, weightInput, type Unit } from "./units.ts";
import type { Language } from "./i18n.ts";

/** A plausible body weight in kg; it holds for every unit (convert first, then check). */
export const bodyWeightMin = 20;
export const bodyWeightMax = 400;
export const validBodyWeight = (kg: number | null) =>
  kg !== null && kg >= bodyWeightMin - 0.005 && kg <= bodyWeightMax + 0.005;

type Point = { day: number; kg: number };

/** Today's weight: it joins today's body entry (the one with a weight first), else starts one. */
export function weightEntry(
  entries: readonly { id: string; date: string; bodyWeightKg: number | null }[],
  fieldsOf: (id: string) => JsonObject | undefined,
  date: string,
  kg: number,
  now: number,
  newId: () => string,
) {
  const same = entries.filter((p) => p.date === date);
  const existing = same.find((p) => p.bodyWeightKg !== null) ?? same[0];
  if (existing)
    return {
      id: existing.id,
      fields: Object.assign({}, fieldsOf(existing.id), { bodyWeightKg: kg }),
    };
  return {
    id: newId(),
    fields: {
      date,
      bodyWeightKg: kg,
      bodyFatPct: null,
      measurements: null,
      photoUrl: null,
      photoId: null,
      notes: "",
      createdAt: now,
    },
  };
}

/** The trend over the points (from 3 points across 2 weeks) and when it reaches the goal, within 2 years. */
export function weightTrend(
  points: readonly Point[],
  goal: number | null,
  latest: Point | null,
  today: number,
) {
  const first = points[0];
  const last = points.at(-1);
  const trend =
    points.length >= 3 && first && last && last.day - first.day >= 14
      ? linearRegression(points.map((p) => ({ x: p.day, y: p.kg })))
      : null;
  let eta: number | null = null;
  if (
    goal &&
    latest &&
    trend &&
    Math.abs(goal - latest.kg) > 0.1 &&
    Math.sign(goal - latest.kg) === Math.sign(trend.slope) &&
    Math.abs(trend.slope) > 1e-4
  ) {
    const days = (goal - latest.kg) / trend.slope;
    if (days > 0 && days < 730) eta = today + Math.round(days);
  }
  return { perWeek: trend ? trend.slope * 7 : null, eta };
}

/** Weekly means against the week before (at most 2 weeks apart), for the weeks from `from` to `to`. */
export function weeklyChanges(
  points: readonly Point[],
  start: WeekStart,
  from: number,
  to: number,
) {
  const weeks = new Map<number, number[]>();
  for (const p of points) {
    const w = weekStartOf(p.day, start);
    weeks.set(w, [...(weeks.get(w) ?? []), p.kg]);
  }
  const means = [...weeks]
    .sort((a, b) => a[0] - b[0])
    .map(([w, v]) => ({ w, kg: v.reduce((s, x) => s + x, 0) / v.length }));
  return means.flatMap((x, i) => {
    const before = means[i - 1];
    if (!before || x.w - before.w > 14 || x.w < weekStartOf(from, start) || x.w > to) return [];
    return [{ w: x.w, d: x.kg - before.kg }];
  });
}

export const rateGoals = ["bulk", "cut", "maintain"] as const;
export type RateGoal = (typeof rateGoals)[number];
/** Weekly weight change by goal, kg from–to. */
export const rateDefaults: Record<PhaseType, readonly [number, number] | null> = {
  bulk: [0, 0.2],
  cut: [-0.5, -0.25],
  maintain: [-0.2, 0.2],
  other: null,
};

/** The general weekly goal from the settings (`bwRate`). */
export function generalRate(settings: JsonObject) {
  const g: Json | undefined = settings.bwRate;
  if (typeof g !== "object" || g === null || Array.isArray(g)) return null;
  const { min, max, type } = g;
  if (typeof min !== "number" || typeof max !== "number") return null;
  return { lo: min, hi: max, type: rateGoals.find((k) => k === type) ?? null };
}

/** The allowed change for the week from `week`: the latest started phase with a range, else the general goal. */
export function rateRuleAt(
  week: number,
  phases: readonly Phase[],
  settings: JsonObject,
  dayOf: (iso: string) => number,
) {
  const phase = phases.find(
    (p) =>
      p.rateMin !== null &&
      p.rateMax !== null &&
      dayOf(p.from) <= week + 6 &&
      (!p.to || dayOf(p.to) >= week),
  );
  if (phase && phase.rateMin !== null && phase.rateMax !== null)
    return { lo: phase.rateMin, hi: phase.rateMax, phase, type: null };
  const g = generalRate(settings);
  return g ? { ...g, phase: null } : null;
}

/** A weekly rate (kg per week) as its field shows it: grams in kg, pounds in lb. */
export const rateIn = (kg: number | null, unit: Unit, language: Language) =>
  kg === null
    ? ""
    : unit === "kg"
      ? String(Math.round(kg * 1000))
      : decimalText(Math.round(toUnit(kg, unit) * 100) / 100, language);

/** A typed weekly rate back in kg per week, or null. */
export const rateOut = (text: string, unit: Unit) => {
  const n = parseNumber(text.replaceAll(/[−–]/g, "-"));
  if (n === null) return null;
  return Math.round((unit === "kg" ? n / 1000 : fromUnit(n, unit)) * 1e4) / 1e4;
};

/** A typed goal weight in kg; anything not above 20 clears the goal. */
export const goalWeightOut = (text: string, unit: Unit) => {
  const n = parseNumber(text);
  return n && n > bodyWeightMin ? Math.round(fromUnit(n, unit) * 100) / 100 : null;
};

export type RateForm = { type: RateGoal | ""; min: string; max: string };

/** The rate goal editor's fields from the settings. */
export function rateForm(settings: JsonObject, unit: Unit, language: Language): RateForm {
  const g = generalRate(settings);
  return g
    ? {
        type: g.type ?? "maintain",
        min: rateIn(g.lo, unit, language),
        max: rateIn(g.hi, unit, language),
      }
    : { type: "", min: "", max: "" };
}

/** Picks a goal: a range left empty or as the last goal suggested takes the new goal's range. */
export function pickRateGoal(
  form: RateForm,
  next: RateGoal | "",
  unit: Unit,
  language: Language,
): RateForm {
  const prev = form.type ? rateDefaults[form.type] : null;
  const to = rateDefaults[next || "other"];
  const untouched =
    (!form.min && !form.max) ||
    (prev &&
      form.min === rateIn(prev[0], unit, language) &&
      form.max === rateIn(prev[1], unit, language));
  return untouched
    ? {
        type: next,
        min: to ? rateIn(to[0], unit, language) : "",
        max: to ? rateIn(to[1], unit, language) : "",
      }
    : { ...form, type: next };
}

/** The `bwRate` setting the editor saves, or the message key of what is wrong. */
export function savedRate(form: RateForm, unit: Unit) {
  if (!form.type) return { bwRate: null };
  if (!form.min.trim() && !form.max.trim()) return { problem: "body.rateNeed" } as const;
  const lo = rateOut(form.min, unit);
  const hi = rateOut(form.max, unit);
  if (lo === null || hi === null) return { problem: "phase.needBoth" } as const;
  const [min, max] = lo <= hi ? [lo, hi] : [hi, lo];
  return { bwRate: { type: form.type, min, max } };
}

/** A weekly rate as text: "+150 g", "−0,25 lb". */
export const rateText = (kg: number, unit: Unit, number: (v: number, digits: number) => string) =>
  `${kg > 0.0005 ? "+" : kg < -0.0005 ? "−" : ""}${unit === "kg" ? `${number(Math.abs(kg) * 1000, 0)} g` : `${number(Math.abs(toUnit(kg, unit)), 2)} lb`}`;

/** Where a week's change sits against its goal range. */
export const rateState = (d: number, rule: { lo: number; hi: number } | null) =>
  !rule ? "none" : d < rule.lo - 1e-6 ? "low" : d > rule.hi + 1e-6 ? "high" : "ok";

export type PhaseForm = {
  type: PhaseType;
  name: string;
  from: string;
  to: string;
  min: string;
  max: string;
};

const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** The phase the editor saves, or the message key of what is wrong; an empty name takes
 * `defaultName`, a rate needs both ends and is put in order. */
export function phaseFromForm(id: string, form: PhaseForm, unit: Unit, defaultName: string) {
  if (!isIso(form.from)) return { error: "phase.needStart" } as const;
  if (form.to && form.to < form.from) return { error: "phase.endBeforeStart" } as const;
  let rate: [number, number] | null = null;
  if (form.min.trim() || form.max.trim()) {
    const lo = rateOut(form.min, unit);
    const hi = rateOut(form.max, unit);
    if (lo === null || hi === null) return { error: "phase.needBoth" } as const;
    rate = lo <= hi ? [lo, hi] : [hi, lo];
  }
  return {
    phase: {
      id,
      name: form.name.trim() || defaultName,
      type: form.type,
      from: form.from,
      to: form.to,
      rateMin: rate ? rate[0] : null,
      rateMax: rate ? rate[1] : null,
    },
  };
}

/** The stored phases without the one with this id. */
export const phasesWithout = (stored: Json | undefined, id: string) =>
  (Array.isArray(stored) ? stored : []).filter((p) => !(isObject(p) && p.id === id));

export type BodyForm = { date: string; weight: string; notes: string };

/** The editor's fields for an entry, or for a new one on `today` with the last weight. */
export const bodyForm = (
  entry: { date: string; bodyWeightKg: number | null; notes: string } | null,
  lastKg: number | null,
  unit: Unit,
  today: string,
  language: Language,
): BodyForm => ({
  date: entry?.date ?? today,
  weight: weightInput(entry ? entry.bodyWeightKg : lastKg, unit, language),
  notes: entry?.notes ?? "",
});

/** A body entry's stored fields from the editor, or why it cannot be saved. Fields the editor
 *  does not show (body fat, measurements, a photo, as the former app stored them) stay. */
export function savedBodyEntry(
  form: BodyForm,
  unit: Unit,
  today: string,
  raw: JsonObject | undefined,
  createdAt: number,
) {
  if (!isDay(form.date)) return { problem: "badDate" } as const;
  if (form.date > today) return { problem: "futureDate" } as const;
  const w = parseNumber(form.weight);
  const kg = w === null ? null : Math.round(fromUnit(w, unit) * 100) / 100;
  if (kg !== null && !validBodyWeight(kg)) return { problem: "weightRange" } as const;
  const notes = form.notes.trim();
  const fields = {
    bodyFatPct: null,
    measurements: null,
    photoUrl: null,
    photoId: null,
    ...raw,
    date: form.date,
    bodyWeightKg: kg,
    notes,
    createdAt,
  };
  if (kg === null && !notes && !fields.bodyFatPct && !fields.measurements && !fields.photoId)
    return { problem: "needValue" } as const;
  return { fields } as const;
}

/** One line about an entry for the list: its weight and notes. */
export const bodyEntryLabel = (f: Format, p: { bodyWeightKg: number | null; notes: string }) =>
  [p.bodyWeightKg ? f.weight(p.bodyWeightKg) : "", p.notes].filter(Boolean).join(" · ") || "–";
