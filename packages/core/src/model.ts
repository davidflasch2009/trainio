import { buildIndex, type ExerciseMeta } from "./analytics.ts";
import { dayNumber, isDay } from "./dates.ts";
import { entriesOf, keyOf, type Fields } from "./docs.ts";
import { exerciseOf, kindOf } from "./exercises.ts";
import { settingsId, settingsOf } from "./settings.ts";
import type { Doc } from "./store.ts";
import { planOf, templateOf, type Plan } from "./templates.ts";
import { workoutOf } from "./workouts.ts";

const models = new WeakMap<readonly Doc<Fields>[], ReturnType<typeof build>>();

const byId = <T extends { id: string }>(list: readonly T[]) => new Map(list.map((x) => [x.id, x]));

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function build(docs: readonly Doc<Fields>[]) {
  const settingsFields = entriesOf(docs, "meta").find((e) => e.id === settingsId)?.fields;
  const settings = settingsOf(settingsFields);
  const exerciseEntries = entriesOf(docs, "exercises");
  const exercises = exerciseEntries.map((e) => exerciseOf(e.id, e.fields));
  const workoutFields = new Map(entriesOf(docs, "workouts").map((e) => [e.id, e.fields]));
  const workouts = [...workoutFields].flatMap(([id, fields]) => {
    const w = workoutOf(id, fields);
    return w ? [w] : [];
  });
  const templates = entriesOf(docs, "templates")
    .map((e) => templateOf(e.id, e.fields))
    .sort((a, b) => a.createdAt - b.createdAt);
  const plans = entriesOf(docs, "plans").flatMap((e) => {
    const p = planOf(e.id, e.fields);
    return p ? [p] : [];
  });
  const meta = new Map<string, ExerciseMeta>(
    exercises.map((e) => [
      e.id,
      { category: e.category, muscleGroups: e.muscleGroups, cardio: kindOf(e) === "cardio" },
    ]),
  );
  const weights = new Map<number, number>();
  for (const w of workouts) if (w.bodyWeightKg) weights.set(dayNumber(w.date), w.bodyWeightKg);
  for (const { fields } of entriesOf(docs, "progress")) {
    const kg = fields.bodyWeightKg;
    if (isDay(fields.date) && typeof kg === "number" && kg > 0)
      weights.set(dayNumber(fields.date), kg);
  }
  /** Body entries (`progress` docs), oldest first, the same day by creation. */
  const bodyEntries = entriesOf(docs, "progress")
    .flatMap(({ id, fields }) => {
      if (!isDay(fields.date)) return [];
      const m = fields.measurements;
      const measurements = new Map<string, number>();
      if (typeof m === "object" && m !== null && !Array.isArray(m))
        for (const [k, v] of Object.entries(m))
          if (typeof v === "number" && v > 0) measurements.set(k, v);
      return [
        {
          id,
          date: fields.date,
          bodyWeightKg: num(fields.bodyWeightKg),
          bodyFatPct: num(fields.bodyFatPct),
          measurements,
          photoId: typeof fields.photoId === "string" ? fields.photoId : null,
          notes: typeof fields.notes === "string" ? fields.notes : "",
          createdAt: num(fields.createdAt) ?? 0,
        },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  /** Progress photos as data URLs, oldest first. */
  const photos = entriesOf(docs, "photos")
    .flatMap(({ id, fields }) =>
      typeof fields.data === "string" && fields.data
        ? [{ id, date: typeof fields.date === "string" ? fields.date : "", data: fields.data }]
        : [],
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const plansById: ReadonlyMap<string, Plan> = byId(plans);
  /** Resting pulse and measured VO2max per day, as legacy stores them under `heart/d<date>`. */
  const heartEntries = entriesOf(docs, "heart")
    .flatMap(({ id, fields }) =>
      isDay(fields.date)
        ? [
            {
              id,
              date: fields.date,
              rhr: typeof fields.rhr === "number" && fields.rhr > 0 ? fields.rhr : null,
              how: typeof fields.rhrM === "string" ? fields.rhrM : "",
              vo2: typeof fields.vo2 === "number" && fields.vo2 > 0 ? fields.vo2 : null,
            },
          ]
        : [],
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const restingRates = entriesOf(docs, "heart")
    .flatMap(({ fields }) =>
      isDay(fields.date) && typeof fields.rhr === "number" && fields.rhr > 0
        ? [{ day: dayNumber(fields.date), bpm: fields.rhr }]
        : [],
    )
    .sort((a, b) => a.day - b.day);
  return {
    settings,
    settingsFields: settingsFields ?? {},
    exercises,
    exerciseById: byId(exercises),
    exerciseFields: new Map(exerciseEntries.map((e) => [e.id, e.fields])),
    workouts,
    workoutFields: workoutFields,
    templates,
    templateById: byId(templates),
    plans,
    activePlan: plansById.get(settings.activePlanId) ?? null,
    records: new Map(entriesOf(docs, "prs").map((e) => [e.id, e.fields])),
    meta,
    index: buildIndex(workouts, meta, settings.e1rmFormula),
    restingRates,
    heartEntries,
    bodyEntries,
    photos,
    bodyWeights: [...weights].map(([day, kg]) => ({ day, kg })).sort((a, b) => a.day - b.day),
  };
}

export type Model = ReturnType<typeof build>;

export const modelOf = (docs: readonly Doc<Fields>[]) => {
  let model = models.get(docs);
  if (!model) {
    model = build(docs);
    models.set(docs, model);
  }
  return model;
};

export const recentBodyWeight = (model: Model, today: number) => {
  const last = model.bodyWeights.at(-1);
  return last && today - last.day < 14 ? last.kg : null;
};

export const settingsKey = keyOf("meta", settingsId);
