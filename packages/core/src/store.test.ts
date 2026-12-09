import { expect, test } from "vite-plus/test";
import { createStore, type Adapter, type Stored } from "./store.ts";

const memory = (initial: Stored<string>[] = []) => {
  const saved = new Map(initial.map((doc) => [doc.id, doc]));
  let release!: () => void;
  const loaded = new Promise<void>((resolve) => (release = resolve));
  const adapter: Adapter<string> = {
    load: () => loaded.then(() => [...saved.values()]),
    save: async (doc) => void saved.set(doc.id, doc),
    clear: async () => saved.clear(),
  };
  return { adapter, saved, release };
};

test("put shows and persists a doc, remove hides it but keeps a tombstone", async () => {
  const { adapter, saved, release } = memory();
  let clock = 1;
  const store = createStore(adapter, () => clock++);
  release();
  await store.ready;

  await store.put("water", "a");
  expect(store.docs()).toEqual([{ id: "a", updatedAt: 1, data: "water" }]);

  await store.remove(store.docs()[0]!);
  expect(store.docs()).toEqual([]);
  expect(saved.get("a")).toEqual({ id: "a", updatedAt: 2, deleted: true });
});

test("loading drops invalid docs and the content of old tombstones", async () => {
  const saved = new Map<string, unknown>();
  const store = createStore<string>({
    load: async () => [
      { id: "a", updatedAt: 1, deleted: true, data: "secret" },
      { id: "b", updatedAt: 1.5, data: "bad" },
    ],
    save: async (doc) => void saved.set(doc.id, doc),
    clear: async () => {},
  });
  await store.ready;
  expect(store.all()).toEqual([{ id: "a", updatedAt: 1, deleted: true }]);
  expect(saved.get("a")).toEqual({ id: "a", updatedAt: 1, deleted: true });
});

test("an edit wins over a doc stamped in the future", async () => {
  const { adapter, release } = memory();
  const store = createStore(adapter, () => 10);
  release();
  await store.ready;
  await store.merge([{ id: "a", updatedAt: 9_000, data: "future", seq: 1 }]);
  await store.put("now", "a");
  expect(store.docs()).toEqual([{ id: "a", updatedAt: 9_001, data: "now" }]);
});

test("a write made before loading finishes wins over the older stored doc", async () => {
  const { adapter, release } = memory([{ id: "a", updatedAt: 1, data: "old" }]);
  const store = createStore(adapter, () => 5);
  await store.put("new", "a");
  release();
  await store.ready;
  expect(store.docs().map((doc) => doc.data)).toEqual(["new"]);
});

test("subscribers hear every change until they unsubscribe", async () => {
  const { adapter, release } = memory();
  const store = createStore(adapter);
  release();
  await store.ready;
  let calls = 0;
  const unsubscribe = store.subscribe(() => calls++);
  await store.put("x");
  unsubscribe();
  await store.put("y");
  expect(calls).toBe(1);
});

test("local writes stay pending until merged back with a server seq", async () => {
  const { adapter, saved, release } = memory();
  let clock = 1;
  const store = createStore(adapter, () => clock++);
  release();
  await store.ready;

  await store.put("water", "a");
  expect(store.pending()).toEqual([{ id: "a", updatedAt: 1, data: "water" }]);
  expect(store.cursor()).toBe(0);

  await store.merge([
    { id: "a", updatedAt: 1, data: "water", seq: 7 },
    { id: "b", updatedAt: 9, data: "remote", seq: 8 },
  ]);
  expect(store.pending()).toEqual([]);
  expect(store.cursor()).toBe(8);
  expect(saved.get("b")?.seq).toBe(8);

  await store.remove(store.docs()[0]!);
  expect(store.pending()).toEqual([{ id: "a", updatedAt: 2, deleted: true }]);
});

test("merge keeps a newer local doc and does not save the older one", async () => {
  const { adapter, saved, release } = memory([{ id: "a", updatedAt: 5, data: "local" }]);
  const store = createStore(adapter);
  release();
  await store.ready;
  await store.merge([{ id: "a", updatedAt: 4, data: "remote", seq: 1 }]);
  expect(store.docs().map((doc) => doc.data)).toEqual(["local"]);
  expect(saved.get("a")?.data).toBe("local");
  expect(store.pending()).toHaveLength(1);
});
