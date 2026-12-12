import { keyOf, type Collection, type Fields } from "@trainio/core/docs";
import { seedDocs } from "@trainio/core/legacy";
import { modelOf, settingsKey } from "@trainio/core/model";
import { recomputeRecords } from "@trainio/core/records";
import { createStore } from "@trainio/core/store";
import { guestState, syncStateOf, type SyncState } from "@trainio/core/sync";
import { Storage } from "expo-sqlite/kv-store";
import { openDatabaseSync } from "expo-sqlite";
import { useSyncExternalStore } from "react";

const db = openDatabaseSync("trainio.db");
db.execSync("CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY NOT NULL, doc TEXT NOT NULL)");

/** Every doc on the device, one SQLite row each. */
export const store = createStore<Fields>({
  load: async () => {
    const rows = await db.getAllAsync<{ doc: string }>("SELECT doc FROM docs");
    return rows.map((r): unknown => JSON.parse(r.doc));
  },
  save: async (doc) => {
    await db.runAsync(
      "INSERT OR REPLACE INTO docs (id, doc) VALUES (?, ?)",
      doc.id,
      JSON.stringify(doc),
    );
  },
  clear: async () => {
    await db.runAsync("DELETE FROM docs");
  },
});

/** The first start begins with the exercise library. */
export const ready = store.ready.then(async () => {
  if (!store.all().length) await store.merge(seedDocs(Date.now()));
});

export const useModel = () => modelOf(useSyncExternalStore(store.subscribe, store.docs));

/** A doc's stored fields, to copy or change some of them. */
export const rawDoc = (collection: Collection, id: string) =>
  store.docs().find((doc) => doc.id === keyOf(collection, id))?.data;

/** A change to the settings, merged into the settings doc the web app shares. */
export const saveSettings = (patch: Fields) =>
  store.put(
    Object.assign({}, store.docs().find((doc) => doc.id === settingsKey)?.data, patch),
    settingsKey,
  );

/** Records follow the workouts that are there now, e.g. after merged workouts came in. */
export async function refreshRecords() {
  const model = modelOf(store.docs());
  const { puts, removes } = recomputeRecords(
    model.index,
    model.records.keys(),
    (id) => model.exerciseById.get(id)?.name ?? "",
    Date.now(),
  );
  await Promise.all([
    ...puts.map((r) => store.put(r.fields, keyOf("prs", r.id))),
    ...removes.map((id) => store.remove({ id: keyOf("prs", id) })),
  ]);
  return puts.length;
}

/** Writes puts and removes, then lets the records follow; resolves with the records written. */
export async function applyChanges(
  puts: readonly { key: string; fields: Fields }[],
  removes: readonly string[],
) {
  await Promise.all([
    ...removes.map((id) => store.remove({ id })),
    ...puts.map((p) => store.put(p.fields, p.key)),
  ]);
  return refreshRecords();
}

const syncKey = "trainio.sync";
let sync: SyncState = (() => {
  try {
    return syncStateOf(JSON.parse(Storage.getItemSync(syncKey) ?? "null"));
  } catch {
    return guestState;
  }
})();
const syncListeners = new Set<() => void>();
/** Whose data this device holds (see `@trainio/core/sync`). */
export const syncState = {
  get: () => sync,
  set: (next: SyncState) => {
    sync = next;
    Storage.setItemSync(syncKey, JSON.stringify(next));
    for (const listener of syncListeners) listener();
  },
  subscribe: (listener: () => void) => {
    syncListeners.add(listener);
    return () => void syncListeners.delete(listener);
  },
};
