import { compareDays } from "./dates.ts";
import { collections, entriesOf, keyOf, type Collection, type Fields } from "./docs.ts";
import { isObject, type Json } from "./json.ts";
import type { Doc } from "./store.ts";

/** Legacy's seed version: a wiped account starts with today's library, as legacy writes it. */
export const seedVersion = 8;

/** A backup file in legacy's format: every collection as a list of its documents, each with its id. */
export const backupOf = (docs: readonly Doc<Fields>[], now: number) =>
  JSON.stringify({
    app: "Trainio",
    version: 1,
    exportedAt: new Date(now).toISOString(),
    data: Object.fromEntries(
      collections.map((c) => [
        c,
        entriesOf(docs, c).map(({ id, fields }) => Object.assign({ id }, fields)),
      ]),
    ),
  });

export type Backup = { exportedAt: string | null; docs: { key: string; fields: Fields }[] };

/** Ids Firestore refuses; one such doc would keep its whole batch from syncing. */
const refusedId = /^$|\/|^\.\.?$|^__.*__$/u;

/** Reads a backup file; GymLog was the app's earlier name. One without any document is no backup:
 *  replacing with it would only delete. */
export function parseBackup(text: string): Backup | "json" | "foreign" {
  let json: Json;
  try {
    json = JSON.parse(text);
  } catch {
    return "json";
  }
  if (!isObject(json) || (json.app !== "Trainio" && json.app !== "GymLog")) return "foreign";
  const data = json.data;
  if (data === undefined || !isObject(data)) return "foreign";
  const docs = collections.flatMap((c) => {
    const list = data[c];
    return (Array.isArray(list) ? list : []).flatMap((doc) => {
      if (!isObject(doc)) return [];
      const { id, ...fields } = doc;
      return (typeof id === "string" || typeof id === "number") && !refusedId.test(String(id))
        ? [{ key: keyOf(c, String(id)), fields }]
        : [];
    });
  });
  if (!docs.length) return "foreign";
  return { exportedAt: typeof json.exportedAt === "string" ? json.exportedAt : null, docs };
}

/** How many documents of each collection a backup holds, those with none left out. */
export const backupCounts = (backup: Backup) =>
  collections.flatMap((c): [Collection, number][] => {
    const n = backup.docs.filter((d) => d.key.startsWith(`${c}/`)).length;
    return n ? [[c, n]] : [];
  });

/** Restoring writes every backed-up document as it was; replacing first removes everything else. */
export const restoreOf = (docs: readonly Doc<Fields>[], backup: Backup, replace: boolean) => {
  const kept = new Set(backup.docs.map((d) => d.key));
  return {
    puts: backup.docs,
    removes: replace ? docs.map((d) => d.id).filter((key) => !kept.has(key)) : [],
  };
};

/** Deleting all data removes every document and starts again with the seed library. */
export const wipeOf = (docs: readonly Doc<Fields>[]) => ({
  removes: docs.map((d) => d.id),
  settings: { activePlanId: "", seedVersion },
});

const csvField = (v: Json | undefined) => {
  const s = v === undefined || v === null || typeof v === "object" ? "" : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const decimal = (v: Json | undefined) =>
  v === undefined || v === null || v === "" || !Number.isFinite(Number(v))
    ? ""
    : String(Math.round(Number(v) * 1000) / 1000).replace(".", ",");
const csvHead = [
  "date",
  "workoutName",
  "exerciseName",
  "setNumber",
  "reps",
  "weightKg",
  "rpe",
  "done",
  "notes",
  "warmup",
  "durationSec",
  "repsRight",
  "durationSecRight",
  "distanceKm",
  "level",
];
const objects = (v: Json | undefined) => (Array.isArray(v) ? v.filter(isObject) : []);

const date = (f: Fields) => (typeof f.date === "string" ? f.date : "");

/** Every set of every workout as one row, as legacy's CSV export writes it (Excel: `;`, decimal comma). */
export function workoutsCsv(
  docs: readonly Doc<Fields>[],
  fallback: { workout: string; exercise: string },
) {
  const names = new Map(entriesOf(docs, "exercises").map((e) => [e.id, e.fields.name]));
  const workouts = entriesOf(docs, "workouts")
    .map((w) => w.fields)
    .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(date(f)))
    .toSorted(
      (a, b) =>
        compareDays(date(a), date(b)) || Number(a.startedAt ?? 0) - Number(b.startedAt ?? 0),
    );
  const rows = workouts.flatMap((w) =>
    objects(w.entries).flatMap((en) =>
      objects(en.sets).map((s, i) => [
        date(w),
        w.name || w.planDayName || fallback.workout,
        names.get(typeof en.exerciseId === "string" ? en.exerciseId : "") ||
          en.exerciseName ||
          fallback.exercise,
        i + 1,
        s.reps ?? "",
        decimal(s.weightKg),
        decimal(s.rpe),
        s.done === false ? "false" : "true",
        w.notes ?? "",
        s.warmup ? "true" : "false",
        s.durationSec ?? "",
        s.repsR ?? "",
        s.durationSecR ?? "",
        decimal(s.distKm),
        decimal(s.level),
      ]),
    ),
  );
  return {
    sets: rows.length,
    text: `﻿${[csvHead, ...rows].map((r) => r.map(csvField).join(";")).join("\r\n")}`,
  };
}
