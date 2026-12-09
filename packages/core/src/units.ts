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
