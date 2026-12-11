import type { Fields } from "@trainio/core/docs";
import { seedDocs } from "@trainio/core/legacy";
import { modelOf } from "@trainio/core/model";
import { createStore } from "@trainio/core/store";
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
