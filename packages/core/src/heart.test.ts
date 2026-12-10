import { expect, test } from "vite-plus/test";
import {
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
