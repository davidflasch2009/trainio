import { expect, test } from "vite-plus/test";
import { buildIndex, type ExerciseMeta } from "./analytics.ts";
import {
  addDropSet,
  addExercises,
  applyGoal,
  plateTarget,
  plateWeight,
  addSet,
  adjustRest,
  fillFromLast,
  fillable,
  focusIndex,
  focusOn,
  moveEntry,
  openEntry,
  openIndex,
  restLeft,
  startRest,
  addWarmups,
  finishHiit,
  skipHiitPhase,
  startHiit,
  toggleHiitPause,
  deleteSet,
  removeEntry,
  restoreSet,
  completeSet,
  draftFromWorkout,
  finishDraft,
  elapsedSeconds,
  hintsFor,
  liveStats,
  setKind,
  setValue,
  startDraft,
  stepValue,
  type DraftContext,
  cardioValue,
  minutesText,
} from "./draft.ts";
import { kindOf, seedExercises } from "./exercises.ts";
import { settingsOf } from "./settings.ts";
import { templateOf } from "./templates.ts";
import { entry, set, workout } from "./testing.ts";
import type { JsonObject } from "./json.ts";

const exercises = new Map(seedExercises().map((e) => [e.id, e]));
const meta = new Map<string, ExerciseMeta>(
  [...exercises.values()].map((e) => [
    e.id,
    { category: e.category, muscleGroups: e.muscleGroups, cardio: kindOf(e) === "cardio" },
  ]),
);

const context = (
  history: ReturnType<typeof workout>[] = [],
  settings: JsonObject = {},
): DraftContext => {
  const index = buildIndex(history, meta, "epley");
  let n = 0;
  return {
    settings: settingsOf(settings),
    exercise: (id) => exercises.get(id),
    sessions: (id) => index.sessions.get(id) ?? [],
    now: Date.UTC(2026, 11, 9, 10),
    newId: () => `id${++n}aaaaaaaa`,
  };
};

const bench = "ex_bankdruecken";
const lastTime = workout("old", "2026-12-02", [
  entry(bench, [set(12, 60), set(12, 60), set(12, 60)]),
]);
const template = templateOf("t", {
  name: "Push",
  exercises: [
    { exerciseId: bench, sets: 3, reps: "8-12", restSec: 90 },
    { exerciseId: "unknown", sets: 3 },
  ],
});

test("a workout from a template suggests more weight once the range is topped", () => {
  const ctx = context([lastTime], { prefillText: true });
  const d = startDraft({ template, planId: "plan" }, ctx, 80);
  expect(d).toMatchObject({
    name: "Push",
    planId: "plan",
    templateId: "t",
    date: "2026-12-09",
    bodyWeightKg: 80,
    selected: { entry: 0, set: 0 },
  });
  expect(d.entries).toHaveLength(1);
  expect(d.entries[0]?.suggestion).toEqual({ type: "up", weightKg: 62.5, reps: 8 });
  expect(d.entries[0]?.sets.map((s) => [s.weightKg, s.reps])).toEqual([
    [62.5, 8],
    [62.5, 8],
    [62.5, 8],
  ]);
  const plain = startDraft({ template, planId: null }, context([lastTime]), null);
  expect(plain.entries[0]?.sets[0]).toMatchObject({ weightKg: null, reps: null });
});

test("completing a set fills it from last time, carries values on and starts the rest", () => {
  const ctx = context([lastTime]);
  let d = startDraft({ template, planId: null }, ctx, null);
  expect(hintsFor(d, ctx, 0, 0)).toMatchObject({ weightKg: 60, count: 12 });
  d = setValue(d, 0, 0, "weightKg", 62.5);
  const done = completeSet(d, ctx, 0, 0);
  if (done.problem) throw new Error(done.problem);
  expect(done.restSec).toBe(90);
  expect(done.draft.rest).toEqual({
    endsAt: ctx.now + 90_000,
    total: 90,
    next: { name: "Bankdrücken", set: 2 },
  });
  expect(adjustRest(done.draft, 15, ctx.now).rest?.next).toEqual({ name: "Bankdrücken", set: 2 });
  expect(done.draft.entries[0]?.sets[0]).toMatchObject({
    weightKg: 62.5,
    reps: 12,
    done: true,
    doneAt: ctx.now,
  });
  expect(done.draft.entries[0]?.sets[1]).toMatchObject({ weightKg: null, reps: null });
  expect(done.draft.selected).toEqual({ entry: 0, set: 1 });
  const undone = completeSet(done.draft, ctx, 0, 0);
  expect(undone.draft.entries[0]?.sets[0]).toMatchObject({ done: false, doneAt: null });
});

