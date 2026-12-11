import { app } from "@trainio/core/app";
import { createSync } from "@trainio/core/sync-engine";
import { firestoreRemote } from "@trainio/firebase/remote";
import { initializeApp } from "firebase/app";
import {
  getReactNativePersistence,
  GoogleAuthProvider,
  initializeAuth,
  onAuthStateChanged,
  signInWithCredential,
  signOut as fbSignOut,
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

export type Account = { uid: string; name: string; email: string };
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
  email: u.email ?? "",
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

/** Signs in with the ID token Google returned to the app. */
export async function signInWithGoogle(idToken: string) {
  try {
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  } catch (e) {
    Alert.alert(t("auth.error", { message: messageOf(e) }));
  }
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
        fbSignOut(auth).catch((e: unknown) =>
          Alert.alert(t("auth.error", { message: messageOf(e) })),
        );
      },
    },
  ]);
}

/** Starts sign-in and sync; the device's data is loaded by now. */
export function startSync() {
  onAuthStateChanged(auth, (u) => {
    if (u) {
      publish({ user: accountOf(u) });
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
