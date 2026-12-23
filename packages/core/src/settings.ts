import { e1rmFormulas } from "./analytics.ts";
import { weekStarts } from "./dates.ts";
import { hiitConfigOf } from "./heart.ts";
import type { JsonObject } from "./json.ts";
import { restSounds } from "./sounds.ts";
import { units } from "./units.ts";

export const settingsId = "settings";

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T) =>
  list.find((item) => item === value) ?? fallback;

const number = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const numbers = (value: unknown, fallback: number[]) =>
  Array.isArray(value) && value.every((x) => typeof x === "number")
    ? value.filter(Number.isFinite)
    : fallback;

export const themes = ["dark", "light", "system", "time"] as const;
export type Theme = (typeof themes)[number];

export const schemeOf = (theme: Theme, systemDark: boolean, hour: number) =>
  theme === "system"
    ? systemDark
      ? "dark"
      : "light"
    : theme === "time"
      ? hour >= 7 && hour < 19
        ? "light"
        : "dark"
      : theme;

export type Settings = ReturnType<typeof settingsOf>;

/** What the end of a workout looks like: nothing special, a short wave, or a whole anime fight. */
export const finales = ["off", "wave", "fight"] as const;

/** The designs on offer; any other stored design (`archive/designs` keeps the former ones) shows the first. */
export const designs = ["balance", "pure", "fokus", "schlicht"] as const;

export const settingsOf = (fields: JsonObject | undefined) => {
  const f = fields ?? {};
  const steps = Array.isArray(f.warmupSteps) ? f.warmupSteps : null;
  return {
    unit: oneOf(units, f.unit, "kg"),
    theme: oneOf(themes, f.theme, "dark"),
    weekStart: oneOf(weekStarts, f.weekStart, "monday"),
    defaultRestSec: number(f.defaultRestSec, 120),
    weightSteps: number(f.weightSteps, 2.5),
    activePlanId: typeof f.activePlanId === "string" ? f.activePlanId : "",
    weeklyGoal: number(f.weeklyGoal, 4),
    defSets: Math.min(10, Math.max(1, Math.round(number(f.defSets, 3)))),
    defReps: typeof f.defReps === "string" && f.defReps ? f.defReps : "8-12",
    carryNext: f.carryNext !== false,
    autoRest: f.autoRest !== false,
    showLast: f.woPrev !== false,
    collapse: f.woCollapse !== false,
    rpeColumn: f.simpleRPE === true,
    autoScroll: f.autoScroll !== false,
    sound: f.sound !== false,
    restSound: oneOf(restSounds, f.restSound, "beep"),
    restWarnSec: number(f.restWarnSec, 0),
    haptics: f.haptics !== false,
    hiit: hiitConfigOf(f.hiit),
    numpad: f.numpad !== false,
    confetti: f.confetti !== false,
    wakeLock: f.wakeLock !== false,
    prefill: f.prefillText === true,
    suggest: f.f_suggest !== false,
    finishConfirm: oneOf(["always", "open", "never"] as const, f.finishConfirm, "always"),
    finale: oneOf(finales, settingValue(f, "finale"), "off"),
    e1rmFormula: oneOf(e1rmFormulas, f.e1rmFormula, "epley"),
    restWarmSec: f.restWarmSec === "same" ? ("same" as const) : number(f.restWarmSec, 60),
    restDropSec:
      f.restDropSec === "normal" || f.restDropSec === undefined
        ? ("normal" as const)
        : number(f.restDropSec, 0),
    barKg: number(f.barKg, 20),
    platesKg: numbers(f.platesKg, [25, 20, 15, 10, 5, 2.5, 1.25]),
    platesLb: numbers(f.platesLb, [45, 35, 25, 10, 5, 2.5]),
    warmupBar: f.warmupBar !== false,
    warmupSteps: (
      steps ?? [
        [40, 5],
        [60, 3],
        [80, 2],
      ]
    ).flatMap((step) => {
      if (!Array.isArray(step)) return [];
      const [pct, reps] = step;
      return typeof pct === "number" && typeof reps === "number" && pct > 0 && pct < 100
        ? [[pct, reps] as const]
        : [];
    }),
    displayName: typeof f.displayName === "string" ? f.displayName : "",
    homeTiles: Array.isArray(f.homeTiles)
      ? f.homeTiles.filter((x): x is string => typeof x === "string")
      : ["streak", "volume", "workouts", "next"],
    homeStats: f.homeStats !== false,
    homeRecent: number(f.homeRecent, 3),
    homeLiftEx: typeof f.homeLiftEx === "string" ? f.homeLiftEx : "",
    motion: oneOf(["full", "reduced", "off"] as const, f.motion, "full"),
    radius: oneOf(["auto", "sharp", "medium", "round"] as const, f.radius, "auto"),
    font: oneOf(
      ["auto", "system", "rounded", "serif", "mono", "condensed"] as const,
      f.font,
      "auto",
    ),
    textSize: typeof f.textSize === "string" ? f.textSize : "m",
    density: typeof f.density === "string" ? f.density : "normal",
    contrast: f.contrast === true,
    navStyle: oneOf(["auto", "classic", "floating"] as const, f.navStyle, "auto"),
    navLabels: f.navLabels !== false,
    design: oneOf(designs, f.design, "balance"),
  };
};

