import { validBodyWeight } from "./body.ts";
import type { JsonObject } from "./json.ts";
import type { Language } from "./i18n.ts";
import { decimalText, fromUnit, parseNumber, toUnit, type Unit } from "./units.ts";

export type WorkoutMetaForm = {
  name: string;
  date: string;
  time: string;
  hours: string;
  minutes: string;
  weight: string;
  notes: string;
};

const text = (value: unknown) => (typeof value === "string" ? value : "");
const pad = (n: number) => String(n).padStart(2, "0");

/** The edit form of a saved workout: name, date, start time, duration, body weight and note. */
export function workoutMetaForm(
  fields: JsonObject,
  unit: Unit,
  language: Language,
): WorkoutMetaForm {
  const started =
    typeof fields.startedAt === "number" && fields.startedAt ? new Date(fields.startedAt) : null;
  const minutes = Math.round(
    (typeof fields.durationSec === "number" ? fields.durationSec : 0) / 60,
  );
  const kg = typeof fields.bodyWeightKg === "number" ? fields.bodyWeightKg : null;
  return {
    name: text(fields.name) || text(fields.planDayName),
    date: text(fields.date),
    time: started ? `${pad(started.getHours())}:${pad(started.getMinutes())}` : "",
    hours: String(Math.floor(minutes / 60)),
    minutes: String(minutes % 60),
    weight: decimalText(kg === null ? null : Math.round(toUnit(kg, unit) * 100) / 100, language),
    notes: text(fields.notes),
  };
}

/** The saved workout with the form applied, or the message key of what is wrong: no future or
 * malformed date, a duration of up to 24 h, a body weight in range. The start keeps its time of
 * day when the form leaves the time empty, else noon. */
export function workoutMetaFields(
  fields: JsonObject,
  form: WorkoutMetaForm,
  unit: Unit,
  today: string,
  now: number,
  untitled: string,
) {
  const date = form.date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return { error: "wd.badDate" } as const;
  const seconds = Math.round(
    ((parseNumber(form.hours) ?? 0) * 60 + (parseNumber(form.minutes) ?? 0)) * 60,
  );
  if (seconds <= 0 || seconds > 24 * 3600) return { error: "wd.badDuration" } as const;
  const start = new Date(`${date}T00:00`);
  const time = /^(\d{1,2}):(\d{2})/.exec(form.time.trim());
  const before =
    typeof fields.startedAt === "number" && fields.startedAt ? new Date(fields.startedAt) : null;
  if (time) start.setHours(Number(time[1]), Number(time[2]), 0, 0);
  else if (before) start.setHours(before.getHours(), before.getMinutes(), 0, 0);
  else start.setHours(12, 0, 0, 0);
  const weight = parseNumber(form.weight);
  const kg = weight ? Math.round(fromUnit(weight, unit) * 100) / 100 : null;
  if (kg !== null && !validBodyWeight(kg)) return { error: "wd.badWeight" } as const;
  return {
    fields: Object.assign({}, fields, {
      date,
      startedAt: start.getTime(),
      endedAt: start.getTime() + seconds * 1000,
      durationSec: seconds,
      durationEstimated: false,
      name: form.name.trim() || text(fields.name) || untitled,
      notes: form.notes.trim(),
      bodyWeightKg: kg,
    }),
  };
}
