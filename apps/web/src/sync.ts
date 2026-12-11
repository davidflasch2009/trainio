import { app } from "@trainio/core/app";
import { collections, keyOf, splitKey, type Collection, type Fields } from "@trainio/core/docs";
import { fromFirestore, toFirestore } from "@trainio/core/firestore";
import { seedDocs } from "@trainio/core/legacy";
import { settingsKey } from "@trainio/core/model";
import type { Stored } from "@trainio/core/store";
import {
  attachPlan,
  batches,
  guestState,
  guestUploads,
  hasUserData,
  incoming,
  withoutPersonal,
} from "@trainio/core/sync";
import { FirebaseError, initializeApp } from "firebase/app";
import {
  getAuth,
  getRedirectResult,
  GithubAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  linkWithRedirect,
  OAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  unlink as fbUnlink,
  type AuthProvider,
  type OAuthCredential,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  getDocsFromServer,
  initializeFirestore,
  limit,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  Timestamp,
  writeBatch,
  type QuerySnapshot,
} from "firebase/firestore";
import { actionMenu, confirmDialog } from "./dialogs.tsx";
import { apply } from "./imports.tsx";
import { store, syncState, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { t } from "./ui.tsx";
import {
  account,
  providerLabels,
  providers,
  type Account,
  type ProviderKey,
  type Shown,
} from "./account.ts";

const providerIds: Record<ProviderKey, string> = { google: "google.com", github: "github.com" };
const keyOfProvider = (id: string | undefined) => providers.find((k) => providerIds[k] === id);

const makeProvider = (key: ProviderKey): AuthProvider => {
  if (key === "github") return new GithubAuthProvider().addScope("user:email");
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: "select_account" });
  return google;
};

const accountOf = (u: User): Account => ({
  uid: u.uid,
  name: u.displayName ?? "",
  email: u.email ?? u.providerData.find((p) => p.email)?.email ?? "",
  photo: u.photoURL ?? "",
  providers: u.providerData.flatMap((p) => {
    const k = keyOfProvider(p.providerId);
    return k ? [k] : [];
  }),
});

const publish = (patch: Partial<Shown>) => account.set(Object.assign({}, account.get(), patch));
const shownNow = () => account.get();

const firebase = initializeApp(app.firebase);
const auth = getAuth(firebase);
const db = initializeFirestore(firebase, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
const ref = (uid: string, c: Collection) => collection(db, "users", uid, c);
const millisOf = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);

const codeOf = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && typeof e.code === "string" ? e.code : "";
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

let lastError = 0;
function syncError(e: unknown) {
  console.error("[Firestore]", e);
  if (Date.now() - lastError < 4000) return;
  lastError = Date.now();
  toast(
    t("sync.error", {
      message: codeOf(e) === "permission-denied" ? t("sync.denied") : messageOf(e),
    }),
    "error",
  );
}

/* ---------- Firestore ---------- */

let uid: string | null = null;
let unsubs: (() => void)[] = [];
const serverSeen = new Set<Collection>();
const inFlight = new Set<string>();
let pendingInit = false;
let afterSync: (() => void) | null = null;

const stamp = (d: Stored<Fields>) => `${d.id}@${d.updatedAt}`;

/** Writes the given docs to the account; true when the server took all of them. */
async function upload(user: string, docs: readonly Stored<Fields>[]) {
  const ops = docs.flatMap((d) => {
    const key = splitKey(d.id);
    if (!key) return [];
    const payload = d.deleted ? null : toFirestore(d.data, (ms) => Timestamp.fromMillis(ms));
    return [{ d, key, payload, size: payload ? JSON.stringify(payload).length : 100 }];
  });
  const results = await Promise.all(
    batches(ops).map(async (chunk) => {
      const batch = writeBatch(db);
      for (const { key, payload } of chunk) {
        const target = doc(ref(user, key.collection), key.id);
        if (payload) batch.set(target, payload);
        else batch.delete(target);
      }
      for (const { d } of chunk) inFlight.add(stamp(d));
      publish({ pending: inFlight.size });
      try {
        await batch.commit();
        await store.merge(chunk.map(({ d }) => Object.assign({}, d, { seq: 1 })));
        return true;
      } catch (e) {
        syncError(e);
        return false;
      } finally {
        for (const { d } of chunk) inFlight.delete(stamp(d));
        publish({ pending: inFlight.size });
      }
    }),
  );
  return results.every(Boolean);
}

