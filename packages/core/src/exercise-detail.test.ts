import { e1rm } from "./analytics.ts";
import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { exerciseOf } from "./exercises.ts";
import { exerciseChartOptions, exerciseSeries, exerciseTiles } from "./exercise-detail.ts";
import { formatter } from "./format.ts";
import { translator } from "./i18n.ts";
import { modelOf } from "./model.ts";
import { entry, set } from "./testing.ts";
import { toUnit } from "./units.ts";

const t = translator("en");
const date = "2026-12-10";
const today = dayNumber(date) + 1;

test("weight charts use session values in the display unit, tiles use the saved records", () => {
  const ex = exerciseOf("bench", {});
  const model = modelOf([
    { id: "meta/settings", updatedAt: 1, data: { unit: "lb" } },
    { id: "workouts/w", updatedAt: 1, data: { date, entries: [entry(ex.id, [set(5, 100)])] } },
    {
      id: "prs/bench",
      updatedAt: 1,
      data: { bestWeightKg: 110, best1RM: 130, bestVolume: 600, bestReps: 4 },
    },
  ]);
  const f = formatter("en", model.settings.unit);
  const series = exerciseChartOptions(ex, t).map(
    ([key]) => exerciseSeries(model, ex, key, f, t)?.data[0]?.y,
  );
  expect(series).toEqual([
    toUnit(e1rm(100, 5, model.settings.e1rmFormula), "lb"),
    toUnit(500, "lb"),
    toUnit(100, "lb"),
  ]);
  expect(exerciseTiles(model, ex, today, f, t).map((tile) => tile.value)).toEqual([
    f.weight(130),
    f.weight(110),
    f.volume(600),
    1,
  ]);
  expect(exerciseTiles(model, ex, today, f, t).at(-1)?.hint).toBe(
    t("detail.lastTime", { when: t("rel.yesterday") }),
  );
});

test("distance cardio offers pace but excludes sessions too short for a speed measurement", () => {
  const ex = exerciseOf("run", { defaultUnit: "cardio", cardioMode: "dist" });
  const model = modelOf([
    { id: "exercises/run", updatedAt: 1, data: { defaultUnit: "cardio", cardioMode: "dist" } },
    {
      id: "workouts/w",
      updatedAt: 1,
      data: { date, entries: [entry(ex.id, [set(0, 0, { durationSec: 30, distKm: 0.2 })])] },
    },
  ]);
  const f = formatter("en", "kg");
  expect(exerciseChartOptions(ex, t).map(([key]) => key)).toContain("ckmh");
  expect(exerciseSeries(model, ex, "ckmh", f, t)).toBeNull();
  expect(exerciseSeries(model, ex, "ckm", f, t)?.data).toEqual([{ x: dayNumber(date), y: 0.2 }]);
});
