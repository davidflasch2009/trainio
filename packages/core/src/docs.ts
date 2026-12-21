import type { JsonObject } from "./json.ts";
import type { Doc, Store } from "./store.ts";

export const collections = [
  "exercises",
  "templates",
  "plans",
  "workouts",
  "progress",
  "prs",
  "meta",
  "imports",
  "photos",
  "heart",
] as const;
export type Collection = (typeof collections)[number];

export type Fields = JsonObject;
export type TrainioStore = Store<Fields>;
export type Entry = { id: string; fields: Fields };
export type Put = { key: string; fields: Fields };
/** Docs to put and keys to remove, written together. */
export type Writes = { puts: readonly Put[]; removes: readonly string[] };

export const write = (store: TrainioStore, { puts, removes }: Writes) =>
  Promise.all([
    ...removes.map((id) => store.remove({ id })),
    ...puts.map((p) => store.put(p.fields, p.key)),
  ]);

export const keyOf = (collection: Collection, id: string) => `${collection}/${id}`;

export const splitKey = (key: string) => {
  const slash = key.indexOf("/");
  const collection = collections.find((c) => c === key.slice(0, slash));
  const id = key.slice(slash + 1);
  return collection && id ? { collection, id } : null;
};

const grouped = new WeakMap<readonly Doc<Fields>[], Map<Collection, Entry[]>>();

export const entriesOf = (docs: readonly Doc<Fields>[], collection: Collection) => {
  let groups = grouped.get(docs);
  if (!groups) {
    groups = new Map(collections.map((c) => [c, []]));
    for (const doc of docs) {
      const key = splitKey(doc.id);
      if (key) groups.get(key.collection)?.push({ id: key.id, fields: doc.data });
    }
    grouped.set(docs, groups);
  }
  return groups.get(collection) ?? [];
};
