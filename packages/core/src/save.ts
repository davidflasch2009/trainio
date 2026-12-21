import { keyOf, type Writes } from "./docs.ts";
import { finishDraft, type Draft, type DraftContext } from "./draft.ts";
import { kindOf } from "./exercises.ts";
import type { Model } from "./model.ts";
import { recordsAfter, recordWrites } from "./records.ts";
import { workoutOf } from "./workouts.ts";

/** What the draft functions read from the model, at the time `now`. */
export const contextOf = (model: Model, now: number, newId: () => string): DraftContext => ({
  settings: model.settings,
  exercise: (id) => model.exerciseById.get(id),
  sessions: (id) => model.index.sessions.get(id) ?? [],
  now,
  newId,
});

/** The workout doc and the records it changes: an edit recomputes them all, a new workout
 *  writes only the records it beat. */
export function saveWorkout(model: Model, draft: Draft, ctx: DraftContext) {
  const { id, fields, editing } = finishDraft(draft, ctx);
  const workout = { key: keyOf("workouts", id), fields };
  const parsed = workoutOf(id, fields);
  if (!parsed) return { id, fields, writes: { puts: [workout], removes: [] }, results: [] };
  if (editing) {
    const records = recordWrites(model, ctx.now, [
      ...model.workouts.filter((w) => w.id !== id),
      parsed,
    ]);
    const writes: Writes = { puts: [workout, ...records.puts], removes: records.removes };
    return { id, fields, writes, results: [] };
  }
  const { puts, results } = recordsAfter(
    parsed,
    (exerciseId) => model.records.get(exerciseId) ?? null,
    (exerciseId) => kindOf(model.exerciseById.get(exerciseId)),
    model.settings.e1rmFormula,
    ctx.now,
  );
  const records = puts.map((r) => ({ key: keyOf("prs", r.id), fields: r.fields }));
  const writes: Writes = { puts: [workout, ...records], removes: [] };
  return { id, fields, writes, results };
}

/** Removing a workout: its doc goes, the records are recomputed from the ones left. */
export function workoutRemoval(model: Model, workoutId: string, now: number): Writes {
  const records = recordWrites(
    model,
    now,
    model.workouts.filter((w) => w.id !== workoutId),
  );
  return { puts: records.puts, removes: [keyOf("workouts", workoutId), ...records.removes] };
}
