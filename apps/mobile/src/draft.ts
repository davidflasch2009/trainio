import { isDraft, type Draft } from "@trainio/core/draft";
import { Storage } from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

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
    if (next) Storage.setItemSync(key, JSON.stringify(next));
    else Storage.removeItemSync(key);
    for (const listener of listeners) listener();
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

export const useDraft = () => useSyncExternalStore(workoutDraft.subscribe, workoutDraft.get);

/** The clock of a running workout: it ticks every second while something is shown. */
const ticks = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let now = Date.now();
export const clock = {
  get: () => now,
  subscribe: (listener: () => void) => {
    ticks.add(listener);
    timer ??= setInterval(() => {
      now = Date.now();
      for (const tick of ticks) tick();
    }, 1000);
    return () => {
      ticks.delete(listener);
      if (!ticks.size && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  },
};
export const useNow = () => useSyncExternalStore(clock.subscribe, clock.get);
