import { expect, test } from "vite-plus/test";
import { tonesOf, wavOf } from "./sounds.ts";

test("a sound renders as a mono 16-bit WAV that rises, peaks and falls silent", () => {
  const wav = wavOf(tonesOf("warn"), 8000);
  const view = new DataView(wav.buffer);
  expect(new TextDecoder().decode(wav.slice(0, 4))).toBe("RIFF");
  expect(new TextDecoder().decode(wav.slice(8, 16))).toBe("WAVEfmt ");
  expect(view.getUint32(24, true)).toBe(8000);
  const samples = (wav.length - 44) / 2;
  expect(samples).toBe(Math.ceil((0.12 + 0.03) * 8000));
  const at = (s: number) => Math.abs(view.getInt16(44 + Math.round(s * 8000) * 2, true));
  const around = (s: number) => Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(s + k / 8000)));
  expect(around(0.015)).toBeGreaterThan(0.12 * 32767);
  expect(around(0.015)).toBeLessThanOrEqual(0.16 * 32767);
  expect(around(0.1)).toBeLessThan(around(0.015));
  expect(at(0.14)).toBe(0);
});
