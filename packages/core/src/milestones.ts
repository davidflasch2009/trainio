import { streak } from "./analytics.ts";
import type { Format } from "./format.ts";
import type { Key, Translate } from "./i18n.ts";
import type { IconName } from "./icons.ts";
import type { Model } from "./model.ts";
import { big3, tierOf } from "./progress.ts";

type Unit = "count" | "weeks" | "hours" | "tons" | "weight" | "km";
export type Milestone = {
  icon: IconName;
  label: Key;
  value: number;
  tiers: readonly number[];
  unit: Unit;
};

const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const tierKeys = ["ms.tier.0", "ms.tier.1", "ms.tier.2", "ms.tier.3", "ms.tier.4"] as const;

/** Bronze, Silber, Gold, Platin, Diamant. */
export const tierName = (t: Translate, i: number) => t(tierKeys[i] ?? "ms.tier.0");

/** A milestone value as the user reads it. */
export function milestoneText(f: Format, t: Translate, unit: Unit, v: number) {
  const n = f.number(v, 0);
  if (unit === "weeks") return t("ms.weeks", { n });
  if (unit === "hours") return `${n} h`;
  if (unit === "tons") return `${f.number(v / 1000, v < 10000 ? 1 : 0)} t`;
  if (unit === "weight") return f.weight(v, 0);
  if (unit === "km") return `${n} km`;
  return n;
}

/** One milestone: its value and the 5 tier thresholds. */
const m = (icon: IconName, label: Key, value: number, tiers: readonly number[], unit: Unit) => ({
  icon,
  label,
  value,
  tiers,
  unit,
});

/** The 15 milestones with 5 tiers each, by group, and the special badges. */
export function milestones(model: Model, today: number) {
  const { index, settings } = model;
  const rows = index.rows;
  const strength = rows.filter((r) => !r.cardioOnly);
  const bestOf = (ids: readonly string[]) =>
    Math.max(
      0,
      ...ids.flatMap((id) =>
        (index.sessions.get(id) ?? []).flatMap((s) => (s.kind === "strength" ? [s.best] : [])),
      ),
    );
  const lifts = big3.map(bestOf);
  const perMonth = new Map<string, number>();
  for (const r of strength)
    perMonth.set(r.date.slice(0, 7), (perMonth.get(r.date.slice(0, 7)) ?? 0) + 1);
  const exercises = new Set(rows.flatMap((r) => [...r.exercises, ...Object.keys(r.cardioBy)])).size;
  const groups: (readonly [Key, Milestone[]])[] = [
    [
      "ms.training",
      [
        m("dumbbell", "ms.workouts", strength.length, [10, 50, 100, 250, 500], "count"),
        m(
          "flame",
          "ms.streak",
          streak(rows, today, settings.weekStart).best,
          [4, 12, 26, 52, 104],
          "weeks",
        ),
        m("calendar", "ms.month", Math.max(0, ...perMonth.values()), [8, 12, 16, 20, 25], "count"),
        m(
          "timer",
          "ms.time",
          sum(rows.map((r) => r.durationSec)) / 3600,
          [10, 50, 100, 250, 500],
          "hours",
        ),
        m("layers", "ms.exercises", exercises, [10, 25, 50, 75, 100], "count"),
      ],
    ],
    [
      "ms.volume",
      [
        m(
          "bolt",
          "ms.tonnage",
          sum(rows.map((r) => r.volume)),
          [10000, 100000, 500000, 1e6, 2.5e6],
          "tons",
        ),
        m(
          "list",
          "ms.sets",
          sum(rows.map((r) => r.sets)),
          [500, 2500, 5000, 10000, 25000],
          "count",
        ),
        m(
          "repeat",
          "ms.reps",
          sum(rows.map((r) => r.reps)),
          [5000, 25000, 50000, 100000, 250000],
          "count",
        ),
        m("trophy", "ms.prs", index.prEvents.length, [1, 10, 25, 50, 100], "count"),
      ],
    ],
    [
      "ms.strength",
      [
        m("plate", "ms.bench", lifts[0] ?? 0, [60, 80, 100, 120, 140], "weight"),
        m("plate", "ms.squat", lifts[1] ?? 0, [80, 100, 140, 180, 220], "weight"),
        m("plate", "ms.deadlift", lifts[2] ?? 0, [100, 140, 180, 220, 260], "weight"),
        m(
          "target",
          "ms.big3",
          lifts.every((v) => v > 0) ? sum(lifts) : 0,
          [300, 400, 500, 600, 700],
          "weight",
        ),
      ],
    ],
    [
      "ms.cardio",
      [
        m(
          "heart",
          "ms.cardioTime",
          sum(rows.map((r) => r.cardioSec)) / 3600,
          [5, 25, 50, 100, 250],
          "hours",
        ),
        m("flag", "ms.cardioKm", sum(rows.map((r) => r.cardioKm)), [25, 100, 250, 500, 1000], "km"),
      ],
    ],
  ];
  const all = groups.flatMap((g) => g[1]);
  const hours = rows
    .filter((r) => r.startedAt && !r.imported)
    .map((r) => new Date(r.startedAt).getHours());
  const special: (readonly [IconName, Key, Key | null, boolean])[] = [
    ["sun", "ms.early", "ms.earlySub", hours.some((h) => h < 7)],
    ["moon", "ms.night", "ms.nightSub", hours.some((h) => h >= 21)],
    ["timer", "ms.marathon", "ms.marathonSub", rows.some((r) => r.durationSec >= 7200)],
    ["flag", "ms.first", null, rows.length > 0],
  ];
  return {
    groups,
    special,
    got: sum(all.map((x) => tierOf(x.value, x.tiers).n)),
    total: all.length * tierKeys.length,
  };
}
