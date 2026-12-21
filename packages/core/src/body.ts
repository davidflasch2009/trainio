import { dayNumber, isDay, weekStartOf, type WeekStart } from "./dates.ts";
import { keyOf, type Put } from "./docs.ts";
import type { Format } from "./format.ts";
import type { Translate } from "./i18n.ts";
import { isObject, type Json, type JsonObject } from "./json.ts";
import type { Phase, PhaseType } from "./progress.ts";
import { linearRegression } from "./strength.ts";
import { fromUnit, parseNumber, toUnit, weightInput, type Unit } from "./units.ts";

/** Body measurements in cm, as legacy stores them. */
export const measures = [
  "chestCm",
  "waistCm",
  "hipCm",
  "armCm",
  "thighCm",
  "shoulderCm",
  "neckCm",
  "calfCm",
] as const;
export type Measure = (typeof measures)[number];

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
export const rateIn = (kg: number | null, unit: Unit) =>
  kg === null
    ? ""
    : unit === "kg"
      ? String(Math.round(kg * 1000))
      : String(Math.round(toUnit(kg, unit) * 100) / 100).replace(".", ",");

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
export function rateForm(settings: JsonObject, unit: Unit): RateForm {
  const g = generalRate(settings);
  return g
    ? { type: g.type ?? "maintain", min: rateIn(g.lo, unit), max: rateIn(g.hi, unit) }
    : { type: "", min: "", max: "" };
}

