import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { heartOf } from "./heart-view.ts";
import { modelOf } from "./model.ts";

const heart = (date: string, data: Record<string, number | string>) => ({
  id: `heart/d${date}`,
  updatedAt: 1,
  data: { date, ...data },
});

test("the heart view: max pulse from the age, resting base, zones and the newer VO2max", () => {
  const model = modelOf([
    { id: "meta/settings", updatedAt: 1, data: { birthYear: 1990, sex: "m" } },
    heart("2026-12-01", { rhr: 60, rhrM: "tap" }),
    heart("2026-12-03", { rhr: 56, rhrM: "count" }),
    heart("2026-12-02", { vo2: 44 }),
  ]);
  const h = heartOf(model, dayNumber("2026-12-04"), null);
  expect(h.age).toBe(36);
  expect(h.max).toEqual({ bpm: Math.round(208 - 0.7 * 36), estimated: true });
  expect(h.now?.last.bpm).toBe(56);
  expect(h.zones).toHaveLength(5);
  // the estimate of 12/03 is newer than the measured 12/02
  expect(h.vo2).toMatchObject({ day: dayNumber("2026-12-03"), estimated: true });
  expect(h.measured).toEqual([{ x: dayNumber("2026-12-02"), y: 44 }]);
  expect(h.planWeek).toBeNull();
});