test("without last time shown, hints fall back to the target and nothing fills", () => {
  const ctx = context([lastTime], { woPrev: false });
  const d = startDraft({ template, planId: null }, ctx, null);
  expect(hintsFor(d, ctx, 0, 0)).toMatchObject({ weightKg: null, count: 8 });
});

test("an exercise opened by hand stays open until it is done and moves with its card", () => {
  const ctx = context([lastTime]);
  const two = {
    ...template,
    exercises: [template.exercises[0], template.exercises[0]].flatMap((x) => (x ? [x] : [])),
  };
  let d = startDraft({ template: two, planId: null }, ctx, null);
  expect(openIndex(d)).toBe(0);
  d = openEntry(d, 1);
  expect([openIndex(d), d.selected]).toEqual([1, { entry: 1, set: 0 }]);
  expect(openIndex(moveEntry(d, 1, 0))).toBe(0);
  for (const i of [0, 1, 2]) d = completeSet(d, ctx, 1, i).draft;
  expect(d.open).toBeNull();
  expect(openIndex(d)).toBe(0);
});

test("the focus view follows the selection, moves on when an exercise is done and moves with it", () => {
  const two = {
    ...template,
    exercises: [template.exercises[0], template.exercises[0]].flatMap((x) => (x ? [x] : [])),
  };
  const run = (settings: JsonObject) => {
    const ctx = context([lastTime], settings);
    let d = startDraft({ template: two, planId: null }, ctx, null);
    expect(focusIndex(d)).toBe(0);
    d = focusOn(d, 1);
    expect([focusIndex(d), d.selected]).toEqual([1, { entry: 1, set: 0 }]);
    expect(focusIndex(moveEntry(d, 1, 0))).toBe(0);
    d = focusOn(d, 0);
    for (const i of [0, 1, 2]) d = completeSet(d, ctx, 0, i).draft;
    expect(focusOn(d, 0).selected).toEqual({ entry: 0, set: 2 });
    return d;
  };
  expect(focusIndex(run({}))).toBe(1);
  const stay = run({ autoScroll: false });
  expect(focusIndex(stay)).toBe(0);
  expect(focusIndex(addSet(stay, context(), 1))).toBe(1);
  expect(focusIndex({ ...stay, focus: null, selected: null })).toBe(1);
});

test("without history the weight is required and the next set gets this one's values", () => {
  const ctx = context();
  const d = startDraft({ template, planId: null }, ctx, null);
  expect(completeSet(d, ctx, 0, 0).problem).toBe("weight");
  const noReps = completeSet(setValue(d, 0, 0, "weightKg", 50), ctx, 0, 0);
  expect(noReps.draft.entries[0]?.sets[0]?.reps).toBe(8);
  const zero = completeSet(setValue(setValue(d, 0, 0, "weightKg", 50), 0, 0, "reps", 0), ctx, 0, 0);
  expect(zero.problem).toBe("reps");
  const ok = completeSet(setValue(d, 0, 0, "weightKg", 50), ctx, 0, 0);
  expect(ok.draft.entries[0]?.sets[1]).toMatchObject({ weightKg: 50, reps: 8 });
});

test("rest after a warm-up is short and before a drop set follows the setting", () => {
  const ctx = context([], { restDropSec: 15 });
  let d = startDraft({ template, planId: null }, ctx, null);
  d = setKind(setValue(setValue(d, 0, 0, "weightKg", 40), 0, 0, "reps", 10), 0, 0, "warmup");
  expect(completeSet(d, ctx, 0, 0)).toMatchObject({ restSec: 60 });
  d = setKind(setValue(setValue(d, 0, 0, "weightKg", 40), 0, 0, "reps", 10), 0, 0, "normal");
  d = setKind(d, 0, 1, "drop");
  expect(completeSet(d, ctx, 0, 0)).toMatchObject({ restSec: 15 });
});

