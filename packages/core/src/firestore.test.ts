import { expect, test } from "vite-plus/test";
import { fromFirestore, toFirestore } from "./firestore.ts";

class Timestamp {
  constructor(readonly ms: number) {}
}
const timestamp = (ms: number) => new Timestamp(ms);
const millisOf = (value: unknown) => (value instanceof Timestamp ? value.ms : null);

test("writes the shape legacy/ writes: boxed inner arrays, timestamps, no id", () => {
  const wire = toFirestore(
    {
      id: "settings",
      warmupSteps: [
        [40, 5],
        [60, 3],
      ],
      updatedAt: 1700000000000,
      date: "2026-12-09",
      entries: [{ sets: [{ reps: 8, doneAt: 1700000000001 }] }],
    },
    timestamp,
  );
  expect(wire).toEqual({
    warmupSteps: [{ _arr: [40, 5] }, { _arr: [60, 3] }],
    updatedAt: new Timestamp(1700000000000),
    date: "2026-12-09",
    entries: [{ sets: [{ reps: 8, doneAt: 1700000000001 }] }],
  });
});

test("reads legacy docs back into plain JSON and round-trips", () => {
  const fields = {
    name: "Push",
    schedule: ["a", null, "b"],
    warmupSteps: [[40, 5]],
    deep: [[[1, 2]], []],
    createdAt: 5,
    flag: false,
  };
  expect(fromFirestore(toFirestore(fields, timestamp), millisOf)).toEqual(fields);
  expect(
    fromFirestore(
      { id: "x", gone: undefined, bad: Number.NaN, fn: () => 1, at: new Timestamp(7) },
      millisOf,
    ),
  ).toEqual({ bad: null, fn: null, at: 7 });
});
