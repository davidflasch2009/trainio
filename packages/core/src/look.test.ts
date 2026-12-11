import { expect, test } from "vite-plus/test";
import { accentVars, contrast, validHex } from "./look.ts";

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