test("warm-ups climb from the empty bar to the work weight, drop sets go 20 % down", () => {
  const ctx = context();
  const d = setValue(startDraft({ template, planId: null }, ctx, null), 0, 0, "weightKg", 100);
  const warm = addWarmups(d, ctx, 0);
  expect(warm.added).toBe(4);
  expect(
    warm.draft.entries[0]?.sets.slice(0, 4).map((s) => [s.weightKg, s.reps, s.warmup]),
  ).toEqual([
    [20, 10, true],
    [40, 5, true],
    [60, 3, true],
    [80, 2, true],
  ]);
  expect(addWarmups(startDraft({ template, planId: null }, ctx, null), ctx, 0).problem).toBe(
    "noWeight",
  );
  const drop = addDropSet(setValue(d, 0, 2, "weightKg", 100), ctx, 0);
  expect(drop.entries[0]?.sets.at(-1)).toMatchObject({ weightKg: 80, kind: "drop" });
});

test("weight steps snap odd values to the grid first", () => {
  const ctx = context();
  const d = setValue(startDraft({ template, planId: null }, ctx, null), 0, 0, "weightKg", 101);
  expect(stepValue(d, ctx, 0, 0, "weightKg", 1).entries[0]?.sets[0]?.weightKg).toBe(102.5);
  expect(stepValue(d, ctx, 0, 0, "weightKg", -1).entries[0]?.sets[0]?.weightKg).toBe(100);
  expect(stepValue(d, ctx, 0, 0, "count", 1).entries[0]?.sets[0]?.reps).toBe(1);
});

test("finishing writes the doc shape legacy saves", () => {
  const ctx = context();
  let d = startDraft({ name: "Free" }, ctx, null);
  d = { ...d, entries: [], startedAt: ctx.now - 3_600_000 };
  const uni = draftFromWorkout(
    "x",
    {
      date: "2026-12-09",
      entries: [
        { exerciseId: "ex_kh_rudern", sets: [{ reps: 10, repsR: 9, weightKg: 30 }] },
        { exerciseId: "ex_laufband", sets: [{ durationSec: 4000, distKm: 8 }] },
      ],
    },
    "repeat",
    ctx,
  );
  d = { ...d, entries: uni.entries };
  d = setValue(d, 0, 0, "repsR", null);
  const live = liveStats(completeSet(d, ctx, 0, 0).draft);
  expect(live).toEqual({ total: 2, done: 1, volume: 600 });
  const finished = finishDraft(completeSet(completeSet(d, ctx, 0, 0).draft, ctx, 1, 0).draft, ctx);
  expect(finished.editing).toBe(false);
  expect(finished.fields).toMatchObject({
    name: "Free",
    durationSec: 4000,
    endedAt: ctx.now,
    entries: [
      {
        exerciseId: "ex_kh_rudern",
        uni: true,
        sets: [{ reps: 10, repsR: 10, weightKg: 30, rpe: null, done: true, doneAt: ctx.now }],
      },
      {
        exerciseId: "ex_laufband",
        sets: [{ reps: 0, weightKg: 0, durationSec: 4000, distKm: 8, done: true }],
      },
    ],
  });
});

