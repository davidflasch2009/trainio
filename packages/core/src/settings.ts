import { e1rmFormulas } from "./analytics.ts";
import { weekStarts } from "./dates.ts";
import type { JsonObject } from "./json.ts";
import { units } from "./units.ts";

export const settingsId = "settings";

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T) =>
  list.find((item) => item === value) ?? fallback;

const number = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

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
  };
};
