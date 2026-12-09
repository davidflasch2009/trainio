import type { Fields } from "@trainio/core/docs";
import { fromLegacy, legacyKey, seedDocs } from "@trainio/core/legacy";
import { createStore } from "@trainio/core/store";

const db = new Promise<IDBDatabase>((resolve, reject) => {
  const open = indexedDB.open("trainio", 1);
  open.addEventListener("upgradeneeded", () =>
    open.result.createObjectStore("docs", { keyPath: "id" }),
  );
  open.addEventListener("success", () => resolve(open.result));
  open.addEventListener("error", () => reject(open.error));
});

const request = async <R>(
  mode: IDBTransactionMode,
  run: (docs: IDBObjectStore) => IDBRequest<R>,
) => {
  const docs = (await db).transaction("docs", mode).objectStore("docs");
  return new Promise<R>((resolve, reject) => {
    const req = run(docs);
    req.addEventListener("success", () => resolve(req.result));
    req.addEventListener("error", () => reject(req.error));
  });
};

export const store = createStore<Fields>({
  load: () => request<unknown[]>("readonly", (docs) => docs.getAll()),
  save: async (doc) => void (await request("readwrite", (docs) => docs.put(doc))),
  clear: async () => await request("readwrite", (docs) => docs.clear()),
});

void store.ready.then(async () => {
  if (store.all().length) return;
  const now = Date.now();
  let legacy: string | null = null;
  try {
    legacy = localStorage.getItem(legacyKey);
  } catch {}
  const taken = fromLegacy(legacy, now);
  const hasExercises = taken.some((doc) => doc.id.startsWith("exercises/"));
  await store.merge([...taken, ...(hasExercises ? [] : seedDocs(now))]);
});