test("editing keeps what the new app does not know and the original times", () => {
  const ctx = context();
  const stored: JsonObject = {
    date: "2026-11-01",
    startedAt: 1000,
    endedAt: 2000,
    durationSec: 0,
    createdAt: 500,
    importId: "imp",
    name: "Imported",
    entries: [
      {
        exerciseId: "ex_laufband",
        exerciseName: "Laufband",
        effort: "hard",
        hr: 140,
        sets: [
          { durationSec: 600, done: true, rpe: 7 },
          { durationSec: 300, done: false },
        ],
      },
    ],
  };
  const d = draftFromWorkout("w1", stored, "edit", ctx);
  expect(elapsedSeconds(d, ctx.now)).toBe(1);
  expect(elapsedSeconds({ ...d, editing: { ...stored, durationSec: 120 } }, ctx.now)).toBe(120);
  expect(elapsedSeconds({ ...d, editing: {} }, ctx.now)).toBe(0);
  expect(d.id).toBe("w1");
  expect(d.entries[0]?.sets.map((s) => [s.done, s.rpe])).toEqual([
    [true, 7],
    [false, null],
  ]);
  const { id, fields, editing } = finishDraft(d, ctx);
  expect([id, editing]).toEqual(["w1", true]);
  expect(fields).toMatchObject({
    importId: "imp",
    createdAt: 500,
    endedAt: 2000,
    durationSec: 1,
    date: "2026-11-01",
    updatedAt: ctx.now,
  });
  expect(fields.entries).toEqual([
    {
      exerciseId: "ex_laufband",
      exerciseName: "Laufband (Joggen)",
      effort: "hard",
      hr: 140,
      sets: [
        { reps: 0, weightKg: 0, rpe: 7, done: true, durationSec: 600 },
        { reps: 0, weightKg: 0, rpe: null, done: false, durationSec: 300 },
      ],
    },
  ]);
  const repeat = draftFromWorkout("w1", stored, "repeat", ctx);
  expect(elapsedSeconds(repeat, ctx.now + 2500)).toBe(2);
  expect(repeat.id).not.toBe("w1");
  expect(repeat.entries[0]?.sets.every((s) => !s.done && s.rpe === null)).toBe(true);
});

test("filling from last time touches only open, empty sets; added sets copy the last work set", () => {
  const ctx = context([lastTime]);
  let d = startDraft({ template, planId: null }, ctx, null);
  d = setValue(d, 0, 1, "reps", 10);
  const done = completeSet(d, ctx, 0, 0).draft;
  expect(fillable(done, ctx, 0)).toEqual([false, true, true]);
  expect(fillFromLast(done, ctx, 0, 2).draft.entries[0]?.sets[1]?.weightKg).toBeNull();
  const { draft: filled, filled: count } = fillFromLast(done, ctx, 0);
  expect(count).toBe(2);
  expect(filled.entries[0]?.sets.map((s) => [s.weightKg, s.reps])).toEqual([
    [60, 12],
    [60, 10],
    [60, 12],
  ]);
  expect(addSet(filled, ctx, 0).entries[0]?.sets.at(-1)).toMatchObject({
    weightKg: 60,
    reps: 12,
    done: false,
  });
});

test("a deleted set comes back at its place, even after its exercise moved", () => {
  const ctx = context([lastTime]);
  const d = addExercises(
    startDraft({ template, planId: null }, ctx, null),
    ctx,
    [...exercises.values()].slice(0, 1),
  );
  const [first] = d.entries;
  const gone = first?.sets[1];
  if (!first || !gone) throw new Error("no set");
  const moved = moveEntry(deleteSet(d, 0, 1), 0, 1);
  const back = restoreSet(moved, first.uid, 1, gone);
  expect(back.entries[1]?.sets.map((s) => s.uid)).toEqual(first.sets.map((s) => s.uid));
  expect(restoreSet(deleteSet(d, 0, 2), first.uid, 5, gone).entries[0]?.sets.at(-1)).toBe(gone);
  const removed = removeEntry(deleteSet(d, 0, 1), 0);
  expect(restoreSet(removed, first.uid, 1, gone)).toEqual(removed);
});

test("the interval timer pauses, skips and logs its time as a hard section of its entry", () => {
  const ctx = context();
  const cardio = [...exercises.values()].find((e) => kindOf(e) === "cardio");
  if (!cardio) throw new Error("no cardio");
  const d = addExercises(startDraft({ name: "Free" }, ctx, null), ctx, [cardio]);
  const [en] = d.entries;
  if (!en) throw new Error("no entry");
  const cfg = { warm: 60, work: 30, rest: 30, rounds: 2, cool: 0 };
  let run = startHiit(d, en.uid, cfg, 0);
  run = toggleHiitPause(run, 10_000);
  run = toggleHiitPause(run, 40_000);
  expect(run.hiit).toMatchObject({ pausedMs: 30_000, pausedAt: null });
  // 50 s in (80 s minus the pause), so warm-up has 10 s left; skipping lands on round 1
  run = skipHiitPhase(run, 80_000);
  const early = finishHiit(run, 80_000, false);
  expect(early).toMatchObject({ seconds: 60, rounds: 0 });
  expect(early?.draft.hiit).toBeNull();
  expect(early?.draft.entries[0]).toMatchObject({
    effort: "hard",
    extra: { hiit: { rounds: 0, work: 30, rest: 30 } },
  });
  expect(early?.draft.entries[0]?.sets[0]).toMatchObject({ durationSec: 60, done: true });
  const done = finishHiit(startHiit(d, en.uid, cfg, 0), 999_000, true);
  expect(done).toMatchObject({ seconds: 150, rounds: 2 });
  const short = finishHiit(startHiit(d, en.uid, cfg, 0), 59_000, false);
  expect(short?.entry).toBeNull();
  expect(short?.draft.entries[0]?.sets.every((s) => !s.done)).toBe(true);
});

