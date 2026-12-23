import { isDraft } from "@trainio/core/draft";
import { exerciseName } from "@trainio/core/i18n";
import { modelOf, settingsKey } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { isStored } from "@trainio/core/store";
import type { Fields } from "@trainio/core/docs";
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";
import { readDoc } from "./device.ts";
import { t } from "./i18n.ts";

/** In the foreground the page rings itself; the notification is for when the app is away. */
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export const mayNotify = async () => (await getPermissionsAsync()).granted;
export const askToNotify = async () => (await requestPermissionsAsync()).granted;

const id = "rest";
let scheduled = "";
let last: Promise<unknown> = Promise.resolve();

/** Keeps one notification at the end of the running rest, from the workout the page just saved. */
export function followRest(value: string | null) {
  const draft: unknown = JSON.parse(value ?? "null");
  const rest = isDraft(draft) ? draft.rest : null;
  const wanted = rest && rest.endsAt > Date.now() ? JSON.stringify(rest) : "";
  if (wanted === scheduled) return;
  scheduled = wanted;
  last = last
    .then(() => cancelScheduledNotificationAsync(id))
    .then(async () => {
      const doc = readDoc(settingsKey);
      const { settings, settingsFields } = modelOf(
        isStored<Fields>(doc) && !doc.deleted ? [doc] : [],
      );
      if (!rest || !wanted || !feature(settingsFields, "notifyRestDone")) return;
      if (!(await askToNotify())) return;
      const { restSound } = settings;
      const sound = settings.sound ? `rest_${restSound}.wav` : null;
      // Android fixes a channel's sound when it is made, so each rest sound has its own channel.
      const channelId = `rest-${settings.sound ? restSound : "silent"}`;
      if (Platform.OS === "android")
        await setNotificationChannelAsync(channelId, {
          name: t("rest.label"),
          importance: AndroidImportance.HIGH,
          vibrationPattern: [0, 200, 100, 200],
          sound,
        });
      const next = rest.next
        ? t("rest.nextSet", { name: exerciseName(t, rest.next), n: rest.next.set })
        : t("rest.onward");
      await scheduleNotificationAsync({
        identifier: id,
        content: { title: t("rest.over", { next }), sound: sound ?? false },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date: rest.endsAt, channelId },
      });
    })
    .catch((error: unknown) => console.error("[Trainio]", error));
}
