import { expect, test } from "vite-plus/test";
import { contrast } from "./look.ts";
import { dayStart, legible, moonInfo, placeOf, skyState, sunTimes } from "./sky.ts";

const vienna = placeOf("Europe/Vienna", -60);
const utc = (iso: string) => Date.parse(`${iso}Z`);
const near = (ms: number | undefined, iso: string) => Math.abs((ms ?? 0) - utc(iso)) < 3 * 60_000;

test("sunrise and sunset come from the date and the place", () => {
  const june = sunTimes(utc("2026-06-21T12:00:00"), vienna.lat, vienna.lng);
  expect(near(june?.rise, "2026-06-21T02:53:00")).toBe(true);
  expect(near(june?.set, "2026-06-21T18:58:00")).toBe(true);
  expect(sunTimes(utc("2026-06-21T12:00:00"), 80, 15)).toBeNull();
});

test("an unknown time zone puts the sun at 48° and the zone's longitude", () => {
  expect(placeOf("Asia/Tokyo", -540)).toEqual({ lat: 48, lng: 135, name: "" });
  expect(vienna.name).toBe("Wien");
});

test("the day runs through dawn, day, dusk and night", () => {
  const d0 = dayStart(utc("2026-06-21T12:00:00"));
  const { s } = skyState(d0 + 12 * 36e5, vienna);
  const phaseAt = (t: number) => skyState(t, vienna).ph;
  expect([s.dawn - 1, s.dawn + 1, s.day + 1, s.dusk + 1, s.night + 1].map(phaseAt)).toEqual([
    "night",
    "dawn",
    "day",
    "dusk",
    "night",
  ]);
  const mid = skyState((s.day + s.dusk) / 2, vienna);
  expect(mid.pos).toBeCloseTo(1.5, 5);
});

test("the moon's phase follows the synodic month", () => {
  expect(moonInfo(utc("2026-01-03T10:03:00")).name).toBe("full");
  expect(moonInfo(utc("2026-01-18T19:52:00")).name).toBe("new");
});

test("sky behind text is lightened or darkened until the text reads", () => {
  const out = legible("#5b95dc", "day", true);
  expect(contrast("#0f2236", out)).toBeGreaterThanOrEqual(7);
  expect(contrast("#44607a", out)).toBeGreaterThanOrEqual(4.5);
  expect(legible("#ffffff", "day", false)).toBe("#ffffff");
});
