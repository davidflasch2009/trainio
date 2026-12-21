import { expect, test } from "vite-plus/test";
import { keyOf, splitKey, type Collection, type Fields } from "./docs.ts";
import { settingsKey } from "./model.ts";
import { createStore, type Doc } from "./store.ts";
import { createSync, type Remote, type RemoteSnapshot } from "./sync-engine.ts";
import { guestState, type SyncState } from "./sync.ts";

const path = (uid: string, c: string, id: string) => `${uid}/${c}/${id}`;
const settle = () => new Promise((r) => setTimeout(r, 0));

/** An account in memory: its docs per user and collection, and the listeners on them. */
function account() {
  const docs = new Map<string, Fields>();
  const listeners = new Map<string, (snap: RemoteSnapshot) => void>();
  const ids = (uid: string, c: string) =>
    [...docs.keys()].filter((k) => k.startsWith(`${uid}/${c}/`)).map((k) => k.split("/")[2] ?? "");
  const tell = (uid: string, c: string, changes: RemoteSnapshot["changes"]) =>
    listeners.get(`${uid}/${c}`)?.({ changes, ids: ids(uid, c), fromCache: false });
  let offline = false;
  const remote: Remote = {
    isEmpty: async (uid) => {
      if (offline) throw new Error("offline");
      return (["exercises", "plans", "workouts"] as const).every((c) => !ids(uid, c).length);
    },
    write: async (uid, batch) => {
      if (offline) throw new Error("offline");
      for (const w of batch) {
        if (w.fields) docs.set(path(uid, w.collection, w.id), w.fields);
        else docs.delete(path(uid, w.collection, w.id));
      }
      for (const w of batch) tell(uid, w.collection, [{ id: w.id, fields: w.fields }]);
    },
    listen: (uid, c, onSnapshot) => {
      listeners.set(`${uid}/${c}`, onSnapshot);
      onSnapshot({
        changes: ids(uid, c).map((id) => ({ id, fields: docs.get(path(uid, c, id)) ?? null })),
        ids: ids(uid, c),
        fromCache: false,
      });
      return () => listeners.delete(`${uid}/${c}`);
    },
  };
  return {
    remote,
    docs,
    setOffline: (v: boolean) => (offline = v),
    ids,
    /** A change made on another device. */
    change: (uid: string, c: Collection, id: string, fields: Fields | null) => {
      if (fields) docs.set(path(uid, c, id), fields);
      else docs.delete(path(uid, c, id));
      tell(uid, c, [{ id, fields }]);
    },
  };
}

async function device(remote: Remote, initial: Doc<Fields>[], answer = false, clock = Date.now) {
  const store = createStore<Fields>(
    {
      load: async () => initial,
      save: async () => {},
      clear: async () => {},
    },
    clock,
  );
  await store.ready;
  let current: SyncState = guestState;
  const asked: boolean[] = [];
  const sync = createSync({
    store,
    state: { get: () => current, set: (next) => (current = next) },
    remote,
    hooks: {
      error: () => {},
      unreachable: () => {},
      uploadFailed: () => {},
      askMerge: async () => {
        asked.push(true);
        return answer;
      },
      pending: () => {},
      merged: () => {},
    },
    now: () => 1000,
  });
  const live = (c: string) =>
    store
      .docs()
      .filter((d) => splitKey(d.id)?.collection === c)
      .map((d) => d.id)
      .sort();
  return { store, sync, live, asked, state: () => current, settle };
}

const guestDoc = (key: string, data: Fields) => ({ id: key, updatedAt: 5, data });
const workout = (id: string) =>
  guestDoc(keyOf("workouts", id), { date: "2026-11-02", entries: [] });

test("a guest signing in to an empty account uploads everything, seeds included", async () => {
  const acc = account();
  const a = await device(acc.remote, [workout("a1"), workout("a2")]);
  await a.sync.attach("u");
  expect(acc.ids("u", "workouts").sort()).toEqual(["a1", "a2"]);
  expect(acc.ids("u", "exercises").length).toBeGreaterThan(100);
  expect(a.state()).toEqual({ owner: "u", cloudInit: true, mergePending: false });
  expect(a.store.pending()).toEqual([]);
});

test("a guest with data dropping it ends with exactly the account's data, keeping its settings synced", async () => {
  const acc = account();
  acc.docs.set("u/workouts/w1", { date: "2026-10-01", entries: [] });
  acc.docs.set("u/meta/settings", { displayName: "Ann" });
  const b = await device(acc.remote, [workout("b1"), guestDoc(settingsKey, { displayName: "" })]);
  await b.sync.attach("u");
  await b.settle();
  expect(b.asked).toEqual([true]);
  expect(b.live("workouts")).toEqual([keyOf("workouts", "w1")]);
  expect(acc.ids("u", "workouts")).toEqual(["w1"]);
  expect(b.store.docs().find((d) => d.id === settingsKey)?.data).toEqual({ displayName: "Ann" });
});

test("a guest keeping its data merges what it recorded, not its seeds", async () => {
  const acc = account();
  acc.docs.set("u/workouts/w1", { date: "2026-10-01", entries: [] });
  const c = await device(
    acc.remote,
    [workout("c1"), guestDoc(keyOf("exercises", "ex_x"), { name: "X" })],
    true,
  );
  await c.sync.attach("u");
  await c.settle();
  expect(acc.ids("u", "workouts").sort()).toEqual(["c1", "w1"]);
  expect(acc.ids("u", "exercises")).toEqual([]);
  expect(c.live("workouts")).toEqual([keyOf("workouts", "c1"), keyOf("workouts", "w1")]);
});

