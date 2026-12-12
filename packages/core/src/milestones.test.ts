import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import { formatter } from "./format.ts";
import { translator } from "./i18n.ts";
import type { JsonObject } from "./json.ts";
import { seedDocs } from "./legacy.ts";
import { milestones, milestoneText } from "./milestones.ts";
import { modelOf } from "./model.ts";
import { entry, set } from "./testing.ts";

const t = translator("en");
const f = formatter("en", "kg");
const workout = (date: string, hour: number, entries: JsonObject[]) => ({
  id: `workouts/${date}`,
  updatedAt: 1,
  data: {
    date,
    startedAt: new Date(`${date}T${String(hour).padStart(2, "0")}:00`).getTime(),
    durationSec: 7500,
    entries,
  },
});

test("milestones count workouts, lifts and the special badges", () => {
  const model = modelOf([
    ...seedDocs(1),
    workout("2026-12-01", 6, [entry("ex_bankdruecken", [set(5, 100), set(5, 100)])]),
    workout("2026-12-03", 22, [entry("ex_kniebeuge", [set(5, 120)])]),
  ]);
  const m = milestones(model, dayNumber("2026-12-04"));
  const value = (label: string) =>
    m.groups.flatMap((g) => g[1]).find((x) => x.label === label)?.value;
  expect(value("ms.workouts")).toBe(2);
  expect(value("ms.month")).toBe(2);
  expect(value("ms.tonnage")).toBe(1600);
  expect(value("ms.big3")).toBe(0);
  expect(value("ms.squat")).toBeGreaterThan(120);
  expect(m.total).toBe(75);
  // bench and squat each pass 3 tiers with their estimated 1RM
  expect(m.got).toBe(6);
  expect(m.special.map(([, label, , ok]) => [label, ok])).toEqual([
    ["ms.early", true],
    ["ms.night", true],
    ["ms.marathon", true],
    ["ms.first", true],
  ]);
  expect(milestoneText(f, t, "tons", 1600)).toBe("1.6 t");
  expect(milestoneText(f, t, "weeks", 4)).toBe(t("ms.weeks", { n: "4" }));
});
