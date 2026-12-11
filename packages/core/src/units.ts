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

/** A weight for an input field: in the unit, to 0.01 kg or 0.1 lb, with a decimal comma. */
export const weightInput = (kg: number | null, unit: Unit) =>
  kg === null
    ? ""
    : String(
        Math.round(toUnit(kg, unit) * (unit === "lb" ? 10 : 100)) / (unit === "lb" ? 10 : 100),
      ).replace(".", ",");
