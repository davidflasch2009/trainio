import type { Language } from "./i18n.ts";
import { toUnit, type Unit } from "./units.ts";

const pad = (n: number) => String(n).padStart(2, "0");

export function formatter(language: Language, unit: Unit) {
  const numbers = new Map<number, Intl.NumberFormat>();
  const number = (value: number, digits = 1) => {
    let format = numbers.get(digits);
    if (!format) {
      format = new Intl.NumberFormat(language, { maximumFractionDigits: digits });
      numbers.set(digits, format);
    }
    return format.format(value);
  };
  return {
    number,
    weight: (kg: number, digits = 1) => `${number(toUnit(kg, unit), digits)} ${unit}`,
    volume: (kg: number) => {
      const value = toUnit(kg, unit);
      if (Math.abs(value) >= 10_000)
        return `${number(value / 1000, 1)} ${unit === "lb" ? "k lb" : "t"}`;
      return `${number(value, 0)} ${unit}`;
    },
    duration: (seconds: number) => {
      if (!seconds) return "–";
      const minutes = Math.round(seconds / 60);
      return minutes < 60
        ? `${minutes} min`
        : `${Math.floor(minutes / 60)} h ${pad(minutes % 60)} min`;
    },
    day: (day: string, options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(language, options).format(new Date(`${day}T00:00`)),
  };
}

export type Format = ReturnType<typeof formatter>;
