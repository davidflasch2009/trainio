import { e1rmFormulas } from "./analytics.ts";
import { weekStarts } from "./dates.ts";
import { hiitConfigOf } from "./heart.ts";
import type { JsonObject } from "./json.ts";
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

export const designs = ["gymlog", "glass", "pure", "plakat", "fokus", "schlicht", "sky"] as const;
/** Designs whose tab bar floats unless the user picks one. */
const floating = new Set<string>(["glass", "sky"]);
/** Liquid Glass's wallpapers and how much its glass blurs. */
export const walls = ["aurora", "ocean", "sunset", "forest", "graphite", "accent"] as const;
export const glassBlurs = { off: "0px", light: "12px", normal: "22px", strong: "36px" } as const;
export const appIcons = ["1", "2", "3", "4", "5", "6"] as const;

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
    focusView: f.woView === "focus",
    rpeColumn: f.simpleRPE === true,
    autoScroll: f.autoScroll !== false,
    sound: f.sound !== false,
    restSound: oneOf(["beep", "double", "gong", "bell"] as const, f.restSound, "beep"),
    restWarnSec: number(f.restWarnSec, 0),
    haptics: f.haptics !== false,
    hiit: hiitConfigOf(f.hiit),
    numpad: f.numpad !== false,
    confetti: f.confetti !== false,
    wakeLock: f.wakeLock !== false,
    prefill: f.prefillText === true,
    suggest: f.f_suggest !== false,
    finishConfirm: oneOf(["always", "open", "never"] as const, f.finishConfirm, "always"),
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
    design: oneOf(designs, f.design, "gymlog"),
    wall: oneOf(walls, f.wall, "aurora"),
    glassBlur: oneOf(["off", "light", "normal", "strong"] as const, f.glassBlur, "normal"),
    appIcon: oneOf(appIcons, typeof f.appIcon === "number" ? String(f.appIcon) : f.appIcon, "1"),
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
  appIcon: "1",
  defSets: 3,
  defReps: "8-12",
  carryNext: true,
  finishConfirm: "always",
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
  f_bodyFat: false,
  f_measures: false,
  f_photos: false,
  warmupBar: true,
  design: "gymlog",
  accent: "",
  wall: "aurora",
  glassBlur: "normal",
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
  woView: "list",
  woPrev: true,
  numpad: true,
  autoRest: true,
  autoScroll: true,
};
/** A stored setting, else its default. */
export const settingValue = (fields: JsonObject, key: string) =>
  fields[key] ?? settingDefaults[key] ?? null;
/** A flag: on until switched off, unless legacy starts it off. */
export const feature = (fields: JsonObject, key: string) => {
  const v = fields[key];
  return typeof v === "boolean" ? v : settingDefaults[key] !== false;
};

/** The attributes on <html> that select the look; Tag & Nacht adds the sky's phase. */
export const lookAttributes = (s: Settings, phase: string | null = null) => ({
  "data-design": s.design,
  "data-phase": s.design === "sky" ? phase : null,
  "data-radius": s.radius === "auto" ? null : s.radius,
  "data-font": s.font === "auto" ? null : s.font,
  "data-text": s.textSize === "m" ? null : s.textSize,
  "data-density": s.density === "normal" ? null : s.density,
  "data-contrast": s.contrast ? "high" : null,
  "data-nav": s.navStyle !== "auto" ? s.navStyle : floating.has(s.design) ? "floating" : "classic",
  "data-navlabels": s.navLabels ? null : "off",
  "data-motion": s.motion === "full" ? null : s.motion,
  "data-wall": s.design === "glass" ? s.wall : null,
});

/** The feature switches by group, as Mehr → Tabs & Funktionen lists them. */
export const featureList = [
  ["nav", ["f_exercises", "f_progress"]],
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
      "f_badges",
    ],
  ],
  ["body", ["f_bodyFat", "f_measures", "f_photos"]],
  [
    "workout",
    ["f_warmup", "f_plates", "f_suggest", "f_prs", "f_setTypes", "f_focus", "f_woExtras"],
  ],
  ["tools", ["f_arrow", "f_tools"]],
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
