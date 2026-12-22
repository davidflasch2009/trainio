import { compareDays, isDay } from "./dates.ts";
import { entriesOf, keyOf, type Fields, type Put } from "./docs.ts";
import { isObject, strings, type Json } from "./json.ts";
import type { Doc } from "./store.ts";
import { kgPerLb } from "./units.ts";

type Docs = readonly Doc<Fields>[];

const number = (v: string | undefined) => {
  const s = (v ?? "").trim().replace(",", ".");
  const n = s === "" ? Number.NaN : Number(s);
  return Number.isFinite(n) ? n : null;
};
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

/** One CSV line split at `sep`, quotes honoured and `""` read as a quote. */
export function csvSplit(line: string, sep: string) {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const pad = (s: string) => s.padStart(2, "0");
/** A CSV date as ISO: 2026-10-15, 2026/10/15, 15.10.2026, 15.10.26, 15/10/2026, with `monthFirst`
 *  10/15/2026; a time after it is ignored. */
export function csvDate(value: string | undefined, monthFirst = false) {
  const t = (value ?? "").trim();
  const ymd = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/.exec(t);
  const iso = ymd
    ? `${ymd[1]}-${pad(ymd[2] ?? "")}-${pad(ymd[3] ?? "")}`
    : dmy
      ? `${dmy[3]?.length === 2 ? `20${dmy[3]}` : dmy[3]}-${pad(dmy[monthFirst ? 1 : 2] ?? "")}-${pad(dmy[monthFirst ? 2 : 1] ?? "")}`
      : "";
  return isDay(iso) ? iso : null;
}

/** Whether a file's slash dates are US ones: some only make sense month first, none day first. */
const monthFirstIn = (text: string) => {
  const dates = [...text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/\d{2,4}\b/gu)];
  return dates.some((d) => Number(d[2]) > 12) && !dates.some((d) => Number(d[1]) > 12);
};

export type WeightCsv =
  | { error: "empty" | "columns" | "values"; skipped: number }
  | { error: null; rows: { date: string; kg: number }[]; skipped: number; lb: boolean };

/** A scale or weight app's CSV export: the date and weight columns found by their head or their
 *  values, the weights of one day averaged, implausible rows and future days skipped. */
export function parseWeightCsv(text: string, today: string): WeightCsv {
  const lines = text
    .replace(/^﻿/u, "")
    .split(/\r?\n/u)
    .filter((l) => l.trim());
  const first = lines[0];
  if (first === undefined) return { error: "empty", skipped: 0 };
  const sep = first.includes("\t")
    ? "\t"
    : first.split(";").length >= first.split(",").length
      ? ";"
      : ",";
  const head = csvSplit(first, sep);
  const monthFirst = monthFirstIn(text);
  let dateCol = head.findIndex((h) => /datum|date|tag\b|day/iu.test(h));
  if (dateCol < 0) dateCol = head.findIndex((h) => /zeit|time/iu.test(h));
  let weightCol = head.findIndex(
    (h) =>
      /gewicht|weight|masse|mass|kg|lbs?\b/iu.test(h) &&
      !/bmi|fett|fat|muskel|muscle|wasser|water|bone|knochen|ziel|goal/iu.test(h),
  );
  let lb = weightCol >= 0 && /\blbs?\b|pound|pfund/iu.test(head[weightCol] ?? "");
  let start = 1;
  if (dateCol < 0 || weightCol < 0) {
    dateCol = head.findIndex((c) => csvDate(c, monthFirst));
    weightCol = head.findIndex((c, i) => {
      const n = number(c);
      return i !== dateCol && n !== null && n > 20 && n < 700;
    });
    lb = false;
    start = 0;
    if (dateCol < 0 || weightCol < 0) return { error: "columns", skipped: lines.length };
  }
  const byDate = new Map<string, number[]>();
  let skipped = 0;
  for (const line of lines.slice(start)) {
    const cells = csvSplit(line, sep);
    const date = csvDate(cells[dateCol], monthFirst);
    const read = number(cells[weightCol]);
    const kg = read !== null && lb ? read * kgPerLb : read;
    if (!date || kg === null || kg < 20 || kg > 400 || date > today) skipped++;
    else byDate.set(date, [...(byDate.get(date) ?? []), kg]);
  }
  const rows = [...byDate]
    .map(([date, kgs]) => ({ date, kg: round(kgs.reduce((a, b) => a + b, 0) / kgs.length, 2) }))
    .toSorted((a, b) => compareDays(a.date, b.date));
  return rows.length ? { error: null, rows, skipped, lb } : { error: "values", skipped };
}

const weighIns = (docs: Docs) =>
  new Map(
    entriesOf(docs, "progress").flatMap(({ id, fields }) =>
      typeof fields.date === "string" &&
      typeof fields.bodyWeightKg === "number" &&
      fields.bodyWeightKg > 0
        ? [[fields.date, { id, fields, kg: fields.bodyWeightKg }] as const]
        : [],
    ),
  );

