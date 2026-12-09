import { expect, onTestFinished, test, vi } from "vite-plus/test";
import { categories, equipments, muscles, regions } from "./exercises.ts";
import {
  categoryLabel,
  equipmentLabel,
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
