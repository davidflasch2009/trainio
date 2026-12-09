import type { Fields, TrainioStore } from "./docs.ts";

export function snapshot(store: TrainioStore, keys: readonly string[]) {
  const saved = keys.map((key) => [key, store.docs().find((doc) => doc.id === key)?.data] as const);
  return () =>
    Promise.all(
      saved.map(([key, data]: readonly [string, Fields | undefined]) =>
        data ? store.put(data, key) : store.remove({ id: key }),
      ),
    );
}