/** The days of a weight CSV that already have a weight. */
export const weightDuplicates = (docs: Docs, rows: readonly { date: string }[]) => {
  const have = weighIns(docs);
  return rows.filter((r) => have.has(r.date)).length;
};

/** Writing a weight CSV: new days become body entries, days with a weight are skipped or, with
 *  `overwrite`, take the file's value; the import doc remembers both for undo. */
export function weightImportOf(
  docs: Docs,
  rows: readonly { date: string; kg: number }[],
  overwrite: boolean,
  now: number,
  newId: () => string,
) {
  const have = weighIns(docs);
  const importId = newId();
  const puts: Put[] = [];
  const created: string[] = [];
  const overwritten: { id: string; bodyWeightKg: number }[] = [];
  for (const r of rows) {
    const old = have.get(r.date);
    if (old) {
      if (overwrite && Math.abs(old.kg - r.kg) >= 1e-6) {
        overwritten.push({ id: old.id, bodyWeightKg: old.kg });
        puts.push({
          key: keyOf("progress", old.id),
          fields: Object.assign({}, old.fields, { bodyWeightKg: r.kg }),
        });
      }
    } else {
      const id = newId();
      created.push(id);
      puts.push({
        key: keyOf("progress", id),
        fields: {
          date: r.date,
          bodyWeightKg: r.kg,
          bodyFatPct: null,
          measurements: null,
          photoUrl: null,
          photoId: null,
          notes: "",
          importId,
          createdAt: now,
        },
      });
    }
  }
  if (puts.length)
    puts.push({
      key: keyOf("imports", importId),
      fields: {
        source: "weight-csv",
        importedAt: now,
        undoneAt: null,
        counts: { progress: created.length, overwritten: overwritten.length },
        docIds: { workouts: [], exercises: [], progress: created },
        overwritten,
      },
    });
  return { puts, created: created.length, overwritten: overwritten.length };
}

const ids = (fields: Fields, collection: "workouts" | "exercises" | "progress") => {
  const docIds = fields.docIds;
  return docIds !== undefined && isObject(docIds) ? strings(docIds[collection]) : [];
};
const objects = (v: Json | undefined) => (Array.isArray(v) ? v.filter(isObject) : []);

/** The newest import that was not undone, the one "Letzten Import rückgängig machen" takes back. */
export function lastImport(docs: Docs) {
  const last = entriesOf(docs, "imports")
    .filter(({ fields }) => !fields.undoneAt)
    .toSorted((a, b) => Number(b.fields.importedAt ?? 0) - Number(a.fields.importedAt ?? 0))[0];
  if (!last) return null;
  const { id, fields } = last;
  const live = (c: "workouts" | "exercises" | "progress") => {
    const have = new Set(entriesOf(docs, c).map((e) => e.id));
    return ids(fields, c).filter((x) => have.has(x));
  };
  const workouts = live("workouts");
  const own = new Set(workouts);
  const used = new Set([
    ...entriesOf(docs, "workouts")
      .filter((w) => !own.has(w.id))
      .flatMap((w) => objects(w.fields.entries).map((e) => e.exerciseId)),
    ...entriesOf(docs, "templates").flatMap((t) =>
      objects(t.fields.exercises).map((x) => x.exerciseId),
    ),
  ]);
  const progress = new Map(entriesOf(docs, "progress").map((e) => [e.id, e.fields]));
  return {
    id,
    weight: fields.source === "weight-csv",
    importedAt: Number(fields.importedAt ?? 0),
    workouts,
    exercises: live("exercises").filter((x) => !used.has(x)),
    progress: live("progress"),
    overwritten: objects(fields.overwritten).flatMap((o) => {
      const now = typeof o.id === "string" ? progress.get(o.id) : undefined;
      return now && typeof o.id === "string" && typeof o.bodyWeightKg === "number"
        ? [{ id: o.id, fields: now, bodyWeightKg: o.bodyWeightKg }]
        : [];
    }),
    fields,
  };
}

/** Undoing an import removes what it created, unless another workout or a plan uses an exercise,
 *  and gives overwritten weights their old value back. */
export function undoImportOf(last: NonNullable<ReturnType<typeof lastImport>>, now: number) {
  return {
    removes: [
      ...last.workouts.map((id) => keyOf("workouts", id)),
      ...last.progress.map((id) => keyOf("progress", id)),
      ...last.exercises.map((id) => keyOf("exercises", id)),
    ],
    puts: [
      ...last.overwritten.map((o) => ({
        key: keyOf("progress", o.id),
        fields: Object.assign({}, o.fields, { bodyWeightKg: o.bodyWeightKg }),
      })),
      { key: keyOf("imports", last.id), fields: Object.assign({}, last.fields, { undoneAt: now }) },
    ],
  };
}
