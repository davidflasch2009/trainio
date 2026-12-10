import type { Unit } from "./units.ts";

export const allPlates: Record<Unit, readonly number[]> = {
  kg: [50, 25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5, 0.25],
  lb: [55, 45, 35, 25, 10, 5, 2.5, 1.25],
};

export const plateColors: Readonly<Record<number, string>> = {
  50: "#2b2f36",
  2: "#5a6170",
  1: "#b9bec7",
  0.25: "#d9d9d9",
  55: "#e5484d",
  25: "#e5484d",
  20: "#3987e5",
  15: "#eda100",
  10: "#1baf7a",
  5: "#e8e8e8",
  2.5: "#3a3f4a",
  1.25: "#9aa3af",
  0.5: "#c3c2b7",
  45: "#3987e5",
  35: "#eda100",
};
export const plateColor = (plate: number) => plateColors[plate] ?? "#8a8f98";

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Plates per side for a total on a bar, heaviest first; `rest` is what cannot be loaded. */
export function platesFor(total: number, bar: number, plates: readonly number[]) {
  let side = (total - bar) / 2;
  const out: number[] = [];
  if (side < 0) return { out, rest: side * 2 };
  for (const plate of [...plates].sort((a, b) => b - a))
    while (side >= plate - 1e-9) {
      out.push(plate);
      side = round(side - plate, 4);
    }
  return { out, rest: round(side * 2, 3) };
}
