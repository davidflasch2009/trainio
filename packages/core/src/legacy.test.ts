import { expect, test } from "vite-plus/test";
import { draftFromLegacy, fromLegacy } from "./legacy.ts";

let n = 0;
const newId = () => `new${++n}`;

test("the photos legacy kept in IndexedDB come over with the mirrored docs", () => {
  const raw = JSON.stringify({ savedAt: 500, colls: { heart: { d1: { rhr: 55 } } } });
  const photos = { ph1: { id: "ph1", date: "2026-12-01", data: "data:image/jpeg;base64,AA" } };
  expect(fromLegacy(raw, 1000, photos)).toEqual([
    {
      id: "photos/ph1",
      updatedAt: 500,
      data: { date: "2026-12-01", data: "data:image/jpeg;base64,AA" },
    },
    { id: "heart/d1", updatedAt: 500, data: { rhr: 55 } },
  ]);
});

test("a workout legacy was running goes on as a draft", () => {
  const running = {
    id: "w1",
    editingId: null,
    name: "Push",
    planId: "p",
    templateId: "t",
    planDayIndex: 0,
    planDayName: "Push",
    date: "2026-12-18",
    startedAt: 1000,
    bodyWeightKg: 80,
    notes: "",
    entries: [
      {
        uid: "e1",
        exerciseId: "ex_bankdruecken",
        exerciseName: "Bankdrücken",
        uni: false,
        target: { sets: 2, reps: "6-8", restSec: 120, notes: "" },
        note: "",
        suggestion: { type: "keep", weightKg: 80, reps: null, text: "…" },
        sets: [
          { reps: 8, weightKg: 80, done: true, doneAt: 1500, warmup: false, kind: null },
          { reps: null, weightKg: 80, done: false, doneAt: null, warmup: false, kind: "drop" },
        ],
      },
    ],
    rest: { endsAt: 1620, total: 120, label: "Bankdrücken" },
    sel: { e: 0, s: 1 },
  };
  const draft = draftFromLegacy(JSON.stringify(running), newId);
  expect(draft).toMatchObject({
    id: "w1",
    editing: null,
    name: "Push",
    planId: "p",
    startedAt: 1000,
    selected: { entry: 0, set: 1 },
    rest: { endsAt: 1620, total: 120, next: null },
    hiit: null,
    entries: [
      {
        uid: "e1",
        target: { sets: 2, reps: "6-8", restSec: 120 },
        suggestion: null,
        sets: [
          { reps: 8, weightKg: 80, done: true, doneAt: 1500 },
          { reps: null, done: false, kind: "drop" },
        ],
      },
    ],
  });
  const [done, open] = draft?.entries[0]?.sets ?? [];
  expect(done?.uid).toBeTruthy();
  expect(done?.uid).not.toBe(open?.uid);

  const editing = draftFromLegacy(JSON.stringify({ ...running, editingId: "old" }), newId);
  expect(editing?.id).toBe("old");
  expect(editing?.editing).toMatchObject({ name: "Push", date: "2026-12-18" });

  expect(draftFromLegacy(null, newId)).toBeNull();
  expect(draftFromLegacy("{oops", newId)).toBeNull();
  expect(draftFromLegacy(JSON.stringify({ entries: [] }), newId)).toBeNull();
});
