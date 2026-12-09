import { isObject, type Json } from "./json.ts";
import type { Fields } from "./docs.ts";

const timeKeys = new Set([
  "createdAt",
  "updatedAt",
  "startedAt",
  "endedAt",
  "lastRecalc",
  "importedAt",
  "undoneAt",
]);

// Firestore rejects arrays inside arrays, so legacy/ stores an inner array as { _arr: [...] }.
const box = (value: Json): unknown =>
  Array.isArray(value)
    ? value.map((item) => (Array.isArray(item) ? { _arr: box(item) } : box(item)))
    : isObject(value)
      ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, box(v)]))
      : value;

export const toFirestore = (fields: Fields, timestamp: (ms: number) => unknown) =>
  Object.fromEntries(
    Object.entries(fields)
      .filter(([key]) => key !== "id")
      .map(([key, value]) => [
        key,
        timeKeys.has(key) && typeof value === "number" ? timestamp(value) : box(value),
      ]),
  );

const unbox = (value: unknown, millisOf: (value: unknown) => number | null): Json => {
  const ms = millisOf(value);
  if (ms !== null) return ms;
  if (Array.isArray(value)) return value.map((item) => unbox(item, millisOf));
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    const [only] = entries;
    if (entries.length === 1 && only?.[0] === "_arr" && Array.isArray(only[1]))
      return unbox(only[1], millisOf);
    return Object.fromEntries(entries.map(([k, v]) => [k, unbox(v, millisOf)]));
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return typeof value === "string" || typeof value === "boolean" ? value : null;
};

export const fromFirestore = (raw: object, millisOf: (value: unknown) => number | null): Fields =>
  Object.fromEntries(
    Object.entries(raw)
      .filter(([key, value]) => key !== "id" && value !== undefined)
      .map(([key, value]) => [key, unbox(value, millisOf)]),
  );
