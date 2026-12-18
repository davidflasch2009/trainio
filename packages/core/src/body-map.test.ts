import { expect, test } from "vite-plus/test";
import { bodyMaps, figureOf } from "./body-map.ts";
import { regionKeys } from "./muscles.ts";

test("both figures draw every region and nothing else", () => {
  for (const figure of Object.values(bodyMaps)) {
    const drawn = Object.values(figure).flatMap((v) =>
      Object.keys(v.paired).concat(Object.values(v.sections).flatMap(Object.keys)),
    );
    expect(new Set(drawn.filter((k) => k !== "neutral"))).toEqual(new Set(regionKeys));
  }
});

test("the profile's sex picks the figure, the male one without it", () => {
  expect(figureOf("f")).toBe(bodyMaps.f);
  expect(figureOf("m")).toBe(bodyMaps.m);
  expect(figureOf(undefined)).toBe(bodyMaps.m);
});