/** Local changes go out as soon as the account's first sync is done. */
function push() {
  const state = syncState.get();
  if (!uid || state.owner !== uid || !state.cloudInit) return;
  const waiting = store.pending().filter((d) => !inFlight.has(stamp(d)));
  if (waiting.length) void upload(uid, waiting);
}
store.subscribe(() => queueMicrotask(push));

/** Drops docs from this device only (tombstones the account never hears of); what it keeps counts
 *  as synced, so the account's version replaces it. */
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

function onSnap(user: string, c: Collection, snap: QuerySnapshot) {
  if (user !== uid) return;
  const all = new Map(store.all().map((d) => [d.id, d]));
  const changes: Stored<Fields>[] = [];
  const take = (key: string, fields: Fields | null) => {
    const next = incoming(all.get(key), key, fields);
    if (next) changes.push(next);
  };
  for (const change of snap.docChanges())
    take(
      keyOf(c, change.doc.id),
      change.type === "removed" ? null : fromFirestore(change.doc.data(), millisOf),
    );
  if (!snap.metadata.fromCache && !serverSeen.has(c)) {
    // The first word from the server holds the whole collection: what it lacks is gone.
    serverSeen.add(c);
    const present = new Set(snap.docs.map((d) => keyOf(c, d.id)));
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
    setTimeout(run, 300);
  }
}

function subscribeAll(user: string) {
  for (const u of unsubs) u();
  unsubs = collections.map((c) =>
    onSnapshot(
      ref(user, c),
      (snap) => onSnap(user, c, snap),
      (e) => syncError(e),
    ),
  );
}

const askMerge = () => {
  const count = store.docs().filter((d) => d.id.startsWith("workouts/")).length;
  return confirmDialog({
    title: t("sync.mergeTitle"),
    text: t("sync.mergeText", { count }),
    okLabel: t("sync.mergeOk"),
    cancelLabel: t("sync.mergeDrop"),
  });
};

const uploadFailed = () => {
  toast(t("sync.uploadFailed"), "error", { duration: 6000 });
  return false;
};

/** The first sync with an account; local data is only replaced once the upload is safe. */
async function initialSync(user: string, guest: boolean) {
  let empty: boolean;
  try {
    const snaps = await Promise.all(
      (["exercises", "plans", "workouts"] as const).map((c) =>
        getDocsFromServer(query(ref(user, c), limit(1))),
      ),
    );
    empty = snaps.every((s) => s.empty);
  } catch (e) {
    console.warn("Server not reachable – the first sync follows once online", e);
    if (codeOf(e) === "permission-denied") syncError(e);
    return false;
  }
  if (empty) {
    if (!store.docs().some((d) => d.id.startsWith("exercises/")))
      await store.merge(seedDocs(Date.now()));
    if (!(await upload(user, store.docs()))) return uploadFailed();
  } else if (guest) {
    if (hasUserData(store.docs()) && (await askMerge())) {
      const keys = new Set(guestUploads(store.docs()));
      if (
        !(await upload(
          user,
          store.docs().filter((d) => keys.has(d.id)),
        ))
      )
        return uploadFailed();
      afterSync = () => void apply([], []);
    }
    await forget((d) => d.id === settingsKey);
  }
  return true;
}

async function attach(user: string) {
  for (const u of unsubs) u();
  unsubs = [];
  serverSeen.clear();
  const state = syncState.get();
  const plan = attachPlan(state, user);
  if (plan.wipe) await forget((d) => d.id === settingsKey);
  uid = user;
  const done = plan.cloudInit || (await initialSync(user, plan.guest));
  pendingInit = !done;
  syncState.set({ owner: user, cloudInit: done, mergePending: done ? false : plan.guest });
  if (done) {
    subscribeAll(user);
    push();
  }
}

async function detach() {
  for (const u of unsubs) u();
  unsubs = [];
  uid = null;
  pendingInit = false;
  const settings = store.docs().find((d) => d.id === settingsKey)?.data;
  await forget(() => false);
  syncState.set(guestState);
  await store.merge(seedDocs(Date.now()));
  if (settings) await store.put(withoutPersonal(settings), settingsKey);
}

