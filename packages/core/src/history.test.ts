import { expect, test } from "vite-plus/test";
import { historyPage } from "./history.ts";

test("history pages go back month by month, empty months included", () => {
  const rows = [{ date: "2026-12-03" }, { date: "2026-10-20" }, { date: "2026-10-02" }];
  const today = new Date(2026, 11, 9);
  expect(historyPage(rows, 1, today)).toEqual({
    groups: [{ month: "2026-12", items: [rows[0]] }],
    previous: "2026-11",
  });
  const all = historyPage(rows, 5, today);
  expect(all.groups.map((g) => [g.month, g.items.length])).toEqual([
    ["2026-12", 1],
    ["2026-11", 0],
    ["2026-10", 2],
  ]);
  expect(all.previous).toBeNull();
  expect(historyPage([], 1, today)).toEqual({
    groups: [{ month: "2026-12", items: [] }],
    previous: null,
  });
});
