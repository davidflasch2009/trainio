import { expect, test } from "vite-plus/test";
import type { Fields } from "./docs.ts";
import { createStore, type Stored } from "./store.ts";
import { snapshot } from "./undo.ts";

test("a snapshot brings back changed, deleted and new docs as they were", async () => {
  const saved = new Map<string, Stored<Fields>>();
  let clock = 1;
  const store = createStore<Fields>(
    {
      load: async () => [],
      save: async (doc) => void saved.set(doc.id, doc),
      clear: async () => {},
    },
    () => clock++,
  );
  await store.ready;
  await store.put({ name: "A" }, "exercises/a");
  await store.put({ name: "B" }, "exercises/b");
  const restore = snapshot(store, ["exercises/a", "exercises/b", "exercises/c"]);
  await store.put({ name: "A2" }, "exercises/a");
  await store.remove({ id: "exercises/b" });
  await store.put({ name: "C" }, "exercises/c");
  await restore();
  expect(store.docs().map((d) => [d.id, d.data.name])).toEqual([
    ["exercises/a", "A"],
    ["exercises/b", "B"],
  ]);
  expect(saved.get("exercises/c")?.deleted).toBe(true);
});
