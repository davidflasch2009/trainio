import { expect, onTestFinished, test, vi } from "vite-plus/test";
import { seedRows } from "./exerciseSeeds.ts";
import { seedEnglish } from "./exerciseSeedsEn.ts";
import { categories, equipments, muscles, regions, seedExercises } from "./exercises.ts";
import {
  categoryLabel,
  collectionCount,
  equipmentLabel,
  exerciseName,
  exerciseTip,
  muscleLabel,
  pickLanguage,
  regionLabel,
  translator,
} from "./i18n.ts";

test("pickLanguage takes the first supported language and falls back to English", () => {
  expect(pickLanguage(["fr-FR", "de-AT", "en-US"])).toBe("de");
  expect(pickLanguage(["fr"])).toBe("en");
});

test("translator picks the plural form without Intl.PluralRules, which Hermes lacks", () => {
  vi.stubGlobal("Intl", { NumberFormat: Intl.NumberFormat });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  expect(translator("de")("sets.count", { count: 1 })).toBe("1 Satz");
  expect(translator("en")("sets.count", { count: 1200 })).toBe("1,200 sets");
});

test("every stored value has a label in both languages", () => {
  for (const t of [translator("en"), translator("de")]) {
    for (const c of categories) expect(categoryLabel(t, c)).not.toContain("{");
    for (const e of equipments) expect(equipmentLabel(t, e)).toBeTruthy();
    for (const m of muscles) expect(muscleLabel(t, m)).toBeTruthy();
    for (const [r] of regions) expect(regionLabel(t, r)).toBeTruthy();
  }
  expect(muscleLabel(translator("en"), "Gesäß")).toBe("Glutes");
});

test("a count of 1 takes the singular, also when it comes formatted", () => {
  const t = translator("en");
  expect(t("pg.longest", { count: 1 })).toBe("Longest streak: 1 week");
  expect(t("sets.count", { count: "1" })).toBe("1 set");
  expect(t("sets.count", { count: "1.5" })).toBe("1.5 sets");
  expect(collectionCount(translator("de"), "workouts", 1)).toBe("1 Workout");
});

test("a built-in exercise shows English text in English until the user changes it", () => {
  expect(Object.keys(seedEnglish).sort()).toEqual(seedRows.map(([id]) => id).sort());
  const en = translator("en");
  const de = translator("de");
  const bench = seedExercises().find((e) => e.id === "ex_bankdruecken")!;
  expect(exerciseName(en, bench)).toBe("Bench Press");
  expect(exerciseTip(en, bench)).toMatch(/^Shoulder blades together/);
  expect(exerciseName(de, bench)).toBe("Bankdrücken");
  expect(exerciseName(en, { ...bench, name: "Mein Bankdrücken" })).toBe("Mein Bankdrücken");
  expect(exerciseTip(en, { ...bench, notes: "" })).toBe("");
  expect(exerciseName(en, { id: "custom1", name: "Bankdrücken" })).toBe("Bankdrücken");
});
