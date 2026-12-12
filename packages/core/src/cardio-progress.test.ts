import { expect, test } from "vite-plus/test";
import { cardioProgress } from "./cardio-progress.ts";
import { dayNumber } from "./dates.ts";
import type { JsonObject } from "./json.ts";
import { modelOf } from "./model.ts";
import { entry, set } from "./testing.ts";

const cardio = (seconds: number, km: number) => set(0, 0, { durationSec: seconds, distKm: km });
const workout = (date: string, entries: JsonObject[]) => ({
  id: `workouts/${date}`,
  updatedAt: 1,
  data: { date, entries },
});

test("cardio per week, against the range before, speed only from valid sessions, bests", () => {
  const model = modelOf([
    { id: "meta/settings", updatedAt: 1, data: { weekStart: "monday" } },
    { id: "exercises/run", updatedAt: 1, data: { defaultUnit: "cardio", cardioMode: "dist" } },
    { id: "exercises/bike", updatedAt: 1, data: { defaultUnit: "cardio", cardioMode: "level" } },
    workout("2026-11-20", [entry("run", [cardio(1800, 5)])]),
    workout("2026-11-30", [entry("run", [cardio(1800, 6)]), entry("bike", [cardio(600, 0)])]),
    workout("2026-12-08", [entry("run", [cardio(30, 0.2)])]),
  ]);
  const from = dayNumber("2026-11-30");
  const to = dayNumber("2026-12-13");
  const range = { from, to, len: to - from + 1, all: false, custom: true, phase: null };
  const p = cardioProgress(model, range, dayNumber("2026-12-09"), "bike");
  expect(p.weeks).toEqual([from, from + 7]);
  expect(p.running).toBe(1);
  expect(p.minutesWeekly).toEqual([40, 1]);
  expect(p.kmWeekly).toEqual([6, 0.2]);
  expect(p.minutes).toBe(40.5);
  expect(p.minutesBefore).toBe(30);
  expect(p.kmBefore).toBe(5);
  expect(p.speedIds).toEqual(["run"]);
  expect(p.speedId).toBe("run");
  expect(p.speed.map((x) => x.km)).toEqual([6]);
  expect(p.top6.map(([id]) => id)).toEqual(["run", "bike"]);
  expect(p.bests[0]).toMatchObject({ id: "run", n: 3 });
  expect(p.bests[0]?.far?.km).toBe(6);
  expect(p.bests[0]?.fast?.km).toBe(6);
});
