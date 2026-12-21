import { expect, test } from "vite-plus/test";
import { dayNumber } from "./dates.ts";
import type { JsonObject } from "./json.ts";
import { seedDocs } from "./legacy.ts";
import { modelOf } from "./model.ts";
import { entry, set } from "./testing.ts";
import {
  consistency,
  latestAnd4wBefore,
  monthCounts,
  movedTile,
  tilesOf,
  toggledTile,
  weekPair,
} from "./tiles.ts";

const workout = (date: string, entries: JsonObject[], extra: JsonObject = {}) => ({
  id: `workouts/${date}`,
  updatedAt: 1,
  data: {
    date,
    startedAt: new Date(`${date}T10:00`).getTime(),
    durationSec: 3600,
    entries,
    ...extra,
  },
});

test("the chosen tiles: unknown ones dropped, hidden ones kept in place, moved among the shown", () => {
  const { all, on, off } = tilesOf(["streak", "nope", "bw", "volume"], { f_body: false });
  expect(all).toEqual(["streak", "bw", "volume"]);
  expect(on).toEqual(["streak", "volume"]);
  expect(off).not.toContain("bw");
  expect(off).toContain("next");
  expect(toggledTile(all, "volume")).toEqual(["streak", "bw"]);
  expect(toggledTile(all, "next")).toEqual(["streak", "bw", "volume", "next"]);
  // the hidden body weight tile stays between them
  expect(movedTile(all, on, "volume", -1)).toEqual(["volume", "bw", "streak"]);
  expect(movedTile(all, on, "streak", -1)).toBeNull();
  expect(movedTile(all, on, "volume", 1)).toBeNull();
});

test("tile figures: this week against last, the month, consistency and 4 weeks back", () => {
  const model = modelOf([
    ...seedDocs(1),
    workout("2026-11-10", [entry("ex_bankdruecken", [set(5, 100)])]),
    workout("2026-11-30", [entry("ex_bankdruecken", [set(5, 100), set(5, 100)])]),
    workout("2026-12-02", [entry("ex_kniebeuge", [set(5, 120)])]),
    workout("2026-12-08", [entry("ex_kniebeuge", [set(5, 120), set(5, 120), set(5, 120)])]),
  ]);
  const rows = model.index.rows;
  const today = dayNumber("2026-12-09");
  // Wednesday: this week Mon–Wed (3 sets) against last week Mon–Tue, as nothing was done today
  expect(weekPair(rows, today, "monday", "sets")).toEqual({ now: 3, before: 2 });
  expect(monthCounts(rows, today, new Date(2026, 11, 9))).toEqual({ now: 2, before: 2 });
  // goal 4 days a week by default: no week reached it
  expect(consistency(model, today)).toEqual({ goal: 4, hit: 0 });
  const days = rows.map((r) => ({ day: r.day }));
  expect(latestAnd4wBefore(days).old?.day).toBe(dayNumber("2026-11-10"));
  expect(latestAnd4wBefore([])).toEqual({ last: undefined, old: undefined });
});