/** Picks a goal: a range left empty or as the last goal suggested takes the new goal's range. */
export function pickRateGoal(form: RateForm, next: RateGoal | "", unit: Unit): RateForm {
  const prev = form.type ? rateDefaults[form.type] : null;
  const to = rateDefaults[next || "other"];
  const untouched =
    (!form.min && !form.max) ||
    (prev && form.min === rateIn(prev[0], unit) && form.max === rateIn(prev[1], unit));
  return untouched
    ? { type: next, min: to ? rateIn(to[0], unit) : "", max: to ? rateIn(to[1], unit) : "" }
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

export type BodyForm = {
  date: string;
  weight: string;
  fat: string;
  sizes: Partial<Record<Measure, string>>;
  notes: string;
};

const decimal = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

/** The editor's fields for an entry, or for a new one on `today` with the last weight. */
export const bodyForm = (
  entry: {
    date: string;
    bodyWeightKg: number | null;
    bodyFatPct: number | null;
    measurements: ReadonlyMap<string, number>;
    notes: string;
  } | null,
  lastKg: number | null,
  unit: Unit,
  today: string,
): BodyForm => ({
  date: entry?.date ?? today,
  weight: weightInput(entry ? entry.bodyWeightKg : lastKg, unit),
  fat: decimal(entry?.bodyFatPct ?? null),
  sizes: Object.fromEntries(measures.map((k) => [k, decimal(entry?.measurements.get(k) ?? null)])),
  notes: entry?.notes ?? "",
});

/** A body entry's stored fields from the editor, or why it cannot be saved. A photo counts as
 *  a value, so an entry may hold only a photo. */
export function savedBodyEntry(
  form: BodyForm,
  unit: Unit,
  today: string,
  photoId: string | null,
  createdAt: number,
) {
  if (!isDay(form.date)) return { problem: "badDate" } as const;
  if (form.date > today) return { problem: "futureDate" } as const;
  const sizes: Record<string, number | null> = {};
  for (const k of measures) {
    const text = (form.sizes[k] ?? "").trim();
    const v = text ? parseNumber(text) : null;
    if (text && (v === null || v <= 0 || v > 300)) return { problem: "measureRange" } as const;
    sizes[k] = v;
  }
  const any = Object.values(sizes).some((v) => v !== null);
  const w = parseNumber(form.weight);
  const kg = w === null ? null : Math.round(fromUnit(w, unit) * 100) / 100;
  if (kg !== null && !validBodyWeight(kg)) return { problem: "weightRange" } as const;
  const fat = parseNumber(form.fat);
  if (fat !== null && (fat < 0 || fat > 70)) return { problem: "fatRange" } as const;
  const notes = form.notes.trim();
  if (kg === null && fat === null && !any && !photoId && !notes)
    return { problem: "needValue" } as const;
  return {
    fields: {
      date: form.date,
      bodyWeightKg: kg,
      bodyFatPct: fat,
      measurements: any ? sizes : null,
      photoUrl: null,
      photoId,
      notes,
      createdAt,
    },
  } as const;
}

/** One line about an entry for the list: weight, body fat and how many measurements, as far as
 *  they are switched on, and the notes. */
export const bodyEntryLabel = (
  t: Translate,
  f: Format,
  p: {
    bodyWeightKg: number | null;
    bodyFatPct: number | null;
    measurements: ReadonlyMap<string, number>;
    notes: string;
  },
  shown: { fat: boolean; measures: boolean },
) =>
  [
    p.bodyWeightKg ? f.weight(p.bodyWeightKg) : "",
    shown.fat && p.bodyFatPct ? t("body.fatShort", { pct: f.number(p.bodyFatPct, 1) }) : "",
    shown.measures && p.measurements.size
      ? t("body.sizes", { n: measures.filter((k) => p.measurements.get(k)).length })
      : "",
    p.notes,
  ]
    .filter(Boolean)
    .join(" · ") || "–";

type BodyEntryValues = {
  date: string;
  bodyWeightKg: number | null;
  bodyFatPct: number | null;
  measurements: ReadonlyMap<string, number>;
};

/** Body fat and lean mass (kg) over the days `from`–`to`. */
export function fatSeries(entries: readonly BodyEntryValues[], from: number, to: number) {
  const fat = entries.flatMap((p) => {
    const x = dayNumber(p.date);
    return p.bodyFatPct && p.bodyFatPct > 0 && x >= from && x <= to
      ? [{ x, pct: p.bodyFatPct, kg: p.bodyWeightKg }]
      : [];
  });
  return {
    fat: fat.map((p) => ({ x: p.x, y: p.pct })),
    lean: fat.flatMap((p) => (p.kg ? [{ x: p.x, y: p.kg * (1 - p.pct / 100) }] : [])),
  };
}

/** Each measurement taken over the days `from`–`to`, in cm. */
export const measureSeries = (entries: readonly BodyEntryValues[], from: number, to: number) =>
  measures.flatMap((k) => {
    const data = entries.flatMap((p) => {
      const x = dayNumber(p.date);
      const y = p.measurements.get(k) ?? 0;
      return y > 0 && x >= from && x <= to ? [{ x, y }] : [];
    });
    return data.length ? [{ k, data }] : [];
  });

/** The ratios of the latest measurements; waist to hip is healthy below 0.85 (women) or 0.9. */
export function bodyRatios(entries: readonly BodyEntryValues[], sex: Json | undefined) {
  const latest = (k: Measure) =>
    entries.findLast((p) => (p.measurements.get(k) ?? 0) > 0)?.measurements.get(k) ?? null;
  const ratio = (a: Measure, b: Measure) => {
    const x = latest(a);
    const y = latest(b);
    return x && y ? x / y : null;
  };
  const waistHip = ratio("waistCm", "hipCm");
  return {
    shoulderWaist: ratio("shoulderCm", "waistCm"),
    waistHip,
    waistHipHealthy: waistHip === null ? null : waistHip < (sex === "f" ? 0.85 : 0.9),
    armThigh: ratio("armCm", "thighCm"),
  };
}

/** The photo doc a saved entry writes: a new photo, or its photo moved to the entry's new date. */
export function photoPut(
  entryId: string,
  photoId: string | null,
  date: string,
  photo: string | null,
  raw: JsonObject | undefined,
  now: number,
): Put | null {
  if (!photoId) return null;
  const key = keyOf("photos", photoId);
  if (photo) return { key, fields: { date, data: photo, entryId, createdAt: now } };
  return raw && raw.date !== date ? { key, fields: { ...raw, date } } : null;
}

/** The photos a comparison starts with: this one, against the first other one, older first. */
export function comparePair(photos: readonly { id: string; date: string }[], id: string) {
  let after = photos.find((p) => p.id === id) ?? photos.at(-1);
  let before = photos[0]?.id === after?.id ? (photos[1] ?? photos[0]) : photos[0];
  if (before && after && before.date > after.date) [before, after] = [after, before];
  return { before: before?.id ?? "", after: after?.id ?? "" };
}