test("the rest timer can be shortened but not below now", () => {
  const ctx = context();
  const d = startRest(startDraft({ name: "Free" }, ctx, null), 90, ctx.now);
  expect(restLeft(adjustRest(d, 15, ctx.now), ctx.now)).toBe(105);
  expect(adjustRest(d, -200, ctx.now).rest).toEqual({ endsAt: ctx.now, total: 5, next: null });
  expect(restLeft(startDraft({ name: "Free" }, ctx, null), ctx.now)).toBeNull();
  expect(restLeft(d, ctx.now - 800)).toBe(90);
  expect(restLeft(d, ctx.now + 100_000)).toBe(-10);
});

test("a goal adds or drops open work sets and fills the open ones", () => {
  const ctx = context([lastTime]);
  let d = startDraft({ template, planId: null }, ctx, null);
  d = completeSet(setValue(d, 0, 0, "weightKg", 60), ctx, 0, 0).draft;
  const goal = {
    sets: 1,
    low: 6,
    high: 8,
    weightKg: 70,
    restSec: 120,
    note: " wide grip",
    apply: true,
  };
  const fewer = applyGoal(d, ctx, 0, goal);
  expect(fewer.entries[0]?.sets.map((s) => [s.done, s.weightKg, s.reps])).toEqual([[true, 60, 12]]);
  expect(fewer.entries[0]?.target).toMatchObject({
    sets: 1,
    reps: "6-8",
    restSec: 120,
    weightKg: 70,
  });
  const more = applyGoal(d, ctx, 0, { ...goal, sets: 4, high: null });
  expect(more.entries[0]?.sets.slice(1).map((s) => [s.weightKg, s.reps])).toEqual([
    [70, 6],
    [70, 6],
    [70, 6],
  ]);
  expect(more.entries[0]?.target.reps).toBe("6");
});

test("entries started together get distinct ids even when new ids share a time prefix", () => {
  let n = 0;
  const ctx = { ...context(), newId: () => `mxhe50go${++n}` };
  const d = addExercises(
    startDraft({ name: "Free" }, ctx, null),
    ctx,
    [...exercises.values()].slice(0, 3),
  );
  expect(new Set(d.entries.map((e) => e.uid)).size).toBe(3);
});

test("the plate calculator opens on the first open weighted set with the weight its field shows", () => {
  const ctx = context([lastTime]);
  let d = startDraft({ template, planId: null }, ctx, null);
  expect(plateTarget(d, ctx)).toEqual({ entry: 0, set: 0 });
  expect(plateWeight(d, ctx, 0, 0)).toEqual({ kg: 60, from: "last" });
  d = completeSet(setValue(d, 0, 0, "weightKg", 70), ctx, 0, 0).draft;
  expect(plateTarget(d, ctx, 0)).toEqual({ entry: 0, set: 1 });
  expect(plateWeight(d, ctx, 0, 0)).toEqual({ kg: 70, from: "set" });
  const fresh = startDraft({ template, planId: null }, context(), null);
  expect(plateWeight(fresh, context(), 0, 0)).toEqual({ kg: null, from: null });
});

test("a cardio section reads minutes or mm:ss and shows whole minutes plainly", () => {
  expect(cardioValue("durationSec", "30")).toBe(1800);
  expect(cardioValue("durationSec", "12:30")).toBe(750);
  expect(cardioValue("distKm", "3,2")).toBe(3.2);
  expect(cardioValue("distKm", "-1")).toBeNull();
  expect(minutesText(1800)).toBe("30");
  expect(minutesText(750)).toBe("12:30");
  expect(minutesText(null)).toBe("");
});
