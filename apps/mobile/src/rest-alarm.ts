import { exerciseName } from "@trainio/core/i18n";
import type { Draft } from "@trainio/core/draft";
import type { Model } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { useEffect } from "react";
import { Platform, Vibration } from "react-native";
import { t } from "./i18n.ts";

const channelId = "rest";
let sound = true;

/** In the foreground the rest notification only rings (if the sound is on); the banner is for
 * when the app is away. */
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: sound,
    shouldSetBadge: false,
  }),
});

let ready: Promise<boolean> | null = null;
const permitted = () => {
  ready ??= (async () => {
    if (Platform.OS === "android")
      await setNotificationChannelAsync(channelId, {
        name: t("rest.label"),
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 100, 200],
      });
    return (await requestPermissionsAsync()).granted;
  })();
  return ready;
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
  const { restWarnSec, wakeLock } = settings;
  useEffect(() => {
    sound = settings.sound;
  }, [settings.sound]);
  useEffect(() => {
    if (!endsAt) return undefined;
    const left = endsAt - Date.now();
    if (left <= 0) return undefined;
    const timers = [setTimeout(() => Vibration.vibrate([0, 200, 100, 200]), left)];
    if (restWarnSec > 0 && left > restWarnSec * 1000)
      timers.push(setTimeout(() => Vibration.vibrate(80), left - restWarnSec * 1000));
    let id: string | null = null;
    let gone = false;
    if (notifyRestDone)
      void permitted().then(async (ok) => {
        if (!ok || gone) return;
        id = await scheduleNotificationAsync({
          content: {
            title: t("rest.over", {
              next: nextName ? t("rest.nextSet", { name: nextName, n: nextSet }) : t("rest.onward"),
            }),
            sound: true,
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
  }, [endsAt, nextName, nextSet, notifyRestDone, restWarnSec]);
  useEffect(() => {
    if (!wakeLock) return undefined;
    void activateKeepAwakeAsync("workout");
    return () => void deactivateKeepAwake("workout");
  }, [wakeLock]);
}
