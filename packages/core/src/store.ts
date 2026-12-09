export type Doc<T> = { id: string; updatedAt: number; seq?: number; deleted?: undefined; data: T };
export type Tombstone = {
  id: string;
  updatedAt: number;
  seq?: number;
  deleted: true;
  data?: undefined;
};
export type Stored<T> = Doc<T> | Tombstone;

export type Adapter<T> = {
  load: () => Promise<unknown[]>;
  save: (doc: Stored<T>) => Promise<void>;
  clear: () => Promise<void>;
};

export type Store<T> = ReturnType<typeof createStore<T>>;

export const maxDocLength = 1_000_000;

export const isStored = <T>(value: unknown): value is Stored<T> => {
  if (typeof value !== "object" || value === null) return false;
  const doc: Partial<Record<keyof Doc<unknown>, unknown>> = value;
  return (
    typeof doc.id === "string" &&
    doc.id.length > 0 &&
    doc.id.length <= 200 &&
    Number.isSafeInteger(doc.updatedAt) &&
    (doc.seq === undefined || Number.isSafeInteger(doc.seq)) &&
    (doc.deleted === true ||
      (doc.deleted === undefined &&
        doc.data !== undefined &&
        JSON.stringify(doc.data).length <= maxDocLength))
  );
};

const stripped = <T>(doc: Stored<T>): Stored<T> =>
  doc.deleted
    ? {
        id: doc.id,
        updatedAt: doc.updatedAt,
        deleted: true,
        ...(doc.seq !== undefined && { seq: doc.seq }),
      }
    : doc;

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export function createStore<T>(adapter: Adapter<T>, now = Date.now) {
  const docs = new Map<string, Stored<T>>();
  const listeners = new Set<() => void>();
  let live: Doc<T>[] = [];

  const apply = (incoming: unknown[], force = false) => {
    const won = incoming
      .filter(isStored<T>)
      .map(stripped)
      .filter((doc) => {
        const old = docs.get(doc.id);
        return force || !old || doc.updatedAt >= old.updatedAt;
      });
    for (const doc of won) docs.set(doc.id, doc);
    live = [...docs.values()].filter((doc) => !doc.deleted);
    for (const listener of listeners) listener();
    return won;
  };

  const merge = (incoming: Stored<T>[], force = false) =>
    Promise.all(apply(incoming, force).map(adapter.save));

  const stamp = (id: string) => Math.max(now(), (docs.get(id)?.updatedAt ?? 0) + 1);

  return {
    ready: adapter.load().then(async (loaded) => {
      apply(loaded);
      const stale = loaded.filter(isStored<T>).filter((doc) => doc.deleted && "data" in doc);
      await Promise.all(stale.map((doc) => adapter.save(stripped(docs.get(doc.id) ?? doc))));
    }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    docs: () => live,
    all: () => [...docs.values()],
    put: (data: T, id = newId()) => merge([{ id, updatedAt: stamp(id), data }]),
    remove: ({ id }: { id: string }) => merge([{ id, updatedAt: stamp(id), deleted: true }]),
    merge,
    clear: () => {
      docs.clear();
      apply([]);
      return adapter.clear();
    },
    pending: () => [...docs.values()].filter((doc) => doc.seq === undefined),
    cursor: () => Math.max(0, ...[...docs.values()].map((doc) => doc.seq ?? 0)),
  };
}
