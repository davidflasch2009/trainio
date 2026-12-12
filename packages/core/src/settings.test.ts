import { expect, test } from "vite-plus/test";
import {
  birthYearInput,
  feature,
  hrMaxInput,
  lookAttributes,
  repsInput,
  schemeOf,
  settingsOf,
} from "./settings.ts";

test("missing settings fall back to the legacy defaults", () => {
  expect(settingsOf(undefined)).toMatchObject({
    unit: "kg",
    weekStart: "monday",
    defaultRestSec: 120,
    weightSteps: 2.5,
    defSets: 3,
    defReps: "8-12",
    carryNext: true,
    prefill: false,
    suggest: true,
    restWarmSec: 60,
    restDropSec: "normal",
    homeTiles: ["streak", "volume", "workouts", "next"],
    homeStats: true,
    homeRecent: 3,
    motion: "full",
    warmupSteps: [
      [40, 5],
      [60, 3],
      [80, 2],
    ],
  });
});

test("stored settings are read leniently", () => {
  const s = settingsOf({
    unit: "lb",
    weekStart: "friday",
    defSets: 40,
    restWarmSec: "same",
    restDropSec: 0,
    f_suggest: false,
    prefillText: true,
    warmupSteps: [[50, 5], [100, 1], "x", [0, 3]],
  });
  expect(s).toMatchObject({
    unit: "lb",
    weekStart: "monday",
    defSets: 10,
    restWarmSec: "same",
    restDropSec: 0,
    suggest: false,
    prefill: true,
  });
  expect(s.warmupSteps).toEqual([[50, 5]]);
});

test("the app icon is one of the six, stored as text or number", () => {
  expect(settingsOf({ appIcon: "4" }).appIcon).toBe("4");
  expect(settingsOf({ appIcon: 3 }).appIcon).toBe("3");
  expect(settingsOf({ appIcon: "9" }).appIcon).toBe("1");
  expect(settingsOf({}).appIcon).toBe("1");
});

test("the colour scheme follows the setting, the system or the time of day", () => {
  expect(settingsOf({}).theme).toBe("dark");
  expect(schemeOf("light", true, 3)).toBe("light");
  expect(schemeOf("system", true, 12)).toBe("dark");
  expect(schemeOf("system", false, 12)).toBe("light");
  expect(schemeOf("time", true, 7)).toBe("light");
  expect(schemeOf("time", false, 19)).toBe("dark");
});

test("flags are on unless switched off, except those legacy starts with off", () => {
  expect(feature({}, "f_score")).toBe(true);
  expect(feature({ f_score: false }, "f_score")).toBe(false);
  const off = [
    "f_bodyFat",
    "f_measures",
    "f_photos",
    "toast_confirm",
    "prefillText",
    "simpleRPE",
    "contrast",
  ];
  expect(off.map((k) => feature({}, k))).toEqual(off.map(() => false));
  expect(feature({}, "woPrev")).toBe(true);
  expect(feature({ f_photos: true }, "f_photos")).toBe(true);
});

test("look attributes leave defaults out", () => {
  expect(lookAttributes(settingsOf({}))).toEqual({
    "data-design": "gymlog",
    "data-phase": null,
    "data-radius": null,
    "data-font": null,
    "data-text": null,
    "data-density": null,
    "data-contrast": null,
    "data-nav": "classic",
    "data-navlabels": null,
    "data-motion": null,
    "data-wall": null,
  });
  expect(
    lookAttributes(
      settingsOf({ radius: "round", motion: "off", navLabels: false, contrast: true }),
    ),
  ).toMatchObject({
    "data-radius": "round",
    "data-motion": "off",
    "data-navlabels": "off",
    "data-contrast": "high",
  });
});

test("Tag & Nacht shows the sky's phase and floats its tab bar", () => {
  expect(lookAttributes(settingsOf({ design: "sky" }), "dusk")).toMatchObject({
    "data-phase": "dusk",
    "data-nav": "floating",
  });
  expect(lookAttributes(settingsOf({}), "dusk")["data-phase"]).toBeNull();
});

test("Liquid Glass floats its tab bar and shows its wallpaper unless told otherwise", () => {
  expect(lookAttributes(settingsOf({ design: "glass", wall: "ocean" }))).toMatchObject({
    "data-nav": "floating",
    "data-wall": "ocean",
  });
  expect(lookAttributes(settingsOf({ design: "glass", navStyle: "classic" }))).toMatchObject({
    "data-nav": "classic",
    "data-wall": "aurora",
  });
  expect(lookAttributes(settingsOf({ design: "plakat", wall: "ocean" }))).toMatchObject({
    "data-nav": "classic",
    "data-wall": null,
  });
});

test("typed profile and rep settings keep only plausible values", () => {
  expect(["1920", "1990", "2018", "2019", "x"].map((v) => birthYearInput(v, 2026))).toEqual([
    null,
    1990,
    2018,
    null,
    null,
  ]);
  expect(["119", "120", "230", "231", ""].map(hrMaxInput)).toEqual([null, 120, 230, null, null]);
  expect(["8 – 12", "10", "8-", "1000"].map(repsInput)).toEqual(["8-12", "10", null, null]);
});
