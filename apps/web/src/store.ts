import { keyOf, type Collection, type Fields } from "@trainio/core/docs";
import { isDraft, type Draft } from "@trainio/core/draft";
import {
  draftFromLegacy,
  fromLegacy,
  legacyActiveKey,
  legacyKey,
  seedDocs,
} from "@trainio/core/legacy";
import type { JsonObject } from "@trainio/core/json";
import { modelOf, settingsKey } from "@trainio/core/model";
import { createStore, newId } from "@trainio/core/store";
import { guestState, legacySync, syncStateOf } from "@trainio/core/sync";
import { useSyncExternalStore } from "react";
import { device } from "./device.ts";

const openDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("trainio", 1);
    open.addEventListener("upgradeneeded", () =>
      open.result.createObjectStore("docs", { keyPath: "id" }),
    );
    open.addEventListener("success", () => resolve(open.result));
    open.addEventListener("error", () => reject(open.error));
  });
let db: ReturnType<typeof openDb> | null = null;

const request = async <R>(
  mode: IDBTransactionMode,
  run: (docs: IDBObjectStore) => IDBRequest<R>,
) => {
  const tx = (await (db ??= openDb())).transaction("docs", mode);
  return new Promise<R>((resolve, reject) => {
    const req = run(tx.objectStore("docs"));
    // A full disk fails the commit, after the request itself succeeded.
    tx.addEventListener("complete", () => resolve(req.result));
    tx.addEventListener("abort", () => reject(tx.error ?? req.error));
  });
};

export const store = createStore<Fields>(
  device
    ? { load: device.load, save: device.save, clear: device.clear }
    : {
        load: () => request<unknown[]>("readonly", (docs) => docs.getAll()),
        save: async (doc) => void (await request("readwrite", (docs) => docs.put(doc))),
        clear: async () => await request("readwrite", (docs) => docs.clear()),
      },
);

/** The stored fields of one document, as written (not normalised by the model). */
export const rawDoc = (collection: Collection, id: string) =>
  store.docs().find((doc) => doc.id === keyOf(collection, id))?.data;

export const saveSettings = (patch: Fields) =>
  store.put({ ...store.docs().find((doc) => doc.id === settingsKey)?.data, ...patch }, settingsKey);

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const external = <T>(key: string, parse: (raw: unknown) => T, fallback: T) => {
  let value = fallback;
  try {
    value = parse(JSON.parse(read(key) ?? "null"));
  } catch {}
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    set: (next: T) => {
      value = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      for (const listener of listeners) listener();
    },
  };
};

/** Whose data this device holds (see `@trainio/core/sync`). */
export const syncState = external("trainio.sync", syncStateOf, guestState);

/** The progress photos `legacy/` kept in IndexedDB, by id; empty where it kept none. */
const legacyPhotos = () =>
  new Promise<JsonObject>((resolve) => {
    const open = indexedDB.open("gymlog-photos", 1);
    open.addEventListener("upgradeneeded", () => open.result.createObjectStore("photos"));
    open.addEventListener("error", () => resolve({}));
    open.addEventListener("success", () => {
      const out: JsonObject = {};
      const tx = open.result.transaction("photos", "readonly");
      const cursor = tx.objectStore("photos").openCursor();
      cursor.addEventListener("success", () => {
        const at = cursor.result;
        if (!at) return;
        if (typeof at.key === "string") out[at.key] = at.value;
        at.continue();
      });
      tx.addEventListener("complete", () => resolve(out));
      tx.addEventListener("error", () => resolve({}));
    });
  });

/** The first start takes over what `legacy/` left on this device, its account's docs as synced,
 *  and goes on with the workout it was running. */
export const ready = store.ready.then(async () => {
  if (store.all().length) return;
  const now = Date.now();
  const raw = read(legacyKey);
  const taken = fromLegacy(raw, now, await legacyPhotos());
  const { state, queued } = legacySync(raw);
  const account = state.owner !== "local" && state.cloudInit;
  const hasExercises = taken.some((doc) => doc.id.startsWith("exercises/"));
  await store.merge([
    ...taken.map((doc) => (account && !queued.has(doc.id) ? { ...doc, seq: 1 } : doc)),
    ...(hasExercises ? [] : seedDocs(now)),
  ]);
  if (taken.length) syncState.set(state);
  const running = draftFromLegacy(read(legacyActiveKey), newId);
  if (running && !workoutDraft.get()) workoutDraft.set(running);
});

export const workoutDraft = external<Draft | null>(
  "trainio.draft",
  (raw) => (isDraft(raw) ? raw : null),
  null,
);

export const tabs = ["start", "training", "exercises", "progress", "more"] as const;
export type Tab = (typeof tabs)[number];
export const exerciseSorts = ["az", "recent", "freq", "strong"] as const;

const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T) =>
  list.find((x) => x === value) ?? fallback;

const uiOf = (raw: unknown) => {
  const o: Record<string, unknown> = typeof raw === "object" && raw !== null ? { ...raw } : {};
  return {
    tab: pick(tabs, o.tab, "start"),
    exRegion: typeof o.exRegion === "string" ? o.exRegion : "all",
    exEquipment: typeof o.exEquipment === "string" ? o.exEquipment : "all",
    exSort: pick(exerciseSorts, o.exSort, "az"),
    exChart: typeof o.exChart === "string" ? o.exChart : "e1rm",
    trainSub: o.trainSub === "history" ? ("history" as const) : ("plans" as const),
    /** The calendar's month as "year-month", month from 0; empty for the current one. */
    calMonth: typeof o.calMonth === "string" ? o.calMonth : "",
    progSub: typeof o.progSub === "string" ? o.progSub : "overview",
    /** A preset, "custom", or "ph:<phase id>"; empty for everything. */
    period: typeof o.period === "string" ? o.period : "",
    customFrom: typeof o.customFrom === "string" ? o.customFrom : "",
    customTo: typeof o.customTo === "string" ? o.customTo : "",
    kraftScope: pick(["total", "exercise", "muscle"] as const, o.kraftScope, "total"),
    kraftEx: typeof o.kraftEx === "string" ? o.kraftEx : "ex_bankdruecken",
    kraftMuscle: typeof o.kraftMuscle === "string" ? o.kraftMuscle : "Brust",
    volScope: pick(["total", "exercise", "muscle"] as const, o.volScope, "total"),
    volEx: typeof o.volEx === "string" ? o.volEx : "ex_bankdruecken",
    volMuscle: typeof o.volMuscle === "string" ? o.volMuscle : "Brust",
    muscleSel: typeof o.muscleSel === "string" ? o.muscleSel : "Brust",
    regOpen: o.regOpen === true,
    cardioEx: typeof o.cardioEx === "string" ? o.cardioEx : "",
  };
};
export type UiState = ReturnType<typeof uiOf>;

export const uiState = external("trainio.ui", uiOf, uiOf(null));

export const useModel = () => modelOf(useSyncExternalStore(store.subscribe, store.docs));
