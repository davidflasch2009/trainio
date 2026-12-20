import { entriesOf, splitKey, type Collection, type Fields } from "./docs.ts";
import { isObject, type Json } from "./json.ts";
import { settingDefaults } from "./settings.ts";
import type { Doc, Stored } from "./store.ts";

/** Whose data the device holds: `local` (a guest) or a Firebase uid; whether that account's first
 *  sync is done; whether a guest's data still waits to be merged into it. */
export type SyncState = { owner: string; cloudInit: boolean; mergePending: boolean };
export const guestState: SyncState = { owner: "local", cloudInit: false, mergePending: false };

export const syncStateOf = (raw: unknown): SyncState => {
  if (typeof raw !== "object" || raw === null) return guestState;
  const o: Record<string, unknown> = { ...raw };
  return typeof o.owner === "string" && o.owner
    ? { owner: o.owner, cloudInit: o.cloudInit === true, mergePending: o.mergePending === true }
    : guestState;
};

/** The state legacy left in its cache, and the docs it had still to send. */
export function legacySync(raw: string | null) {
  let parsed: Json = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    return { state: guestState, queued: new Set<string>() };
  }
  const queue = isObject(parsed) && Array.isArray(parsed.queue) ? parsed.queue : [];
  return {
    state: syncStateOf(parsed),
    queued: new Set(
      queue.flatMap((q) =>
        isObject(q) && typeof q.c === "string" && typeof q.id === "string"
          ? [`${q.c}/${q.id}`]
          : [],
      ),
    ),
  };
}

/** Signing in as `uid`: another account's cache is wiped; a guest's data may be merged. */
export const attachPlan = (state: SyncState, uid: string) => {
  const foreign = state.owner !== "local" && state.owner !== uid;
  return {
    wipe: foreign,
    guest: state.owner === "local" || (state.owner === uid && state.mergePending),
    cloudInit: foreign || state.owner === "local" ? false : state.cloudInit,
  };
};

/** Whether a guest recorded anything worth asking about before it is dropped. */
export const hasUserData = (docs: readonly Doc<Fields>[]) =>
  (["workouts", "progress", "plans", "templates", "heart"] as const).some(
    (c) => entriesOf(docs, c).length > 0,
  ) || entriesOf(docs, "exercises").some((e) => e.fields.isCustom === true);

/** What a guest's merge into an existing account uploads: what they recorded, not the seeds. */
export const guestUploads = (docs: readonly Doc<Fields>[]) =>
  docs
    .filter((d) => {
      const key = splitKey(d.id);
      if (!key) return false;
      if (key.collection === "exercises") return d.data.isCustom === true;
      return (
        ["workouts", "progress", "photos", "imports", "heart", "plans", "templates"] as Collection[]
      ).includes(key.collection);
    })
    .map((d) => d.id);

/** Settings that belong to the account and leave the device on sign-out. */
export const personalSettings = [
  "displayName",
  "sex",
  "birthYear",
  "hrMax",
  "heartPlan",
  "hiit",
  "bwGoal",
  "bwRate",
  "goals",
  "phases",
  "weeklyGoal",
  "activePlanId",
  "homeLiftEx",
] as const;

export const withoutPersonal = (settings: Fields): Fields =>
  Object.fromEntries(
    Object.entries(settings).flatMap(([k, v]) => {
      if (!personalSettings.some((p) => p === k)) return [[k, v]];
      const fallback = settingDefaults[k];
      return fallback === undefined ? [] : [[k, fallback]];
    }),
  );

const same = (a: Json | undefined, b: Json | undefined): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a === undefined || b === undefined || !isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => same(a[k], b[k]));
};

/** A doc from a snapshot, as the store keeps it; null when nothing changes. The newer `updatedAt`
 *  wins: an older doc from the account leaves a local change waiting to go out, and sends a synced
 *  one out again. A doc without a time (a delete, or one legacy wrote) always wins over a synced
 *  doc and never over a waiting one. `fields` null means the account no longer has it. */
export function incoming(
  existing: Stored<Fields> | undefined,
  key: string,
  fields: Fields | null,
): Stored<Fields> | null {
  const at =
    typeof fields?.updatedAt === "number" && Number.isSafeInteger(fields.updatedAt)
      ? fields.updatedAt
      : null;
  const newer = at !== null && existing !== undefined && at > existing.updatedAt;
  if (existing && existing.seq === undefined && !(fields && newer)) return null;
  if (
    fields
      ? existing && !existing.deleted && same(existing.data, fields)
      : !existing || existing.deleted
  )
    return null;
  if (fields && existing && !existing.deleted && at !== null && at < existing.updatedAt)
    return { id: key, updatedAt: existing.updatedAt, data: existing.data };
  const updatedAt = Math.max(existing?.updatedAt ?? 0, at ?? 0);
  return fields
    ? { id: key, updatedAt, seq: 1, data: fields }
    : { id: key, updatedAt, seq: 1, deleted: true };
}

/** Firestore batches: at most 450 writes and about 3 MB each, as legacy cuts them. */
export function batches<T extends { size: number }>(ops: readonly T[]) {
  const out: T[][] = [];
  let cur: T[] = [];
  let size = 0;
  for (const op of ops) {
    if (cur.length && (cur.length >= 450 || size + op.size > 3_000_000)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(op);
    size += op.size;
  }
  if (cur.length) out.push(cur);
  return out;
}
