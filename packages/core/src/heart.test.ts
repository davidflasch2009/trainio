import { expect, test } from "vite-plus/test";
import {
  ageOf,
  bpmOf,
  cardioItems,
  effortOfPulse,
  heartPlanFields,
  heartPlanOf,
  heartPlanStart,
  stepHeartPlan,
  planWeek,
  restingNow,
  vo2Class,
  vo2Estimate,
  zonesOf,
  hiitConfigOf,
  hiitRounds,
  hiitState,
  hiitTotal,
  intervalLength,
  maxHeartRate,
  restingAt,
  zoneBounds,
  zoneOf,
} from "./heart.ts";

test("the maximum pulse is entered or estimated from the age", () => {
  expect(maxHeartRate({ hrMax: 190 }, 2026)).toEqual({ bpm: 190, estimated: false });
  expect(maxHeartRate({ birthYear: 1996 }, 2026)).toEqual({ bpm: 187, estimated: true });
  expect(maxHeartRate({ hrMax: 300 }, 2026)).toBeNull();
});

test("zones use the heart-rate reserve when a resting pulse is known", () => {
  const rates = [
    { day: 10, bpm: 60 },
    { day: 12, bpm: 64 },
    { day: 2, bpm: 90 },
  ];
  expect(restingAt(rates, 12)).toBe(62);
  expect(zoneBounds(190, 62)).toEqual([139, 152, 164, 177, 190]);
  expect(zoneBounds(200, null)).toEqual([120, 140, 160, 180, 200]);
  expect([100, 139, 150, 199, 230].map((bpm) => zoneOf(bpm, zoneBounds(200, null)))).toEqual([
    1, 2, 3, 5, 5,
  ]);
});

test("the interval timer walks warm-up, rounds and cool-down, without a rest after the last round", () => {
  const cfg = hiitConfigOf({ warm: 60, work: 30, rest: "20", rounds: 2, cool: 0 });
  expect(cfg).toEqual({ warm: 60, work: 30, rest: 20, rounds: 2, cool: 0 });
  expect(hiitTotal(cfg)).toBe(60 + 30 + 20 + 30);
  const run = { uid: "e", cfg, startedAt: 0, pausedMs: 0, pausedAt: null };
  const at = (s: number) => hiitState(run, s * 1000);
  expect(at(59)).toMatchObject({ i: 0, cur: { key: "warm" }, left: 1 });
  expect(at(100)).toMatchObject({ i: 2, cur: { key: "rest", round: 1 }, left: 10 });
  expect(at(115)).toMatchObject({ i: 3, cur: { key: "work", round: 2 } });
  expect(at(140)).toMatchObject({ done: true, elapsed: 140 });
  // a hard round counts once half of it is behind
  expect([70, 80, 115, 130].map((s) => hiitRounds(run, s * 1000))).toEqual([0, 1, 1, 2]);
  const paused = { ...run, pausedMs: 30_000, pausedAt: 90_000 };
  expect(hiitState(paused, 500_000)).toMatchObject({ elapsed: 60, cur: { key: "work" } });
  expect(hiitConfigOf(null).work).toBe(240);
  expect([240, 30, 90].map(intervalLength)).toEqual(["4 min", "30 s", "1:30 min"]);
});

test("resting pulse now, zones, VO2max and its class", () => {
  expect(ageOf({ birthYear: "1996" }, 2026)).toBe(30);
  expect(ageOf({ birthYear: 1800 }, 2026)).toBeNull();
  const rates = [
    { day: 10, bpm: 60 },
    { day: 14, bpm: 56 },
  ];
  expect(restingNow(rates, 14)).toEqual({ last: { day: 14, bpm: 56 }, base: 58, today: true });
  expect(restingNow([], 14)).toBeNull();
  expect(zonesOf(190, 60)).toEqual([
    { i: 1, lo: 125, hi: 138 },
    { i: 2, lo: 138, hi: 151 },
    { i: 3, lo: 151, hi: 164 },
    { i: 4, lo: 164, hi: 177 },
    { i: 5, lo: 177, hi: 190 },
  ]);
  const bounds = zonesOf(190, 60).map((z) => z.hi);
  expect([130, 155, 170, null].map((bpm) => effortOfPulse(bpm, bounds))).toEqual([
    "easy",
    "mod",
    "hard",
    null,
  ]);
  expect(vo2Estimate(190, 58)).toBe(50.1);
  // a 30-year-old man with 50 is "good" (4 of 0–6), a woman "excellent"
  expect(vo2Class(50, 30, "m")).toBe(4);
  expect(vo2Class(50, 30, "f")).toBe(6);
  expect(vo2Class(50, null, "m")).toBeNull();
});

const done = (durationSec: number) => ({ done: true, warmup: false, durationSec });

test("the heart plan week counts sessions, hard ones and easy minutes; taps give the pulse", () => {
  expect(heartPlanOf({})).toBeNull();
  expect(heartPlanOf({ heartPlan: { sessions: 4 } })).toEqual({
    sessions: 4,
    hard: 1,
    z2: 90,
    rhrGoal: null,
    vo2Goal: null,
  });
  const items = cardioItems(
    [
      {
        id: "a",
        date: "d5",
        entries: [
          {
            exerciseId: "run",
            effort: "easy",
            hr: null,
            sets: [done(1200), { done: false, warmup: false, durationSec: 600 }],
          },
        ],
      },
      {
        id: "b",
        date: "d6",
        entries: [
          { exerciseId: "bike", effort: null, hr: 175, sets: [done(300)] },
          { exerciseId: "bench", effort: null, hr: null, sets: [done(60)] },
        ],
      },
      {
        id: "c",
        date: "d6",
        entries: [{ exerciseId: "row", effort: null, hr: null, sets: [done(420)] }],
      },
      {
        id: "old",
        date: "d1",
        entries: [{ exerciseId: "run", effort: "hard", hr: null, sets: [done(900)] }],
      },
    ],
    5,
    11,
    (id) => id !== "bench",
    zonesOf(190, 60).map((z) => z.hi),
    (date) => Number(date.slice(1)),
  );
  expect(items.map((i) => [i.workoutId, i.seconds, i.effort])).toEqual([
    ["a", 1200, "easy"],
    ["b", 300, "hard"],
    ["c", 420, "none"],
  ]);
  // a short hard session counts, a short easy one does not
  expect(planWeek(items)).toEqual({ sessions: 2, hard: 1, z2: 20 });
  expect(bpmOf([0, 1000, 2000, 3000, 4000, 4500, 5000])?.bpm).toBe(60);
  expect(bpmOf([0, 1000, 2000])).toBeNull();
});

test("the heart plan steps within its limits and keeps only plausible goals", () => {
  const p = heartPlanStart;
  expect(stepHeartPlan(p, "sessions", -5).sessions).toBe(1);
  expect(stepHeartPlan({ ...p, sessions: 1 }, "hard", 1)).toMatchObject({ hard: 2, sessions: 2 });
  expect(stepHeartPlan({ ...p, hard: 3 }, "sessions", -1)).toMatchObject({ sessions: 2, hard: 2 });
  expect(stepHeartPlan(p, "z2", 1000).z2).toBe(900);
  expect(heartPlanFields(p, "52", "47,25")).toMatchObject({ rhrGoal: 52, vo2Goal: 47.3 });
  expect(heartPlanFields(p, "20", "120")).toMatchObject({ rhrGoal: null, vo2Goal: null });
});
