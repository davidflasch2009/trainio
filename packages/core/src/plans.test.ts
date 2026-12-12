import { expect, test } from "vite-plus/test";
import type { ExerciseMeta } from "./analytics.ts";
import { translator } from "./i18n.ts";
import { analyzePlan, frequencyMuscles, planOk, planTip, planValue } from "./plans.ts";
import { templateOf } from "./templates.ts";

const meta = new Map<string, ExerciseMeta>([
  ["bench", { category: "Push", muscleGroups: ["Brust", "Trizeps"], cardio: false }],
  ["row", { category: "Pull", muscleGroups: ["Rücken", "Bizeps"], cardio: false }],
  ["squat", { category: "Legs", muscleGroups: ["Quadrizeps"], cardio: false }],
  ["crunch", { category: "Core", muscleGroups: ["Bauch"], cardio: false }],
  ["run", { category: "Cardio", muscleGroups: [], cardio: true }],
]);
const template = (id: string, exercises: [string, number][]) =>
  templateOf(id, {
    name: id,
    exercises: exercises.map(([exerciseId, sets]) => ({ exerciseId, sets, restSec: 90 })),
  });
const templates = new Map(
  [
    template("push", [
      ["bench", 6],
      ["crunch", 3],
      ["run", 1],
    ]),
    template("pull", [
      ["row", 3],
      ["crunch", 3],
    ]),
    template("legs", [["squat", 4]]),
    template("huge", [["bench", 30]]),
  ].map((t) => [t.id, t]),
);
const t = translator("en");
const analyze = (schedule: (string | null)[]) => analyzePlan(schedule, templates, meta, 120);

test("an empty plan has nothing to judge", () => {
  const a = analyze([null, null, null, null, null, null, null]);
  expect(a.pushPull).toEqual({ ok: null, value: null, missing: "both", more: null });
  expect(a.frequencyOk).toBeNull();
  expect(a.recoveryOk).toBeNull();
  expect(a.volumeOk).toBeNull();
});

test("balance names the side and sets that are missing", () => {
  const a = analyze(["push", "pull", "legs", null, null, null, null]);
  expect([a.push, a.pull, a.legs]).toEqual([6, 3, 4]);
  expect(a.pushPull).toMatchObject({ ok: false, value: 0.5, more: { side: "pull", sets: 2 } });
  expect(a.legsUpper).toMatchObject({ ok: true, more: null });
  expect(analyze(["pull", null, null, null, null, null, null]).pushPull).toMatchObject({
    ok: false,
    missing: "base",
  });
  expect(analyze(["legs", null, null, null, null, null, null]).legsUpper).toMatchObject({
    missing: "base",
  });
  expect(analyze(["legs", "legs", "push", null, null, null, null]).legsUpper).toMatchObject({
    more: { side: "upper", sets: 4 },
  });
  expect([planOk(a, "pushPull"), planValue(a, "pushPull"), planValue(a, "frequency")]).toEqual([
    false,
    0.5,
    null,
  ]);
  expect(planTip(a, "pushPull", t)).toEqual({
    text: t("pa.morePull", { sets: t("pa.pullSets", { count: 2 }) }),
    tip: true,
  });
  expect(planTip(analyze([null, null, null, null, null, null, null]), "pushPull", t)).toEqual({
    text: t("pa.pushPullNone"),
    tip: false,
  });
});

test("frequency and recovery count primary muscles only", () => {
  const a = analyze(["push", "push", "pull", null, null, null, null]);
  expect(a.frequency.get("Brust")).toBe(2);
  expect(a.frequency.get("Trizeps")).toBe(0);
  expect(a.once).toEqual(["Rücken"]);
  expect(a.never).toContain("Quadrizeps");
  // Brust on Monday and Tuesday overlaps; Bauch recovers fast and does not count
  expect(a.overlaps).toEqual([{ muscle: "Brust", from: 0, to: 1, sets: [6, 6] }]);
  // Sunday wraps to Monday
  expect(analyze(["pull", null, null, null, null, null, "pull"]).overlaps).toEqual([
    { muscle: "Rücken", from: 6, to: 0, sets: [3, 3] },
  ]);
});

test("volume flags long days and a week without rest", () => {
  const a = analyze(["huge", null, null, null, null, null, null]);
  expect(a.long.map((d) => d.template.id)).toEqual(["huge"]);
  expect(a.volumeOk).toBe(false);
  expect(planTip(a, "volume", t)?.text).toBe(
    t("pa.long", { count: 1, list: `huge (${t("wd.1")})`, sets: 25, minutes: 90 }),
  );
  expect(frequencyMuscles(a)[0]).toBe("Brust");
  const full = analyze(["push", "pull", "legs", "push", "pull", "legs", "legs"]);
  expect(full.noRestDay).toBe(true);
  expect(full.sets).toBe(9 + 6 + 4 + 9 + 6 + 4 + 4);
  expect(analyze(["legs", null, null, null, null, null, null]).loads[0]).toMatchObject({
    day: 0,
    exercises: 1,
    sets: 4,
    minutes: 14,
  });
});
