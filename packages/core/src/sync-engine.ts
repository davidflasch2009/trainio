import {
  collections,
  keyOf,
  splitKey,
  type Collection,
  type Fields,
  type TrainioStore,
} from "./docs.ts";
import { seedDocs } from "./legacy.ts";
import { settingsKey } from "./model.ts";
import type { Stored } from "./store.ts";
import {
  attachPlan,
  batches,
  guestState,
  guestUploads,
  hasUserData,
  incoming,
  withoutPersonal,
  type SyncState,
} from "./sync.ts";

/** One write to the account: a doc's fields, or null to delete it. */
export type RemoteWrite = { collection: Collection; id: string; fields: Fields | null };
/** What a collection's listener reports: the changed docs, and every id the collection holds. */
export type RemoteSnapshot = {
  changes: { id: string; fields: Fields | null }[];
  ids: readonly string[];
  fromCache: boolean;
};
/** The account as the engine sees it; the apps implement it over Firestore. */
export type Remote = {
  /** Whether the account holds no exercises, plans and workouts; rejects when the server is out of reach. */
  isEmpty: (uid: string) => Promise<boolean>;
  /** Writes one batch; resolves once the server took it. */
  write: (uid: string, batch: readonly RemoteWrite[]) => Promise<void>;
  /** Listens to a collection until the returned function is called. */
  listen: (
    uid: string,
    collection: Collection,
    onSnapshot: (snapshot: RemoteSnapshot) => void,
    onError: (error: unknown) => void,
  ) => () => void;
};
/** What the engine needs from the app around it. */
export type SyncHooks = {
  error: (error: unknown) => void;
  /** The account could not be reached for the first sync; it runs again on `retry`. */
  unreachable: (error: unknown) => void;
  /** The first sync could not upload; the device keeps its data and tries again later. */
  uploadFailed: () => void;
  /** A guest signs in to an account that has data: keep the guest's data (true) or drop it. */
  askMerge: () => Promise<boolean>;
  /** How many docs are on their way to the account. */
  pending: (count: number) => void;
  /** Merged guest workouts are in: the records follow all workouts. */
  merged: () => void;
};

const stamp = (d: Stored<Fields>) => `${d.id}@${d.updatedAt}`;
const writeOf = (d: Stored<Fields>): RemoteWrite[] => {
  const key = splitKey(d.id);
  return key
    ? [
        {
          collection: key.collection,
          id: key.id,
          fields: d.deleted ? null : Object.assign({}, d.data, { updatedAt: d.updatedAt }),
        },
      ]
    : [];
};

/** The sync of the device's store with one account: local writes go out, snapshots come in, and
 *  signing in and out decide what the device keeps. */
