import type { Draft } from "@trainio/core/draft";
import type { Goal } from "@trainio/core/goals";
import type { RecordResult } from "@trainio/core/records";

type Finished = {
  id: string;
  draft: Draft;
  results: readonly RecordResult[];
  reached: readonly { goal: Goal; best: number }[];
};
let last: Finished | null = null;

/** The workout just finished, for the summary screen; the records it set are known only now. */
export const finished = {
  get: () => last,
  set: (next: Finished | null) => {
    last = next;
  },
};
