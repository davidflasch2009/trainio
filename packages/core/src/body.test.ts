import { expect, test } from "vite-plus/test";
import { generalRate, rateRuleAt, validBodyWeight, weeklyChanges, weightTrend } from "./body.ts";
import { dayNumber } from "./dates.ts";
import { phasesOf } from "./progress.ts";

const mon = dayNumber("2026-11-02");

test("the weight trend per week and when it reaches the goal", () => {
  const points = [0, 7, 14, 21].map((d, i) => ({ day: mon + d, kg: 80 - i * 0.5 }));
  const latest = points.at(-1) ?? null;
  const { perWeek, eta } = weightTrend(points, 78, latest, mon + 21);
  expect(perWeek).toBeCloseTo(-0.5, 6);
  // 0.5 kg to go at 0.5 kg a week: 7 days
  expect(eta).toBe(mon + 28);
  expect(weightTrend(points, 82, latest, mon + 21).eta).toBeNull();
  expect(weightTrend(points.slice(0, 2), 78, latest, mon + 21)).toEqual({
    perWeek: null,
    eta: null,
  });
  expect([19, 20, 400, 401].map(validBodyWeight)).toEqual([false, true, true, false]);
});

test("weekly changes skip gaps over two weeks; the weekly goal comes from a phase, else the general one", () => {
  const points = [
    { day: mon, kg: 80 },
    { day: mon + 2, kg: 81 },
    { day: mon + 7, kg: 80 },
    { day: mon + 28, kg: 79 },
  ];
  expect(weeklyChanges(points, "monday", mon, mon + 30)).toEqual([{ w: mon + 7, d: -0.5 }]);
  const phases = phasesOf({
    phases: [
      {
        id: "c",
        name: "Cut",
        type: "cut",
        from: "2026-11-09",
        to: "",
        rateMin: -0.5,
        rateMax: -0.25,
      },
    ],
  });
  const settings = { bwRate: { type: "maintain", min: -0.2, max: 0.2 } };
  expect(generalRate(settings)).toEqual({ lo: -0.2, hi: 0.2, type: "maintain" });
  expect(rateRuleAt(mon, phases, settings, dayNumber)).toMatchObject({ lo: -0.2, phase: null });
  expect(rateRuleAt(mon + 7, phases, settings, dayNumber)).toMatchObject({ lo: -0.5, hi: -0.25 });
  expect(rateRuleAt(mon, [], {}, dayNumber)).toBeNull();
});