/** Legacy's defaults for the stored settings: what a control shows and a flag means while unset. */
export const settingDefaults: JsonObject = {
  unit: "kg",
  theme: "dark",
  weekStart: "monday",
  defaultRestSec: 120,
  weightSteps: 2.5,
  notifyRestDone: true,
  activePlanId: "",
  weeklyGoal: 4,
  sex: "m",
  birthYear: null,
  hrMax: null,
  rhrMode: "tap",
  sound: true,
  wakeLock: true,
  defSets: 3,
  defReps: "8-12",
  carryNext: true,
  finishConfirm: "always",
  finale: "off",
  e1rmFormula: "epley",
  progPeriod: "last",
  restWarmSec: 60,
  restDropSec: "normal",
  restWarnSec: 0,
  restSound: "beep",
  homeTiles: ["streak", "volume", "workouts", "next"],
  homeLiftEx: "",
  homeHeart: true,
  toastsEnabled: true,
  toast_confirm: false,
  toast_workout: true,
  toast_pr: true,
  toast_sync: true,
  toast_update: true,
  prefillText: false,
  displayName: "",
  barKg: 20,
  warmupBar: true,
  design: "balance",
  accent: "",
  radius: "auto",
  font: "auto",
  textSize: "m",
  density: "normal",
  contrast: false,
  navStyle: "auto",
  navLabels: true,
  startTab: "last",
  motion: "full",
  haptics: true,
  confetti: true,
  homeStats: true,
  homeRecent: 3,
  woCollapse: true,
  simpleRPE: false,
  woPrev: true,
  numpad: true,
  autoRest: true,
  autoScroll: true,
};
/** A stored setting, else its default. The fight was a switch of its own before there was a choice. */
export const settingValue = (fields: JsonObject, key: string) =>
  fields[key] ??
  (key === "finale" && fields.animeFinale === true ? "fight" : settingDefaults[key]) ??
  null;
/** A flag: on until switched off, unless legacy starts it off. */
export const feature = (fields: JsonObject, key: string) => {
  const v = fields[key];
  return typeof v === "boolean" ? v : settingDefaults[key] !== false;
};

/** The attributes on <html> that select the look. */
export const lookAttributes = (s: Settings) => ({
  "data-design": s.design,
  "data-radius": s.radius === "auto" ? null : s.radius,
  "data-font": s.font === "auto" ? null : s.font,
  "data-text": s.textSize === "m" ? null : s.textSize,
  "data-density": s.density === "normal" ? null : s.density,
  "data-contrast": s.contrast ? "high" : null,
  "data-nav": s.navStyle === "floating" ? "floating" : "classic",
  "data-navlabels": s.navLabels ? null : "off",
  "data-motion": s.motion === "full" ? null : s.motion,
});

/** The feature switches by group, as Mehr → Tabs & Funktionen lists them. */
export const featureList = [
  ["nav", ["f_progress"]],
  [
    "progress",
    [
      "f_score",
      "f_strength",
      "f_volume",
      "f_muscles",
      "f_cardio",
      "f_heart",
      "f_body",
      "f_moreStats",
    ],
  ],
  ["workout", ["f_warmup", "f_plates", "f_suggest", "f_prs", "f_setTypes", "f_woExtras"]],
  ["tools", ["f_tools"]],
] as const;

/** A birth year typed in, for someone at least 8 years old and born after 1920; else none. */
export const birthYearInput = (value: string, year: number) => {
  const y = Number.parseInt(value, 10);
  return y > 1920 && y <= year - 8 ? y : null;
};

/** A maximum heart rate typed in, from 120 to 230; else none. */
export const hrMaxInput = (value: string) => {
  const n = Number.parseInt(value, 10);
  return n >= 120 && n <= 230 ? n : null;
};

/** A rep goal typed in, "8" or "8-12", with spaces and long dashes tolerated; else null. */
export const repsInput = (value: string) => {
  const v = value.trim().replaceAll(/\s+/g, "").replaceAll(/[–—]/g, "-");
  return /^\d{1,3}(-\d{1,3})?$/.test(v) ? v : null;
};

/** Warm-up schemes to start from: percent of the work weight and reps per set. */
export const warmupPresets = [
  [
    "short",
    [
      [50, 8],
      [75, 3],
    ],
  ],
  [
    "standard",
    [
      [40, 5],
      [60, 3],
      [80, 2],
    ],
  ],
  [
    "strength",
    [
      [40, 5],
      [55, 3],
      [70, 2],
      [85, 1],
      [92, 1],
    ],
  ],
] as const satisfies readonly (readonly [string, readonly (readonly [number, number])[]])[];
