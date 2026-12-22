const pad = (n: number) => String(n).padStart(2, "0");
const msPerDay = 86_400_000;

export const isoDate = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const dayNumber = (day: string) => {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / msPerDay);
};

export const dayOfNumber = (n: number) => {
  const date = new Date(n * msPerDay);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};

export const isDay = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  dayOfNumber(dayNumber(value)) === value;

/** Orders ISO days; `localeCompare` goes through ICU, on Hermes a hundred times slower. */
export const compareDays = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const weekday = (n: number) => new Date(n * msPerDay).getUTCDay();

export const weekStarts = ["monday", "sunday"] as const;
export type WeekStart = (typeof weekStarts)[number];

export const weekStartOf = (n: number, start: WeekStart) =>
  n - ((weekday(n) - (start === "sunday" ? 0 : 1) + 7) % 7);

export const isoWeek = (n: number) => {
  const thursday = n - ((weekday(n) + 6) % 7) + 3;
  const year = new Date(thursday * msPerDay).getUTCFullYear();
  return { year, week: 1 + Math.floor((thursday - dayNumber(`${year}-01-01`)) / 7) };
};

export const formatClock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};

export const parseDuration = (input: string) => {
  const value = input.trim();
  if (!value) return null;
  if (value.includes(":")) {
    const [a = 0, b = 0, c] = value.split(":").map((x) => Number.parseInt(x, 10) || 0);
    const seconds = c === undefined ? a * 60 + b : a * 3600 + b * 60 + c;
    return seconds > 0 ? seconds : null;
  }
  const minutes = Number(value.replace(",", "."));
  return Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60) : null;
};
