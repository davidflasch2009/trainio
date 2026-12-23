import type { SyncState } from "@trainio/core/sync";
import { useSyncExternalStore } from "react";
import { device } from "./device.ts";
import { syncState } from "./store.ts";

export type ProviderKey = "google" | "github";
/** The phone app signs in with GitHub only once that has been tried with a real account (#249). */
export const providers: readonly ProviderKey[] = device ? ["google"] : ["google", "github"];
export const providerLabels: Record<ProviderKey, string> = { google: "Google", github: "GitHub" };

export type Account = {
  uid: string;
  name: string;
  email: string;
  photo: string;
  providers: ProviderKey[];
};
/** What the account card shows: who is signed in and how far the sync is. */
export type Shown = { user: Account | null; ready: boolean; pending: number; online: boolean };
let shown: Shown = { user: null, ready: false, pending: 0, online: navigator.onLine };
const listeners = new Set<() => void>();
export const account = {
  get: () => shown,
  set: (next: Shown) => {
    shown = next;
    for (const listener of listeners) listener();
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

export type SyncStatus = "local" | "synced" | "pending" | "offline";
export const statusOf = (s: Shown, state: SyncState): SyncStatus =>
  !s.user
    ? state.owner === "local"
      ? "local"
      : "offline"
    : !s.online
      ? "offline"
      : s.pending
        ? "pending"
        : "synced";

/** The Firebase SDK loads after the first paint; actions wait for it. */
export const sync = () => import("./sync.ts");

/** The account and the sync status, for the views that show them. */
export const useAccount = () => {
  const now = useSyncExternalStore(account.subscribe, account.get);
  const state = useSyncExternalStore(syncState.subscribe, syncState.get);
  return { user: now.user, status: statusOf(now, state) };
};
