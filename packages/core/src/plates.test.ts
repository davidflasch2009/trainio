import { expect, test } from "vite-plus/test";
import { platesFor } from "./plates.ts";

test("plates per side load the heaviest first and report what is left over", () => {
  expect(platesFor(100, 20, [25, 20, 10, 5, 2.5, 1.25])).toEqual({ out: [25, 10, 5], rest: 0 });
  expect(platesFor(61, 20, [20, 10, 5, 2.5, 1.25])).toEqual({ out: [20], rest: 1 });
  expect(platesFor(15, 20, [20])).toEqual({ out: [], rest: -5 });
});
