import { expect, test } from "vite-plus/test";
import { formatter } from "./format.ts";

test("weights, volume and durations in the user's unit and language", () => {
  const de = formatter("de", "kg");
  expect(de.weight(82.5)).toBe("82,5 kg");
  expect(de.volume(9_999)).toBe("9.999 kg");
  expect(de.volume(12_345)).toBe("12,3 t");
  expect(de.duration(45 * 60)).toBe("45 min");
  expect(de.duration(95 * 60)).toBe("1 h 35 min");
  expect(de.duration(0)).toBe("–");
  expect(de.day("2026-12-09", { weekday: "long", day: "numeric", month: "long" })).toBe(
    "Mittwoch, 9. Dezember",
  );
  const en = formatter("en", "lb");
  expect(en.weight(100)).toBe("220.5 lb");
  expect(en.volume(10_000)).toBe("22 k lb");
});
