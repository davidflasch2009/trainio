import { expect, test } from "vite-plus/test";
import { keyOf, type Fields } from "./docs.ts";
import {
  csvDate,
  csvSplit,
  lastImport,
  parseWeightCsv,
  undoImportOf,
  weightDuplicates,
  weightImportOf,
} from "./imports.ts";

const doc = (key: string, data: Fields) => ({ id: key, updatedAt: 1, data });
const counter = () => {
  let n = 0;
  return () => `id${++n}`;
};

test("CSV cells keep quoted separators and doubled quotes", () => {
  expect(csvSplit('"a;b";"say ""hi"""; c ', ";")).toEqual(["a;b", 'say "hi"', "c"]);
});

test("CSV dates come as ISO, day first or year first, and only real days", () => {
  expect(csvDate("15.10.26 08:00")).toBe("2026-10-15");
  expect(csvDate("2026/1/5")).toBe("2026-01-05");
  expect(csvDate("31.02.2026")).toBeNull();
});

test("a weight CSV finds its columns by head, averages a day and skips the rest", () => {
  const csv =
    '﻿"Datum";"Körperfett";"Gewicht (kg)"\n15.10.2026;20;"75,8"\n15.10.2026;20;76,2\n16.10.2026;20;12\n2030-01-01;20;80';
  expect(parseWeightCsv(csv, "2026-12-01")).toEqual({
    error: null,
    rows: [{ date: "2026-10-15", kg: 76 }],
    skipped: 2,
    lb: false,
  });
  const pounds = parseWeightCsv("Date,Weight (lbs)\n2026-10-15,200", "2026-12-01");
  expect(pounds.error === null && pounds.rows[0]?.kg).toBe(90.72);
});

test("a weight CSV without a head takes the first date and the first plausible number", () => {
  const parsed = parseWeightCsv("2026-10-15;3;81,5\n2026-10-16;4;81", "2026-12-01");
  expect(parsed.error === null && parsed.rows.map((r) => r.kg)).toEqual([81.5, 81]);
  expect(parseWeightCsv("a;b\nc;d", "2026-12-01").error).toBe("columns");
  expect(parseWeightCsv(" \n", "2026-12-01").error).toBe("empty");
});

const read = (csv: string) => {
  const parsed = parseWeightCsv(csv, "2026-12-01");
  return parsed.error === null ? parsed.rows : parsed.error;
};

test("a weight CSV keeps a quoted first row, a date beside a time, and reads US dates", () => {
  expect(read('"2026-10-15";"81,5"\n"2026-10-16";"81"')).toEqual([
    { date: "2026-10-15", kg: 81.5 },
    { date: "2026-10-16", kg: 81 },
  ]);
  expect(read("Time,Date,Weight\n08:00,2026-10-15,81")).toEqual([{ date: "2026-10-15", kg: 81 }]);
  expect(read("Date,Weight\n10/05/2026,80\n10/15/2026,81")).toEqual([
    { date: "2026-10-05", kg: 80 },
    { date: "2026-10-15", kg: 81 },
  ]);
  expect(read("Date,Weight\n05/10/2026,80\n15/10/2026,81")).toEqual([
    { date: "2026-10-05", kg: 80 },
    { date: "2026-10-15", kg: 81 },
  ]);
});

const docs = [
  doc(keyOf("progress", "p1"), { date: "2026-10-15", bodyWeightKg: 80, notes: "x" }),
  doc(keyOf("exercises", "mine"), { name: "Mine" }),
];
const rows = [
  { date: "2026-10-15", kg: 76 },
  { date: "2026-10-16", kg: 77 },
];

test("a weight import skips known days or overwrites them, and undo takes it all back", () => {
  expect(weightDuplicates(docs, rows)).toBe(1);
  const skip = weightImportOf(docs, rows, false, 5, counter());
  expect([skip.created, skip.overwritten]).toEqual([1, 0]);
  const over = weightImportOf(docs, rows, true, 5, counter());
  expect([over.created, over.overwritten]).toEqual([1, 1]);
  expect(over.puts.find((p) => p.key === keyOf("progress", "p1"))?.fields).toMatchObject({
    bodyWeightKg: 76,
    notes: "x",
  });

  const after = [
    ...docs.filter((d) => !over.puts.some((p) => p.key === d.id)),
    ...over.puts.map((p) => doc(p.key, p.fields)),
  ];
  const last = lastImport(after);
  expect(last).toMatchObject({ weight: true, progress: ["id2"] });
  const undo = undoImportOf(last!, 9);
  expect(undo.removes).toEqual([keyOf("progress", "id2")]);
  expect(undo.puts.map((p) => [p.key, p.fields.bodyWeightKg ?? p.fields.undoneAt])).toEqual([
    [keyOf("progress", "p1"), 80],
    [keyOf("imports", "id1"), 9],
  ]);
  expect(weightImportOf(docs, [{ date: "2026-10-15", kg: 80 }], true, 5, counter()).puts).toEqual(
    [],
  );
});

test("undo keeps an imported exercise another workout or a plan uses", () => {
  const imp = doc(keyOf("imports", "i"), {
    source: "arrow",
    importedAt: 3,
    docIds: { workouts: ["w1", "gone"], exercises: ["e1", "e2", "e3"], progress: [] },
  });
  const last = lastImport([
    imp,
    doc(keyOf("imports", "old"), { importedAt: 9, undoneAt: 10 }),
    doc(keyOf("workouts", "w1"), { entries: [{ exerciseId: "e1" }] }),
    doc(keyOf("workouts", "w2"), { entries: [{ exerciseId: "e2" }] }),
    doc(keyOf("templates", "t"), { exercises: [{ exerciseId: "e3" }] }),
    doc(keyOf("exercises", "e1"), {}),
    doc(keyOf("exercises", "e2"), {}),
    doc(keyOf("exercises", "e3"), {}),
  ]);
  expect(last).toMatchObject({ id: "i", workouts: ["w1"], exercises: ["e1"] });
});
