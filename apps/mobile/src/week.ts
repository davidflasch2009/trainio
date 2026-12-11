import { t } from "./i18n.ts";

export const days = [0, 1, 2, 3, 4, 5, 6] as const;
const long = [
  "weekday.0",
  "weekday.1",
  "weekday.2",
  "weekday.3",
  "weekday.4",
  "weekday.5",
  "weekday.6",
] as const;
/** Short weekday names, Monday first (the stored `wd.*` keys start on Sunday). */
const short = ["wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6", "wd.0"] as const;
export const weekday = (i: number) => t(long[i] ?? "weekday.0");
export const wd = (i: number) => t(short[i] ?? "wd.1");
