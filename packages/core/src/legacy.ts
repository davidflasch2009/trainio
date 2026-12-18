import { collections, keyOf, type Fields } from "./docs.ts";
import { newSet, type Draft } from "./draft.ts";
import { seedExercises } from "./exercises.ts";
import { efforts } from "./heart.ts";
import { isObject, text, type Json } from "./json.ts";

export const legacyKey = "gymlog.v1";
/** Where `legacy/` keeps the running workout. */
export const legacyActiveKey = "gymlog.activeWorkout";

const stampOf = (fields: Fields, fallback: number) => {
  const stamp = fields.updatedAt ?? fields.createdAt;
  return typeof stamp === "number" && Number.isSafeInteger(stamp) && stamp > 0 ? stamp : fallback;
};

/** The docs `legacy/` left on this device. Its photos are not in `raw` but in IndexedDB, by id. */
export function fromLegacy(raw: string | null, now: number, photos: Json = null) {
  let parsed: Json = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    return [];
  }
  const mirrored = isObject(parsed) ? parsed.colls : undefined;
  if (mirrored === undefined || !isObject(mirrored)) return [];
  const colls = isObject(photos) ? { ...mirrored, photos } : mirrored;
  const saved = isObject(parsed) && typeof parsed.savedAt === "number" ? parsed.savedAt : now;
  return collections.flatMap((collection) => {
    const docs = colls[collection];
    if (docs === undefined || !isObject(docs)) return [];
    return Object.entries(docs).flatMap(([id, doc]) => {
      if (!isObject(doc) || !id) return [];
      const { id: _id, ...fields } = doc;
      return [{ id: keyOf(collection, id), updatedAt: stampOf(fields, saved), data: fields }];
    });
  });
}

export const seedDocs = (now: number) =>
  seedExercises().map(({ id, ...exercise }) => ({
    id: keyOf("exercises", id),
    updatedAt: now,
    data: { ...exercise, createdAt: now },
  }));

const num = (value: Json | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const obj = (value: Json | undefined) => (value !== undefined && isObject(value) ? value : null);

/** The workout `legacy/` was running, as a draft that goes on where it stopped. */
export function draftFromLegacy(raw: string | null, newId: () => string): Draft | null {
  let w: Json = null;
  try {
    w = raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
  const startedAt = isObject(w) ? num(w.startedAt) : null;
  if (!isObject(w) || startedAt === null || !Array.isArray(w.entries)) return null;
  const entries = w.entries.filter(isObject).map((en) => {
    const target = obj(en.target) ?? {};
    const fix = obj(en.formFix);
    const suggested = obj(en.suggestion);
    const up = suggested?.type === "up" ? suggested : null;
    return {
      uid: text(en.uid) || newId(),
      exerciseId: text(en.exerciseId),
      exerciseName: text(en.exerciseName),
      uni: en.uni === true,
      target: {
        sets: num(target.sets) ?? 0,
        reps: text(target.reps),
        restSec: num(target.restSec) ?? 0,
        notes: text(target.notes),
      },
      note: text(en.note),
      formFix: fix ? { note: text(fix.note), at: num(fix.at) ?? 0 } : null,
      effort: efforts.find((e) => e === en.effort) ?? null,
      hr: num(en.hr),
      suggestion: up
        ? { type: "up" as const, weightKg: num(up.weightKg) ?? 0, reps: num(up.reps) ?? 0 }
        : null,
      extra: {},
      sets: (Array.isArray(en.sets) ? en.sets.filter(isObject) : []).map((s) =>
        Object.assign(
          newSet({
            reps: num(s.reps),
            repsR: num(s.repsR),
            weightKg: num(s.weightKg),
            durationSec: num(s.durationSec),
            durationSecR: num(s.durationSecR),
            distKm: num(s.distKm),
            level: num(s.level),
            rpe: num(s.rpe),
            warmup: s.warmup === true,
            kind: s.kind === "drop" || s.kind === "fail" ? s.kind : null,
          }),
          { done: s.done === true, doneAt: num(s.doneAt), fix: s.fix === true },
        ),
      ),
    };
  });
  const sel = obj(w.sel);
  const rest = obj(w.rest);
  const hiit = obj(w.hiit);
  const cfg = obj(hiit?.cfg);
  const endsAt = rest && num(rest.endsAt);
  const { id: _id, editingId, rest: _rest, sel: _sel, hiit: _hiit, ...fields } = w;
  return {
    id: text(editingId) || text(w.id) || newId(),
    editing: text(editingId) ? fields : null,
    name: text(w.name),
    planId: text(w.planId) || null,
    templateId: text(w.templateId) || null,
    planDayName: text(w.planDayName) || null,
    date: text(w.date),
    startedAt,
    bodyWeightKg: num(w.bodyWeightKg),
    notes: text(w.notes),
    entries,
    selected: sel && num(sel.e) !== null ? { entry: num(sel.e) ?? 0, set: num(sel.s) ?? 0 } : null,
    open: null,
    focus: null,
    rest: rest && endsAt ? { endsAt, total: num(rest.total) ?? 0, next: null } : null,
    hiit:
      hiit && cfg && text(hiit.uid)
        ? {
            uid: text(hiit.uid),
            cfg: {
              warm: num(cfg.warm) ?? 0,
              work: num(cfg.work) ?? 0,
              rest: num(cfg.rest) ?? 0,
              rounds: num(cfg.rounds) ?? 0,
              cool: num(cfg.cool) ?? 0,
            },
            startedAt: num(hiit.startedAt) ?? startedAt,
            pausedMs: num(hiit.pausedMs) ?? 0,
            pausedAt: num(hiit.pausedAt),
          }
        : null,
  };
}
