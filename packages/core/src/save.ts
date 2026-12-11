import { buildIndex } from "./analytics.ts";
import { finishDraft, type Draft, type DraftContext } from "./draft.ts";
import { kindOf } from "./exercises.ts";
import type { Model } from "./model.ts";
import { recomputeRecords, recordsAfter } from "./records.ts";
import { workoutOf } from "./workouts.ts";

/** What the draft functions read from the model, at the time `now`. */
export const contextOf = (model: Model, now: number, newId: () => string): DraftContext => ({
  settings: model.settings,
  exercise: (id) => model.exerciseById.get(id),
  sessions: (id) => model.index.sessions.get(id) ?? [],
  now,
  newId,
});

export function saveWorkout(model: Model, draft: Draft, ctx: DraftContext) {
  const { id, fields, editing } = finishDraft(draft, ctx);
  const workout = workoutOf(id, fields);
  const nameOf = (exerciseId: string) => model.exerciseById.get(exerciseId)?.name ?? "";
  if (!workout) return { id, fields, records: [], removes: [], results: [] };
  if (editing) {
    const workouts = [...model.workouts.filter((w) => w.id !== id), workout];
    const index = buildIndex(workouts, model.meta, model.settings.e1rmFormula);
    const { puts, removes } = recomputeRecords(index, model.records.keys(), nameOf, ctx.now);
    return { id, fields, records: puts, removes, results: [] };
  }
  const { puts, results } = recordsAfter(
    workout,
    (exerciseId) => model.records.get(exerciseId) ?? null,
    (exerciseId) => kindOf(model.exerciseById.get(exerciseId)),
    model.settings.e1rmFormula,
    ctx.now,
  );
  return { id, fields, records: puts, removes: [], results };
}

/** Records after removing a workout: recomputed from the ones left. */
export function recordsWithout(model: Model, workoutId: string, now: number) {
  const index = buildIndex(
    model.workouts.filter((w) => w.id !== workoutId),
    model.meta,
    model.settings.e1rmFormula,
  );
  return recomputeRecords(
    index,
    model.records.keys(),
    (exerciseId) => model.exerciseById.get(exerciseId)?.name ?? "",
    now,
  );
}
