import type { DraftContext } from "@trainio/core/draft";
import type { Model } from "@trainio/core/model";
import { newId } from "@trainio/core/store";

export const contextOf = (model: Model): DraftContext => ({
  settings: model.settings,
  exercise: (id) => model.exerciseById.get(id),
  sessions: (id) => model.index.sessions.get(id) ?? [],
  now: Date.now(),
  newId,
});
