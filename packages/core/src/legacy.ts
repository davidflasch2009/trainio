import { collections, keyOf, type Fields } from "./docs.ts";
import { seedExercises } from "./exercises.ts";
import { isObject, type Json } from "./json.ts";

export const legacyKey = "gymlog.v1";

const stampOf = (fields: Fields, fallback: number) => {
  const stamp = fields.updatedAt ?? fields.createdAt;
  return typeof stamp === "number" && Number.isSafeInteger(stamp) && stamp > 0 ? stamp : fallback;
};

export function fromLegacy(raw: string | null, now: number) {
  let parsed: Json = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    return [];
  }
  const colls = isObject(parsed) ? parsed.colls : undefined;
  if (colls === undefined || !isObject(colls)) return [];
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
