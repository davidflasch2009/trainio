import { app } from "@trainio/core/app";
import { appendError, errorEntry, quietError, type ErrorEntry } from "@trainio/core/errors";
import { modelOf } from "@trainio/core/model";
import { Storage } from "expo-sqlite/kv-store";
import { router } from "expo-router";
import { useSyncExternalStore } from "react";
import { Alert, Dimensions, Platform } from "react-native";
import { language, t } from "./i18n.ts";
import { store } from "./store.ts";

const key = "gymlog.errors";
const listeners = new Set<() => void>();
const read = (): ErrorEntry[] => {
  try {
    const list: unknown = JSON.parse(Storage.getItemSync(key) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
let entries = read();
const write = (next: ErrorEntry[]) => {
  entries = next;
  try {
    if (next.length) Storage.setItemSync(key, JSON.stringify(next));
    else Storage.removeItemSync(key);
  } catch {}
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useErrors = () => useSyncExternalStore(subscribe, () => entries);
export const clearErrors = () => write([]);

const log = (error: unknown, where: string) => {
  const entry = errorEntry(error, where, app.version, "", Date.now());
  write(appendError(entries, entry));
  return entry;
};

const previous = ErrorUtils.getGlobalHandler();
ErrorUtils.setGlobalHandler((error, fatal) => {
  log(error, t("err.where.error"));
  previous(error, fatal);
});

let lastAlert = 0;
/** Logs an action that failed and says so, at most every 4 s. */
export function actionFailed(error: unknown) {
  console.error("[Trainio]", error);
  const { msg } = log(error, t("err.where.action"));
  if (quietError(msg) || Date.now() - lastAlert < 4000) return;
  lastAlert = Date.now();
  Alert.alert(t("err.toast", { msg: msg.slice(0, 90) }), undefined, [
    { text: t("err.details"), onPress: () => router.push("/errlog") },
    { text: t("dialog.ok") },
  ]);
}

declare const HermesInternal: {
  enablePromiseRejectionTracker: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, reason: unknown) => void;
  }) => void;
};
// React Native watches for unhandled rejections in development only.
HermesInternal.enablePromiseRejectionTracker({
  allRejections: true,
  onUnhandled: (_, reason) => actionFailed(reason),
});

export const when = (ms: number) => new Date(ms).toLocaleString(language);

/** The log as text to paste into a bug report, newest first. */
export function report() {
  const { width, height } = Dimensions.get("screen");
  return [
    `${app.name} v${app.version} · ${when(Date.now())}`,
    `${Platform.OS} ${Platform.Version}`,
    t("err.env", {
      w: Math.round(width),
      h: Math.round(height),
      mode: t("err.asApp"),
      design: modelOf(store.docs()).settings.design,
    }),
    "",
    ...entries
      .toReversed()
      .map(
        (e) =>
          `[${when(e.t)}] v${e.v} · ${e.where || "–"}\n${e.msg}${e.stack ? `\n${e.stack}` : ""}`,
      ),
  ].join("\n");
}