async function retryInit() {
  if (!uid || !pendingInit) return;
  const user = uid;
  const state = syncState.get();
  const done = await initialSync(user, state.mergePending);
  pendingInit = !done;
  syncState.set({ owner: user, cloudInit: done, mergePending: done ? false : state.mergePending });
  if (done) {
    subscribeAll(user);
    push();
  }
}

window.addEventListener("online", () => {
  publish({ online: true });
  void retryInit();
});
window.addEventListener("offline", () => publish({ online: false }));

/* ---------- Auth ---------- */

const cancelled = new Set([
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/user-cancelled",
]);
const redirectCodes = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
  "auth/web-storage-unsupported",
  "auth/internal-error",
]);
const handled = new Set([
  "auth/account-exists-with-different-credential",
  "auth/credential-already-in-use",
  "auth/email-already-in-use",
  "auth/provider-already-linked",
  "auth/operation-not-allowed",
  "auth/unauthorized-domain",
  "auth/network-request-failed",
]);
const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** A popup, or a redirect where popups fail (the installed iPhone app, a blocked popup). */
async function viaPopup(popup: () => Promise<unknown>, redirect: () => Promise<unknown>) {
  try {
    await popup();
    return true;
  } catch (e) {
    const code = codeOf(e);
    if (cancelled.has(code)) return false;
    if (redirectCodes.has(code) || (isIOS() && !handled.has(code))) {
      await redirect();
      return false;
    }
    throw e;
  }
}

const authMessages: Record<string, () => string> = {
  "auth/unauthorized-domain": () => t("auth.unauthorizedDomain"),
  "auth/network-request-failed": () => t("auth.network"),
  "auth/popup-blocked": () => t("auth.popupBlocked"),
  "auth/operation-not-allowed": () => t("auth.notAllowed"),
};
const authMessage = (e: unknown) =>
  t("auth.error", { message: authMessages[codeOf(e)]?.() ?? messageOf(e) });

const linkKey = "trainio.pendingLink";
const norm = (s: string) => s.trim().toLowerCase();
let pendingLink: { cred: OAuthCredential; email: string } | null = null;

function linkMessage(e: unknown, label: string) {
  const code = codeOf(e);
  if (
    code === "auth/credential-already-in-use" ||
    code === "auth/email-already-in-use" ||
    code === "auth/account-exists-with-different-credential"
  )
    return t("auth.linkTaken", { label });
  if (code === "auth/provider-already-linked") return t("auth.linkAlready", { label });
  return authMessage(e);
}

async function linked(u: User, key: ProviderKey | undefined) {
  try {
    await u.reload();
  } catch {}
  const current = auth.currentUser;
  if (current) publish({ user: accountOf(current) });
  toast(t("auth.linked", { label: key ? providerLabels[key] : t("auth.provider") }), "success");
}

/** The same email already has an account with another provider: sign in there, then link this one. */
async function offerLink(e: unknown) {
  const cred = e instanceof FirebaseError ? OAuthProvider.credentialFromError(e) : null;
  const given = e instanceof FirebaseError ? e.customData?.email : undefined;
  const email = typeof given === "string" ? given : "";
  const tried = keyOfProvider(cred?.providerId);
  const others = providers.filter((k) => k !== tried);
  if (!cred || !tried || !others.length) {
    toast(t("auth.existsPlain"), "warn", { duration: 6000 });
    return;
  }
  const [only] = others;
  const ok = await confirmDialog({
    title: t("auth.existsTitle"),
    text: t("auth.existsText", {
      email: email || t("auth.thisEmail"),
      label: providerLabels[tried],
    }),
    okLabel:
      others.length > 1 || !only
        ? t("auth.next")
        : t("auth.signInWith", { name: providerLabels[only] }),
  });
  if (!ok) return;
  const key =
    others.length > 1
      ? await actionMenu(
          t("auth.which"),
          others.map((k) => ({ key: k, label: providerLabels[k], icon: "user" as const })),
        )
      : only;
  const chosen = providers.find((k) => k === key);
  if (!chosen) return;
  pendingLink = { cred, email };
  try {
    sessionStorage.setItem(linkKey, JSON.stringify({ cred: cred.toJSON(), email, at: Date.now() }));
  } catch {}
  await signIn(chosen);
}

