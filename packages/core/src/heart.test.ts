import { expect, test } from "vite-plus/test";
import { maxHeartRate, restingAt, zoneBounds, zoneOf } from "./heart.ts";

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
