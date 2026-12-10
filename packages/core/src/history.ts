/** Month key "YYYY-MM" of a day "YYYY-MM-DD". */
const monthOf = (date: string) => date.slice(0, 7);

const monthKey = (year: number, month: number) => {
  const d = new Date(year, month, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/**
 * History from this month back, `visible` months at a time; empty months between workouts show too.
 * `rows` are newest first; `previous` is the next older month to open, if any.
 */
export function historyPage<T extends { date: string }>(
  rows: readonly T[],
  visible: number,
  today: Date,
) {
  const year = today.getFullYear();
  const month = today.getMonth();
  const oldest = rows.at(-1)?.date;
  const [oy = year, om = month + 1] = oldest ? oldest.split("-").map(Number) : [];
  const count = Math.max(1, (year - oy) * 12 + month - (om - 1) + 1);
  const shown = Math.min(visible, count);
  const groups = Array.from({ length: shown }, (_, i) => {
    const key = monthKey(year, month - i);
    return { month: key, items: rows.filter((r) => monthOf(r.date) === key) };
  });
  return { groups, previous: shown < count ? monthKey(year, month - shown) : null };
}
