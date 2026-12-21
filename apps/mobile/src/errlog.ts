import { app } from "@trainio/core/app";
import { appendError, errorEntry, type ErrorEntry } from "@trainio/core/errors";
import { modelOf } from "@trainio/core/model";
import { Storage } from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";
import { Dimensions, Platform } from "react-native";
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
  if (next.length) Storage.setItemSync(key, JSON.stringify(next));
  else Storage.removeItemSync(key);
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useErrors = () => useSyncExternalStore(subscribe, () => entries);
export const clearErrors = () => write([]);

const previous = ErrorUtils.getGlobalHandler();
ErrorUtils.setGlobalHandler((error, fatal) => {
  write(appendError(entries, errorEntry(error, t("err.where.error"), app.version, "", Date.now())));
  previous(error, fatal);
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
