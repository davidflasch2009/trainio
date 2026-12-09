import { weekday } from "./dates.ts";
import { isObject, text, type JsonObject } from "./json.ts";
import { parseNumber } from "./units.ts";

export type TemplateExercise = {
  exerciseId: string;
  sets: number;
  reps: string;
  restSec: number;
  notes: string;
  uni: boolean | null;
};

export type Template = {
  id: string;
  name: string;
  exercises: TemplateExercise[];
  createdAt: number;
};

export type Plan = { id: string; name: string; schedule: (string | null)[]; createdAt: number };

const count = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : Number(value) || 0;

export const templateOf = (id: string, fields: JsonObject): Template => ({
  id,
  name: text(fields.name),
  createdAt: count(fields.createdAt),
  exercises: (Array.isArray(fields.exercises) ? fields.exercises.filter(isObject) : []).flatMap(
    (x) => {
      const exerciseId = text(x.exerciseId);
      if (!exerciseId) return [];
      return [
        {
          exerciseId,
          sets: count(x.sets),
          reps: typeof x.reps === "number" ? String(x.reps) : text(x.reps),
          restSec: count(x.restSec),
          notes: text(x.notes),
          uni: typeof x.uni === "boolean" ? x.uni : null,
        },
      ];
    },
  ),
});

export const planOf = (id: string, fields: JsonObject): Plan | null => {
  const days = fields.schedule;
  if (!Array.isArray(days)) return null;
  const schedule = Array.from({ length: 7 }, (_, i) => {
    const day = days[i];
    return typeof day === "string" && day ? day : null;
  });
  return { id, name: text(fields.name), schedule, createdAt: count(fields.createdAt) };
};

export const mondayIndex = (day: number) => (weekday(day) + 6) % 7;

export function nextPlanDay(
  plan: Plan,
  templates: ReadonlyMap<string, Template>,
  today: number,
  doneToday: boolean,
) {
  for (let inDays = 0; inDays < 7; inDays++) {
    if (inDays === 0 && doneToday) continue;
    const dow = mondayIndex(today + inDays);
    const id = plan.schedule[dow];
    const template = id ? templates.get(id) : undefined;
    if (template) return { template, dow, inDays };
  }
  return null;
}

export const plannedDays = (plan: Plan, templates: ReadonlyMap<string, Template>) =>
  plan.schedule.filter((id) => id !== null && templates.has(id)).length;

export const templateSets = (template: Template, isCardio: (exerciseId: string) => boolean) =>
  template.exercises.reduce((sum, x) => sum + (isCardio(x.exerciseId) ? 0 : x.sets), 0);

export const templateMinutes = (
  template: Template,
  isCardio: (exerciseId: string) => boolean,
  defaultRestSec: number,
) =>
  Math.round(
    template.exercises.reduce(
      (sum, x) =>
        sum +
        (isCardio(x.exerciseId)
          ? (parseNumber(x.reps) || 20) * 60
          : x.sets * (45 + (x.restSec || defaultRestSec))),
      0,
    ) / 60,
  ) + (template.exercises.length ? 5 : 0);
