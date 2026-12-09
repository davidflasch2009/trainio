import { expect, test } from "vite-plus/test";
import { fromUnit, parseNumber, toUnit } from "./units.ts";

test("kg and lb round-trip", () => {
  expect(toUnit(100, "kg")).toBe(100);
  expect(toUnit(fromUnit(225, "lb"), "lb")).toBeCloseTo(225, 9);
  expect(fromUnit(45, "lb")).toBeCloseTo(20.41, 2);
});

test("numbers accept a German decimal comma and reject junk", () => {
  expect(parseNumber("82,5")).toBe(82.5);
  expect(parseNumber(" 100 ")).toBe(100);
  expect(parseNumber("")).toBeNull();
  expect(parseNumber("8-12")).toBeNull();
});
