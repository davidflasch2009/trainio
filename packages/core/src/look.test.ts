import { expect, test } from "vite-plus/test";
import { accentVars, contrast, lookColors, validHex } from "./look.ts";

test("an accent colour gets a readable text variant and the ink that contrasts more", () => {
  expect(validHex("#39FF88")).toBe(true);
  expect(validHex("39ff88")).toBe(false);
  expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 5);
  // yellow on white is too faint: the text variant darkens until it reads
  const light = accentVars("#facc15", "light", "#ffffff");
  expect(contrast(light["--accent-text"], "#ffffff")).toBeGreaterThanOrEqual(4.5);
  expect(light["--accent-ink"]).toBe("#0b0d10");
  expect(light["--accent-soft"]).toBe("rgba(250,204,21,0.13)");
  // on a dark card blue already reads; dark ink contrasts more with it than white
  const dark = accentVars("#0a84ff", "dark", "#151b2a");
  expect(dark["--accent-text"]).toBe("#0a84ff");
  expect(dark["--accent-ink"]).toBe("#0b0d10");
  expect(contrast(dark["--accent-text"], "#151b2a")).toBeGreaterThanOrEqual(4.5);
});

test("the look settings put an own accent and high contrast over a design's colours", () => {
  const base = {
    bg: "#000000",
    surface: "#161618",
    text: "#ffffff",
    textDim: "#a1a1a6",
    textFaint: "#8c8c90",
    border: "#262629",
    borderStrong: "#3a3a3e",
    accent: "#0973de",
    accentText: "#4da3ff",
    accentInk: "#ffffff",
    accentSoft: "rgba(10, 132, 255, 0.16)",
    danger: "#ff453a",
  };
  expect(lookColors(base, "dark", "", false)).toEqual(base);
  expect(lookColors(base, "dark", "red", false)).toEqual(base);
  expect(lookColors(base, "dark", "#EF4444", false)).toEqual({
    ...base,
    accent: "#ef4444",
    accentText: accentVars("#ef4444", "dark", "#161618")["--accent-text"],
    accentInk: accentVars("#ef4444", "dark", "#161618")["--accent-ink"],
    accentSoft: "rgba(239,68,68,0.16)",
  });
  expect(lookColors(base, "dark", "", true)).toEqual({
    ...base,
    textDim: "#dbdbdb",
    textFaint: "#adadad",
    border: "#474747",
    borderStrong: "#737373",
  });
});
