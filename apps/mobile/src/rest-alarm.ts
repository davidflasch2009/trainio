import { exerciseName } from "@trainio/core/i18n";
import type { Draft } from "@trainio/core/draft";
import type { Model } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  deleteNotificationChannelAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { useEffect } from "react";
import { Platform } from "react-native";
import { vibrate } from "./haptics.ts";
import { t } from "./i18n.ts";
import { playSound } from "./sound.ts";

/** In the foreground the app rings itself; the notification is for when the app is away. */
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let granted: Promise<boolean> | null = null;
const channels = new Map<string, Promise<unknown>>();
/** Android fixes a channel's sound when it is made, so each rest sound has its own channel. */
const permitted = (channelId: string, file: string | null) => {
  granted ??= (async () => {
    if (Platform.OS === "android") await deleteNotificationChannelAsync("rest");
    return (await requestPermissionsAsync()).granted;
  })();
  if (Platform.OS === "android" && !channels.has(channelId))
    channels.set(
      channelId,
      setNotificationChannelAsync(channelId, {
        name: t("rest.label"),
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 100, 200],
        sound: file,
      }),
    );
  return Promise.all([granted, channels.get(channelId)]).then(([ok]) => ok);
};

/** The running rest outside the app: a notification at its end, a buzz at the warning and at
 * the end while the app is open, and the screen kept on during the workout. */
export function useRestAlarm(draft: Draft, model: Model) {
  const { settings } = model;
  const notifyRestDone = feature(model.settingsFields, "notifyRestDone");
  const rest = draft.rest;
  const endsAt = rest?.endsAt ?? 0;
  const nextName = rest?.next ? exerciseName(t, rest.next) : null;
  const nextSet = rest?.next?.set ?? 0;
  const { restWarnSec, wakeLock, restSound } = settings;
  const ring = settings.sound;
  useEffect(() => {
    if (!endsAt) return undefined;
    const left = endsAt - Date.now();
    if (left <= 0) return undefined;
    const timers = [
      setTimeout(() => {
        vibrate([0, 200, 100, 200]);
        if (ring) playSound(restSound);
      }, left),
    ];
    if (restWarnSec > 0 && left > restWarnSec * 1000)
      timers.push(
        setTimeout(
          () => {
            vibrate(80);
            if (ring) playSound("warn");
          },
          left - restWarnSec * 1000,
        ),
      );
    const file = ring ? `rest_${restSound}.wav` : null;
    const channelId = `rest-${ring ? restSound : "silent"}`;
    let id: string | null = null;
    let gone = false;
    if (notifyRestDone)
      void permitted(channelId, file).then(async (ok) => {
        if (!ok || gone) return;
        id = await scheduleNotificationAsync({
          content: {
            title: t("rest.over", {
              next: nextName ? t("rest.nextSet", { name: nextName, n: nextSet }) : t("rest.onward"),
            }),
            sound: file ?? false,
          },
          trigger: { type: SchedulableTriggerInputTypes.DATE, date: endsAt, channelId },
        });
        if (gone) void cancelScheduledNotificationAsync(id);
      });
    return () => {
      gone = true;
      for (const timer of timers) clearTimeout(timer);
      if (id) void cancelScheduledNotificationAsync(id);
    };
  }, [endsAt, nextName, nextSet, notifyRestDone, restWarnSec, restSound, ring]);
  useEffect(() => {
    if (!wakeLock) return undefined;
    void activateKeepAwakeAsync("workout");
    return () => void deactivateKeepAwake("workout");
  }, [wakeLock]);
}
