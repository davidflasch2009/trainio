import { formatClock } from "./dates.ts";
import { goalWeight, stepOnGrid, workSets, type DraftEntry, type Goal } from "./draft.ts";
import type { Language, Translate } from "./i18n.ts";
import { parseRange } from "./records.ts";
import type { Settings } from "./settings.ts";
import { decimalText, fromUnit, parseNumber, toUnit } from "./units.ts";

/** The goal editor of an exercise in the running workout, the weight in the user's unit. */
export type EntryGoal = {
  sets: number;
  low: number;
  high: number | null;
  weight: number | null;
  rest: number;
  note: string;
  apply: boolean;
};
export type EntryGoalField = "sets" | "low" | "high" | "weight" | "rest";

export const quickRanges = {
  sec: [[30], [45], [60], [90]],
  reps: [[5], [8], [10], [12], [6, 8], [8, 12], [12, 15]],
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The editor's start: the entry's target, else its sets, else 3 × 8 (or 60 s). */
export function entryGoalOf(en: DraftEntry, sec: boolean, settings: Settings): EntryGoal {
  const ws = workSets(en);
  const [low0, high0] = parseRange(en.target.reps) ?? [0, 0];
  const first = ws.find((s) => (sec ? s.durationSec : s.reps) !== null);
  const weight = goalWeight(en);
  return {
    sets: Math.max(1, ws.length || en.target.sets || 3),
    low: low0 || (first ? ((sec ? first.durationSec : first.reps) ?? 0) : sec ? 60 : 8),
    high: high0 && high0 !== low0 ? high0 : null,
    weight: weight === null ? null : Math.round(toUnit(weight, settings.unit) * 100) / 100,
    rest: en.target.restSec || settings.defaultRestSec,
    note: en.note,
    apply: true,
  };
}

/** − / + on a field: sets not below those done, reps in steps (5 s for seconds), the weight on
 * the weight grid, the rest in 15 s; a "to" not above "from" is dropped. */
export function bumpEntryGoal(
  g: EntryGoal,
  field: EntryGoalField,
  d: 1 | -1,
  ctx: { sec: boolean; done: number; weightSteps: number },
): EntryGoal {
  const step = ctx.sec ? 5 : 1;
  if (field === "sets") return { ...g, sets: clamp(g.sets + d, Math.max(1, ctx.done), 20) };
  if (field === "low") return { ...g, low: Math.max(1, (g.low || 0) + d * step) };
  if (field === "weight") return { ...g, weight: stepOnGrid(g.weight ?? 0, d, ctx.weightSteps) };
  if (field === "rest") return { ...g, rest: clamp(g.rest + d * 15, 0, 900) };
  const high = g.high === null ? (d > 0 ? g.low + step : null) : g.high + d * step;
  return { ...g, high: high !== null && high <= g.low ? null : high };
}

/** A typed field; the rest takes "1:30" or seconds. */
export function typeEntryGoal(
  g: EntryGoal,
  field: EntryGoalField,
  text: string,
  done: number,
): EntryGoal {
  if (field === "rest") {
    const parts = text.split(":");
    const seconds =
      parts.length > 1 ? (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0) : parseNumber(text);
    return seconds === null ? g : { ...g, rest: clamp(Math.round(seconds), 0, 900) };
  }
  const v = parseNumber(text);
  if (field === "weight") return { ...g, weight: v === null ? null : Math.max(0, v) };
  if (field === "sets") return { ...g, sets: clamp(Math.round(v || 1), Math.max(1, done), 20) };
  if (field === "high") return { ...g, high: v && v > g.low ? Math.round(v) : null };
  return v ? { ...g, low: Math.max(1, Math.round(v)) } : g;
}

/** A field as its input shows it. */
export const entryGoalText = (g: EntryGoal, field: EntryGoalField, language: Language) =>
  field === "rest"
    ? formatClock(g.rest)
    : field === "weight"
      ? decimalText(g.weight, language)
      : String(g[field] ?? "");

/** "4 × 8–12 @ 80 kg · 2:00 Pause". */
export const entryGoalSummary = (
  g: EntryGoal,
  sec: boolean,
  unit: string,
  t: Translate,
  language: Language,
) =>
  `${g.sets} × ${g.low}${g.high ? `–${g.high}` : ""}${sec ? " s" : ""}${g.weight ? ` @ ${decimalText(g.weight, language)} ${unit}` : ""} · ${t("goal.summaryRest", { clock: formatClock(g.rest) })}`;

/** What `applyGoal` takes. */
export const entryGoalApplied = (g: EntryGoal, settings: Settings): Goal => ({
  sets: g.sets,
  low: g.low,
  high: g.high,
  weightKg: g.weight === null ? null : fromUnit(g.weight, settings.unit),
  restSec: g.rest,
  note: g.note.trim(),
  apply: g.apply,
});
