import { isDraft, type Draft } from "@trainio/core/draft";
import { Storage } from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";
import { actionFailed } from "./errlog.ts";

const key = "trainio.draft";
const read = (): Draft | null => {
  try {
    const parsed: unknown = JSON.parse(Storage.getItemSync(key) ?? "null");
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

let draft = read();
const listeners = new Set<() => void>();

/** The running workout, kept on the device so it survives a restart. */
export const workoutDraft = {
  get: () => draft,
  set: (next: Draft | null) => {
    draft = next;
    try {
      if (next) Storage.setItemSync(key, JSON.stringify(next));
      else Storage.removeItemSync(key);
    } catch (error) {
      actionFailed(error);
    }
    for (const listener of listeners) listener();
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

export const useDraft = () => useSyncExternalStore(workoutDraft.subscribe, workoutDraft.get);

/** A clock that ticks every `ms` while something shows it. */
function ticker(ms: number) {
  const ticks = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | null = null;
  let now = Date.now();
  return {
    get: () => now,
    subscribe: (listener: () => void) => {
      ticks.add(listener);
      now = Date.now();
      timer ??= setInterval(() => {
        now = Date.now();
        for (const tick of ticks) tick();
      }, ms);
      return () => {
        ticks.delete(listener);
        if (!ticks.size && timer) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
  };
}
const seconds = ticker(1000);
const minutes = ticker(60_000);
/** The time of a running workout, each second. */
export const useNow = () => useSyncExternalStore(seconds.subscribe, seconds.get);
/** The time for dates, each minute. */
export const useMinute = () => useSyncExternalStore(minutes.subscribe, minutes.get);
