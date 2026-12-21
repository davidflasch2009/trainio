import { weekday } from "./dates.ts";
import { isUnilateral, kindOf, type Exercise } from "./exercises.ts";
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

type Defaults = { defSets: number; defReps: string; defaultRestSec: number };

/** A new row of the workout editor: cardio gets one block, the rest the user's defaults. */
export const templateRow = (exercise: Exercise | undefined, defaults: Defaults) =>
  kindOf(exercise) === "cardio"
    ? { sets: 1, reps: "", restSec: 0, notes: "", uni: null }
    : {
        sets: defaults.defSets,
        reps: kindOf(exercise) === "sec" ? "60" : defaults.defReps,
        restSec: defaults.defaultRestSec,
        notes: "",
        uni: exercise ? isUnilateral(exercise) : false,
      };

/** Whether a row is trained one side at a time: its own choice, else the exercise's. */
export const rowUni = (row: Pick<TemplateExercise, "uni">, exercise: Exercise | undefined) =>
  row.uni ?? (exercise ? isUnilateral(exercise) : false);

/** The stored fields of a workout, or the message key of why it cannot be saved. */
export function templateFields(
  name: string,
  rows: readonly TemplateExercise[],
  exercise: (id: string) => Exercise | undefined,
  defaultRestSec: number,
  createdAt: number,
  now: number,
) {
  const trimmed = name.trim();
  if (!trimmed) return { error: "tpl.nameMissing" } as const;
  if (!rows.length) return { error: "tpl.noExercises" } as const;
  return {
    fields: {
      name: trimmed,
      exercises: rows.map((x) => ({
        exerciseId: x.exerciseId,
        sets: Math.max(1, x.sets || 1),
        reps: x.reps,
        restSec: x.restSec || defaultRestSec,
        notes: x.notes,
        uni: rowUni(x, exercise(x.exerciseId)),
      })),
      createdAt: createdAt || now,
    },
  };
}

/** The stored fields of a weekly plan, or the message key of why it cannot be saved; days with
 * a workout that no longer exists become rest days. */
export function planFields(
  name: string,
  schedule: readonly (string | null)[],
  exists: (id: string | null) => boolean,
  createdAt: number,
  now: number,
) {
  const trimmed = name.trim();
  if (!trimmed) return { error: "tpl.nameMissing" } as const;
  if (!schedule.some(exists)) return { error: "plan.noWorkoutDay" } as const;
  return {
    fields: {
      name: trimmed,
      schedule: schedule.map((x) => (exists(x) ? x : null)),
      isCustom: true,
      createdAt: createdAt || now,
    },
  };
}

/** A plan's days without this workout, for deleting it. */
export const withoutTemplate = (schedule: readonly (string | null)[], id: string) =>
  schedule.map((x) => (x === id ? null : x));

/** A workout's or plan's fields under a new name, for duplicating it. */
export const copyOf = (fields: JsonObject, name: string, now: number): JsonObject => ({
  ...fields,
  name,
  createdAt: now,
});

/** The plans that schedule this workout, with those days emptied, for deleting it. */
export const plansWithout = (plans: readonly Plan[], templateId: string) =>
  plans
    .filter((p) => p.schedule.includes(templateId))
    .map((p) => ({ id: p.id, schedule: withoutTemplate(p.schedule, templateId) }));

/** The active plan after deleting one: another plan ("" when none is left), or null when the
 *  deleted plan was not the active one. */
export const activeAfterDelete = (plans: readonly Plan[], deletedId: string, activeId: string) =>
  activeId === deletedId ? (plans.find((p) => p.id !== deletedId)?.id ?? "") : null;

/** A workout's stored fields without this exercise, for deleting the exercise. */
export const withoutExercise = (fields: JsonObject, exerciseId: string): JsonObject => ({
  ...fields,
  exercises: Array.isArray(fields.exercises)
    ? fields.exercises.filter((x) => !(isObject(x) && x.exerciseId === exerciseId))
    : [],
});
