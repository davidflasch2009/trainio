import { expect, test } from "vite-plus/test";
import {
  dayNumber,
  dayOfNumber,
  formatClock,
  isDay,
  isoWeek,
  parseDuration,
  weekStartOf,
} from "./dates.ts";

test("day numbers round-trip and ignore the time zone", () => {
  expect(dayOfNumber(dayNumber("2026-03-29"))).toBe("2026-03-29");
  expect(dayNumber("2026-03-30") - dayNumber("2026-03-29")).toBe(1);
  expect(isDay("2026-02-29")).toBe(false);
  expect(isDay("2024-02-29")).toBe(true);
  expect(isDay("2026-1-01")).toBe(false);
});

test("weeks start on the chosen day", () => {
  const wednesday = dayNumber("2026-12-09");
  expect(dayOfNumber(weekStartOf(wednesday, "monday"))).toBe("2026-12-07");
  expect(dayOfNumber(weekStartOf(wednesday, "sunday"))).toBe("2026-12-06");
  expect(dayOfNumber(weekStartOf(dayNumber("2026-12-06"), "monday"))).toBe("2026-11-30");
});

test("ISO weeks across year ends", () => {
  expect(isoWeek(dayNumber("2026-01-01"))).toEqual({ year: 2026, week: 1 });
  expect(isoWeek(dayNumber("2027-01-01"))).toEqual({ year: 2026, week: 53 });
  expect(isoWeek(dayNumber("2024-12-30"))).toEqual({ year: 2025, week: 1 });
  expect(isoWeek(dayNumber("2026-12-09"))).toEqual({ year: 2026, week: 50 });
});

test("durations: minutes, decimal minutes and clock forms", () => {
  expect(parseDuration("30")).toBe(1800);
  expect(parseDuration("30,5")).toBe(1830);
  expect(parseDuration("30:15")).toBe(1815);
  expect(parseDuration("1:05:00")).toBe(3900);
  expect(parseDuration("0")).toBeNull();
  expect(parseDuration("abc")).toBeNull();
  expect(formatClock(3900)).toBe("1:05:00");
  expect(formatClock(75.9)).toBe("01:15");
  expect(formatClock(-3)).toBe("00:00");
});
