import { useDraft } from "../../src/draft.ts";
import { Workout } from "../../src/workout.tsx";
import { Workouts } from "../../src/workouts.tsx";

/** Training: the running workout, else the user's workouts. */
export default function Training() {
  const draft = useDraft();
  return draft ? <Workout draft={draft} /> : <Workouts />;
}