export function createSync({
  store,
  state,
  remote,
  hooks,
  now = Date.now,
}: {
  store: TrainioStore;
  state: { get: () => SyncState; set: (next: SyncState) => void };
  remote: Remote;
  hooks: SyncHooks;
  now?: () => number;
}) {
  let uid: string | null = null;
  let unsubs: (() => void)[] = [];
  let pendingInit = false;
  let afterSync: (() => void) | null = null;
  const serverSeen = new Set<Collection>();
  const inFlight = new Set<string>();
  /** Docs in flight that an older write from elsewhere overtook: they go out again. */
  const overtaken = new Set<string>();

  /** Writes the docs to the account; true when the server took all of them. */
  async function upload(user: string, docs: readonly Stored<Fields>[]) {
    const ops = docs.flatMap((d) =>
      writeOf(d).map((w) => ({ d, w, size: w.fields ? JSON.stringify(w.fields).length : 100 })),
    );
    const results = await Promise.all(
      batches(ops).map(async (chunk) => {
        for (const { d } of chunk) inFlight.add(stamp(d));
        hooks.pending(inFlight.size);
        try {
          await remote.write(
            user,
            chunk.map((o) => o.w),
          );
          await store.merge(
            chunk
              .filter(({ d }) => !overtaken.has(stamp(d)))
              .map(({ d }) => Object.assign({}, d, { seq: 1 })),
          );
          return true;
        } catch (error) {
          hooks.error(error);
          return false;
        } finally {
          for (const { d } of chunk) inFlight.delete(stamp(d));
          hooks.pending(inFlight.size);
          if (chunk.filter(({ d }) => overtaken.delete(stamp(d))).length) void push();
        }
      }),
    );
    return results.every(Boolean);
  }

  /** Local changes go out once the account's first sync is done. */
  function push() {
    const current = state.get();
    if (!uid || current.owner !== uid || !current.cloudInit) return Promise.resolve(true);
    const waiting = store.pending().filter((d) => !inFlight.has(stamp(d)));
    return waiting.length ? upload(uid, waiting) : Promise.resolve(true);
  }

  /** Drops docs from this device only (tombstones the account never hears of); what it keeps
   *  counts as synced, so the account's version replaces it. */
  const forget = (keep: (d: Stored<Fields>) => boolean) =>
    store.merge(
      store
        .all()
        .filter((d) => !d.deleted)
        .map((d) =>
          keep(d)
            ? Object.assign({}, d, { seq: 1 })
            : { id: d.id, updatedAt: d.updatedAt, seq: 1, deleted: true as const },
        ),
      true,
    );

  function onSnapshot(user: string, c: Collection, snap: RemoteSnapshot) {
    if (user !== uid) return;
    const all = new Map(store.all().map((d) => [d.id, d]));
    const changes: Stored<Fields>[] = [];
    const take = (key: string, fields: Fields | null) => {
      const existing = all.get(key);
      if (
        existing &&
        inFlight.has(stamp(existing)) &&
        typeof fields?.updatedAt === "number" &&
        fields.updatedAt < existing.updatedAt
      )
        overtaken.add(stamp(existing));
      const next = incoming(existing, key, fields);
      if (next) changes.push(next);
    };
    for (const change of snap.changes) take(keyOf(c, change.id), change.fields);
    if (!snap.fromCache && !serverSeen.has(c)) {
      // The first word from the server holds the whole collection: what it lacks is gone.
      serverSeen.add(c);
      const present = new Set(snap.ids.map((id) => keyOf(c, id)));
      for (const d of store.docs()) {
        if (!d.id.startsWith(`${c}/`) || present.has(d.id)) continue;
        if (d.id === settingsKey) void store.put(d.data, d.id);
        else take(d.id, null);
      }
    }
    if (changes.length) void store.merge(changes, true);
    if (afterSync && serverSeen.has("workouts") && serverSeen.has("exercises")) {
      const run = afterSync;
      afterSync = null;
      run();
    }
  }

  function listen(user: string) {
    for (const u of unsubs) u();
    unsubs = collections.map((c) =>
      remote.listen(
        user,
        c,
        (snap) => onSnapshot(user, c, snap),
        (error) => hooks.error(error),
      ),
    );
  }

  /** The first sync with an account; local data is only replaced once the upload is safe. */
  async function initialSync(user: string, guest: boolean) {
    let empty: boolean;
    try {
      empty = await remote.isEmpty(user);
    } catch (error) {
      hooks.unreachable(error);
      return false;
    }
    if (empty) {
      if (!store.docs().some((d) => d.id.startsWith("exercises/")))
        await store.merge(seedDocs(now()));
      if (!(await upload(user, store.docs()))) {
        hooks.uploadFailed();
        return false;
      }
    } else if (guest) {
      if (hasUserData(store.docs()) && (await hooks.askMerge())) {
        const keys = new Set(guestUploads(store.docs()));
        if (
          !(await upload(
            user,
            store.docs().filter((d) => keys.has(d.id)),
          ))
        ) {
          hooks.uploadFailed();
          return false;
        }
        afterSync = hooks.merged;
      }
      await forget((d) => d.id === settingsKey);
    }
    return true;
  }

  async function settle(user: string, guest: boolean) {
    const done = await initialSync(user, guest);
    pendingInit = !done;
    state.set({ owner: user, cloudInit: done, mergePending: done ? false : guest });
    if (!done) return;
    listen(user);
    await push();
  }

  store.subscribe(() => void Promise.resolve().then(() => push()));

  return {
    /** Signed in as `user`. */
    async attach(user: string) {
      for (const u of unsubs) u();
      unsubs = [];
      serverSeen.clear();
      const plan = attachPlan(state.get(), user);
      if (plan.wipe) await forget((d) => d.id === settingsKey);
      uid = user;
      if (plan.cloudInit) {
        state.set({ owner: user, cloudInit: true, mergePending: false });
        listen(user);
        await push();
      } else await settle(user, plan.guest);
    },
    /** Signed out: the device copy and the personal settings go, the seeds come back. */
    async detach() {
      for (const u of unsubs) u();
      unsubs = [];
      uid = null;
      pendingInit = false;
      const settings = store.docs().find((d) => d.id === settingsKey)?.data;
      await forget(() => false);
      state.set(guestState);
      await store.merge(seedDocs(now()));
      if (settings) await store.put(withoutPersonal(settings), settingsKey);
    },
    /** Back online: a first sync that failed runs again. */
    async retry() {
      if (!uid || !pendingInit) return;
      await settle(uid, state.get().mergePending);
    },
    push,
  };
}
export type Sync = ReturnType<typeof createSync>;