async function linkPending(u: User) {
  let p = pendingLink;
  pendingLink = null;
  try {
    const raw = sessionStorage.getItem(linkKey);
    sessionStorage.removeItem(linkKey);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (
      !p &&
      typeof saved === "object" &&
      saved !== null &&
      "cred" in saved &&
      "at" in saved &&
      typeof saved.at === "number" &&
      Date.now() - saved.at < 600_000 &&
      typeof saved.cred === "object" &&
      saved.cred !== null
    )
      p = {
        cred: OAuthProvider.credentialFromJSON(saved.cred),
        email: "email" in saved && typeof saved.email === "string" ? saved.email : "",
      };
  } catch {}
  if (!p) return;
  const key = keyOfProvider(p.cred.providerId);
  const label = key ? providerLabels[key] : t("auth.provider");
  if (p.email && u.email && norm(p.email) !== norm(u.email)) {
    toast(t("auth.linkOther", { email: u.email, label, other: p.email }), "warn", {
      duration: 7000,
    });
    return;
  }
  try {
    const r = await linkWithCredential(u, p.cred);
    await linked(r.user, key);
  } catch (e) {
    toast(linkMessage(e, label), "error", { duration: 7000 });
  }
}

function authError(e: unknown, quiet = false) {
  if (codeOf(e) === "auth/account-exists-with-different-credential") return void offerLink(e);
  if (quiet && cancelled.has(codeOf(e))) return undefined;
  toast(authMessage(e), "error");
  return undefined;
}

export async function signIn(key: ProviderKey) {
  if (!shownNow().ready) {
    toast(t("auth.loading"), "warn");
    return;
  }
  const provider = makeProvider(key);
  try {
    await viaPopup(
      () => signInWithPopup(auth, provider),
      () => signInWithRedirect(auth, provider),
    );
  } catch (e) {
    authError(e);
  }
}

export async function chooseSignIn() {
  const key = await actionMenu(
    t("auth.signInTitle"),
    providers.map((k) => ({
      key: k,
      label: t("auth.signInWith", { name: providerLabels[k] }),
      icon: "user" as const,
    })),
  );
  const chosen = providers.find((k) => k === key);
  if (chosen) await signIn(chosen);
}

export async function link(key: ProviderKey) {
  const current = auth.currentUser;
  if (!current) return;
  const provider = makeProvider(key);
  try {
    if (
      await viaPopup(
        () => linkWithPopup(current, provider),
        () => linkWithRedirect(current, provider),
      )
    )
      await linked(current, key);
  } catch (e) {
    toast(linkMessage(e, providerLabels[key]), "error", { duration: 7000 });
  }
}

export async function unlink(key: ProviderKey) {
  const current = auth.currentUser;
  if (!current) return;
  const label = providerLabels[key];
  if (current.providerData.length < 2) {
    toast(t("auth.onlyProvider"), "warn");
    return;
  }
  const ok = await confirmDialog({
    title: t("auth.unlinkTitle", { label }),
    text: t("auth.unlinkText", { label }),
    okLabel: t("auth.unlinkOk"),
    danger: true,
  });
  if (!ok) return;
  try {
    const u = await fbUnlink(current, providerIds[key]);
    publish({ user: accountOf(auth.currentUser ?? u) });
    toast(t("auth.unlinked", { label }), "success");
  } catch (e) {
    toast(authMessage(e), "error");
  }
}

export async function signOut() {
  const ok = await confirmDialog({
    title: t("auth.signOutTitle"),
    text: t("auth.signOutText"),
    okLabel: t("auth.signOutOk"),
    danger: true,
  });
  if (!ok) return;
  if (workoutDraft.get()) {
    toast(t("auth.finishFirst"), "warn");
    return;
  }
  try {
    await fbSignOut(auth);
    toast(t("auth.signedOut"), "success");
  } catch (e) {
    toast(authMessage(e), "error");
  }
}

/** Starts sign-in and sync; the device's data is loaded by now. */
export function startSync() {
  publish({ ready: true });
  getRedirectResult(auth)
    .then(async (r) => {
      if (r?.operationType === "link")
        await linked(r.user, keyOfProvider(OAuthProvider.credentialFromResult(r)?.providerId));
    })
    .catch((e: unknown) => authError(e, true));
  onAuthStateChanged(auth, (u) => {
    if (u) {
      publish({ user: accountOf(u) });
      void linkPending(u);
      attach(u.uid).catch(syncError);
    } else {
      const had = shownNow().user !== null || syncState.get().owner !== "local";
      publish({ user: null });
      if (had) void detach();
    }
  });
}
