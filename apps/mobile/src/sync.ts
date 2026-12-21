import { app } from "@trainio/core/app";
import { createSync } from "@trainio/core/sync-engine";
import { firestoreRemote } from "@trainio/firebase/remote";
import { FirebaseError, initializeApp } from "firebase/app";
import {
  getReactNativePersistence,
  GithubAuthProvider,
  GoogleAuthProvider,
  initializeAuth,
  linkWithCredential,
  onAuthStateChanged,
  signInWithCredential,
  signOut as fbSignOut,
  unlink as fbUnlink,
  type User,
} from "firebase/auth";
import { initializeFirestore } from "firebase/firestore";
import { AsyncStorage } from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";
import { Alert, AppState } from "react-native";
import { workoutDraft } from "./draft.ts";
import { t } from "./i18n.ts";
import { refreshRecords, store, syncState } from "./store.ts";

const firebase = initializeApp(app.firebase);
/** The sign-in stays on the device. */
const auth = initializeAuth(firebase, { persistence: getReactNativePersistence(AsyncStorage) });
/** The store keeps what waits to go out, so Firestore can cache in memory only. */
const db = initializeFirestore(firebase, {});

export const providers = ["google", "github"] as const;
export type ProviderKey = (typeof providers)[number];
export const providerLabels: Record<ProviderKey, string> = { google: "Google", github: "GitHub" };
const providerIds: Record<ProviderKey, string> = { google: "google.com", github: "github.com" };
const credentialOf = (key: ProviderKey, token: string) =>
  key === "google" ? GoogleAuthProvider.credential(token) : GithubAuthProvider.credential(token);

export type Account = { uid: string; name: string; email: string; providers: ProviderKey[] };
type Shown = { user: Account | null; pending: number };
let shown: Shown = { user: null, pending: 0 };
const listeners = new Set<() => void>();
const publish = (patch: Partial<Shown>) => {
  shown = Object.assign({}, shown, patch);
  for (const listener of listeners) listener();
};
const account = {
  get: () => shown,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
/** The signed-in account and how many changes are on their way. */
export const useAccount = () => useSyncExternalStore(account.subscribe, account.get);

const accountOf = (u: User): Account => ({
  uid: u.uid,
  name: u.displayName ?? "",
  email: u.email ?? u.providerData.find((p) => p.email)?.email ?? "",
  providers: providers.filter((k) => u.providerData.some((p) => p.providerId === providerIds[k])),
});
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const codeOf = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && typeof e.code === "string" ? e.code : "";

let lastError = 0;
function syncError(e: unknown) {
  if (Date.now() - lastError < 4000) return;
  lastError = Date.now();
  Alert.alert(
    t("sync.error", {
      message: codeOf(e) === "permission-denied" ? t("sync.denied") : messageOf(e),
    }),
  );
}

const engine = createSync({
  store,
  state: syncState,
  remote: firestoreRemote(db),
  hooks: {
    error: syncError,
    unreachable: (e) => {
      if (codeOf(e) === "permission-denied") syncError(e);
    },
    uploadFailed: () => Alert.alert(t("sync.uploadFailed")),
    askMerge: () =>
      new Promise<boolean>((resolve) => {
        const count = store.docs().filter((d) => d.id.startsWith("workouts/")).length;
        Alert.alert(
          t("sync.mergeTitle"),
          t("sync.mergeText", { count }),
          [
            { text: t("sync.mergeDrop"), style: "destructive", onPress: () => resolve(false) },
            { text: t("sync.mergeOk"), onPress: () => resolve(true) },
          ],
          { cancelable: false },
        );
      }),
    pending: (count) => publish({ pending: count }),
    merged: () => void refreshRecords(),
  },
});

const authMessage = (e: unknown) =>
  t("auth.error", {
    message: codeOf(e) === "auth/network-request-failed" ? t("auth.network") : messageOf(e),
  });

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

/** A sign-in whose email already has an account: linked once the user signs in the way they did before. */
let pendingLink: { key: ProviderKey; token: string; email: string } | null = null;

/** Signs in with the token Google or GitHub returned to the app. */
export async function signIn(key: ProviderKey, token: string) {
  try {
    await signInWithCredential(auth, credentialOf(key, token));
  } catch (e) {
    if (codeOf(e) !== "auth/account-exists-with-different-credential") {
      Alert.alert(authMessage(e));
      return;
    }
    const given = e instanceof FirebaseError ? e.customData?.email : undefined;
    const email = typeof given === "string" ? given : "";
    pendingLink = { key, token, email };
    Alert.alert(
      t("auth.existsTitle"),
      t("auth.existsText", { email: email || t("auth.thisEmail"), label: providerLabels[key] }),
    );
  }
}

/** Adds a sign-in method to the signed-in account, so it leads to the same data. */
export async function link(key: ProviderKey, token: string) {
  const current = auth.currentUser;
  if (!current) return;
  const label = providerLabels[key];
  try {
    const r = await linkWithCredential(current, credentialOf(key, token));
    publish({ user: accountOf(r.user) });
    Alert.alert(t("auth.linked", { label }));
  } catch (e) {
    Alert.alert(linkMessage(e, label));
  }
}

const norm = (s: string) => s.trim().toLowerCase();

async function linkPending(u: User) {
  const p = pendingLink;
  pendingLink = null;
  if (!p) return;
  if (p.email && u.email && norm(p.email) !== norm(u.email)) {
    const label = providerLabels[p.key];
    Alert.alert(t("auth.linkOther", { email: u.email, label, other: p.email }));
    return;
  }
  await link(p.key, p.token);
}

export function unlink(key: ProviderKey) {
  const current = auth.currentUser;
  if (!current) return;
  if (current.providerData.length < 2) {
    Alert.alert(t("auth.onlyProvider"));
    return;
  }
  const label = providerLabels[key];
  Alert.alert(t("auth.unlinkTitle", { label }), t("auth.unlinkText", { label }), [
    { text: t("dialog.cancel"), style: "cancel" },
    {
      text: t("auth.unlinkOk"),
      style: "destructive",
      onPress: () => {
        fbUnlink(current, providerIds[key])
          .then((u) => {
            publish({ user: accountOf(u) });
            Alert.alert(t("auth.unlinked", { label }));
          })
          .catch((e: unknown) => Alert.alert(authMessage(e)));
      },
    },
  ]);
}

export function signOut() {
  if (workoutDraft.get()) {
    Alert.alert(t("auth.finishFirst"));
    return;
  }
  Alert.alert(t("auth.signOutTitle"), t("auth.signOutText"), [
    { text: t("dialog.cancel"), style: "cancel" },
    {
      text: t("auth.signOutOk"),
      style: "destructive",
      onPress: () => {
        fbSignOut(auth).catch((e: unknown) => Alert.alert(authMessage(e)));
      },
    },
  ]);
}

/** Starts sign-in and sync; the device's data is loaded by now. */
export function startSync() {
  onAuthStateChanged(auth, (u) => {
    if (u) {
      publish({ user: accountOf(u) });
      void linkPending(u);
      engine.attach(u.uid).catch(syncError);
    } else {
      const had = shown.user !== null || syncState.get().owner !== "local";
      publish({ user: null });
      if (had) void engine.detach();
    }
  });
  // Back in the app: a first sync that failed offline runs again.
  AppState.addEventListener("change", (s) => {
    if (s === "active") void engine.retry();
  });
}
