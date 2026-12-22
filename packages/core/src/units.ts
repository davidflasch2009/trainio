import type { Language } from "./i18n.ts";

export const kgPerLb = 0.45359237;

export const units = ["kg", "lb"] as const;
export type Unit = (typeof units)[number];

export const toUnit = (kg: number, unit: Unit) => (unit === "lb" ? kg / kgPerLb : kg);
export const fromUnit = (value: number, unit: Unit) => (unit === "lb" ? value * kgPerLb : value);

export const parseNumber = (input: string) => {
  const text = input.trim().replace(",", ".");
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
};

/** A number for an input field: the language's decimal sign, no grouping. */
export const decimalText = (value: number | null, language: Language) =>
  value === null ? "" : language === "de" ? String(value).replace(".", ",") : String(value);

/** A weight for an input field: in the unit, to 0.01 kg or 0.1 lb. */
export const weightInput = (kg: number | null, unit: Unit, language: Language) =>
  kg === null
    ? ""
    : decimalText(
        Math.round(toUnit(kg, unit) * (unit === "lb" ? 10 : 100)) / (unit === "lb" ? 10 : 100),
        language,
      );
