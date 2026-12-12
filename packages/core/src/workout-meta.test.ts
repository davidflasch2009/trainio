import { expect, test } from "vite-plus/test";
import { workoutMetaFields, workoutMetaForm } from "./workout-meta.ts";

const startedAt = new Date("2026-12-01T18:30").getTime();
const fields = {
  date: "2026-12-01",
  startedAt,
  durationSec: 3900,
  bodyWeightKg: 80.5,
  planDayName: "Push",
  entries: [],
};

test("the form shows the saved workout in the user's unit", () => {
  expect(workoutMetaForm(fields, "kg")).toEqual({
    name: "Push",
    date: "2026-12-01",
    time: "18:30",
    hours: "1",
    minutes: "5",
    weight: "80,5",
    notes: "",
  });
});

test("saving checks date, duration and weight and keeps the time of day", () => {
  const form = workoutMetaForm(fields, "kg");
  const save = (patch: Partial<typeof form>) =>
    workoutMetaFields(fields, { ...form, ...patch }, "kg", "2026-12-10", 9, "Workout");
  expect(save({ date: "2026-12-11" })).toEqual({ error: "wd.badDate" });
  expect(save({ date: "1.12.2026" })).toEqual({ error: "wd.badDate" });
  expect(save({ hours: "0", minutes: "0" })).toEqual({ error: "wd.badDuration" });
  expect(save({ hours: "25" })).toEqual({ error: "wd.badDuration" });
  expect(save({ weight: "10" })).toEqual({ error: "wd.badWeight" });
  const moved = save({ date: "2026-12-03", time: "", minutes: "30", weight: "", name: " " });
  const start = new Date("2026-12-03T18:30").getTime();
  expect(moved).toEqual({
    fields: {
      ...fields,
      date: "2026-12-03",
      startedAt: start,
      endedAt: start + 5400 * 1000,
      durationSec: 5400,
      durationEstimated: false,
      name: "Workout",
      notes: "",
      bodyWeightKg: null,
      updatedAt: 9,
    },
  });
});
