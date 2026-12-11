import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { seedExercises } from "./exercises.ts";
import type { JsonObject } from "./json.ts";
import { modelOf } from "./model.ts";
import { muscleProgress, regionDetail } from "./muscle-progress.ts";
import { entry, set } from "./testing.ts";

const library = seedExercises()
  .filter((e) => ["ex_bankdruecken", "ex_lh_rudern"].includes(e.id))
  .map(({ id, name, category, muscleGroups }) => ({
    id: `exercises/${id}`,
    updatedAt: 1,
    data: { name, category, muscleGroups },
  }));
const sets = (n: number) => Array.from({ length: n }, () => set(8, 60));
const workout = (date: string, entries: JsonObject[]) => ({
  id: `workouts/${date}`,
  updatedAt: 1,
  data: { date, entries },
});

test("balance per week, half credit for helpers, neglected muscles and the week's regions", () => {
  const model = modelOf([
    ...library,
    { id: "meta/settings", updatedAt: 1, data: { weekStart: "monday" } },
    workout("2026-11-30", [entry("ex_bankdruecken", sets(6)), entry("ex_lh_rudern", sets(3))]),
    workout("2026-12-08", [entry("ex_bankdruecken", sets(2))]),
  ]);
  const from = dayNumber("2026-11-30");
  const to = dayNumber("2026-12-13");
  const range = { from, to, len: to - from + 1, all: false, custom: true, phase: null };
  const p = muscleProgress(model, range, dayNumber("2026-12-09"));
  expect(p.weeks).toEqual([from, from + 7]);
  expect(p.running).toBe(1);
  expect(p.pushPullWeekly).toEqual([0.5, 0]);
  expect(p.legsUpperWeekly).toEqual([0, 0]);
  expect(p.pushPull).toBe(3 / 8);
  expect(p.pwD("Brust")).toBe(4);
  expect(p.perWeek("Trizeps")).toBe(p.pwD("Trizeps") + p.pwH("Trizeps") / 2);
  expect(p.neglected).toContain("Waden");
  expect(p.neglected).not.toContain("Brust");
  expect(p.topMuscles[0]).toBe("Brust");
  expect(p.primaryWeekly("Brust")).toEqual([6, 2]);
  expect(p.weekRows).toHaveLength(1);
  expect(p.regionSets("brust_m")).toBe(2);
  const detail = regionDetail(model, p.weekRows, "brust_m");
  expect(detail.done).toEqual([["ex_bankdruecken", 2]]);
  expect(detail.main("ex_bankdruecken")).toBe(true);
  expect(detail.library.some((e) => e.id === "ex_bankdruecken")).toBe(false);
});