test("local changes go out, changes from elsewhere come in, deletes both ways", async () => {
  const acc = account();
  const a = await device(acc.remote, []);
  await a.sync.attach("u");
  await a.store.put({ date: "2026-11-05", entries: [] }, keyOf("workouts", "n1"));
  await a.settle();
  await a.settle();
  expect(acc.ids("u", "workouts")).toEqual(["n1"]);
  acc.change("u", "workouts", "r1", { date: "2026-11-20", entries: [] });
  await a.settle();
  expect(a.live("workouts")).toEqual([keyOf("workouts", "n1"), keyOf("workouts", "r1")]);
  acc.change("u", "workouts", "r1", null);
  await a.settle();
  expect(a.live("workouts")).toEqual([keyOf("workouts", "n1")]);
  await a.store.remove({ id: keyOf("workouts", "n1") });
  await a.settle();
  await a.settle();
  expect(acc.ids("u", "workouts")).toEqual([]);
});

test("a snapshot never overwrites a change still waiting to go out", async () => {
  const acc = account();
  const a = await device(acc.remote, []);
  await a.sync.attach("u");
  acc.setOffline(true);
  await a.store.put({ displayName: "mine" }, settingsKey);
  acc.change("u", "meta", "settings", { displayName: "theirs" });
  await a.settle();
  expect(a.store.docs().find((d) => d.id === settingsKey)?.data).toEqual({ displayName: "mine" });
  acc.setOffline(false);
  await a.sync.push();
  expect(acc.docs.get("u/meta/settings")).toMatchObject({ displayName: "mine" });
});

test("a change waiting to go out yields to a newer one from another device", async () => {
  const acc = account();
  let time = 100;
  const a = await device(acc.remote, [], false, () => time);
  await a.sync.attach("u");
  await a.store.put({ note: "first" }, keyOf("workouts", "w"));
  await a.settle();
  acc.setOffline(true);
  time = 200;
  await a.store.put({ note: "older, from A" }, keyOf("workouts", "w"));
  await a.settle();
  acc.setOffline(false);
  acc.change("u", "workouts", "w", { note: "newer, from B", updatedAt: 300 });
  await a.sync.push();
  await a.settle();
  expect(a.store.docs().find((d) => d.id === "workouts/w")?.data.note).toBe("newer, from B");
  expect(acc.docs.get("u/workouts/w")?.note).toBe("newer, from B");
});

test("an older write from another device does not replace a newer doc", async () => {
  const acc = account();
  let time = 300;
  const b = await device(acc.remote, [], false, () => time);
  await b.sync.attach("u");
  await b.store.put({ note: "newer, from B" }, keyOf("workouts", "w"));
  await b.settle();
  acc.change("u", "workouts", "w", { note: "older, from A", updatedAt: 200 });
  await b.settle();
  await b.settle();
  expect(b.store.docs().find((d) => d.id === "workouts/w")?.data.note).toBe("newer, from B");
  expect(acc.docs.get("u/workouts/w")).toEqual({ note: "newer, from B", updatedAt: 300 });
});

test("an unreachable account leaves the guest's data and tries again later", async () => {
  const acc = account();
  acc.setOffline(true);
  const a = await device(acc.remote, [workout("a1")]);
  await a.sync.attach("u");
  expect(a.state()).toEqual({ owner: "u", cloudInit: false, mergePending: true });
  expect(a.live("workouts")).toEqual([keyOf("workouts", "a1")]);
  acc.setOffline(false);
  await a.sync.retry();
  expect(acc.ids("u", "workouts")).toEqual(["a1"]);
  expect(a.state().cloudInit).toBe(true);
});

test("signing out wipes the device copy and the personal settings, pushes nothing, and starts from the seeds", async () => {
  const acc = account();
  const a = await device(acc.remote, [
    workout("a1"),
    guestDoc(settingsKey, { displayName: "Ann", unit: "lb" }),
  ]);
  await a.sync.attach("u");
  await a.sync.detach();
  await a.settle();
  expect(a.live("workouts")).toEqual([]);
  expect(a.live("exercises").length).toBeGreaterThan(100);
  expect(a.store.docs().find((d) => d.id === settingsKey)?.data).toEqual({
    displayName: "",
    unit: "lb",
    updatedAt: 5,
  });
  expect(a.state()).toEqual(guestState);
  expect(acc.ids("u", "workouts")).toEqual(["a1"]);
  await a.sync.attach("u");
  await a.settle();
  expect(a.live("workouts")).toEqual([keyOf("workouts", "a1")]);
  expect(a.asked).toEqual([]);
});

test("another account's cache is wiped before signing in", async () => {
  const acc = account();
  acc.docs.set("bob/workouts/b1", { date: "2026-10-01", entries: [] });
  const a = await device(acc.remote, [workout("a1")]);
  await a.sync.attach("ann");
  await a.sync.attach("bob");
  await a.settle();
  expect(a.live("workouts")).toEqual([keyOf("workouts", "b1")]);
  expect(acc.ids("bob", "workouts")).toEqual(["b1"]);
});
