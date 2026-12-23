import Constants from "expo-constants";
import * as Google from "expo-auth-session/providers/google";
import { useEffect, useRef } from "react";
import { t } from "./i18n.ts";

type ClientIds = { android?: string; ios?: string };
const isClientIds = (v: unknown): v is ClientIds => typeof v === "object" && v !== null;
const configured: unknown = Constants.expoConfig?.extra?.googleClientIds;
/** The OAuth client IDs of the Android and iOS apps (`app.json`). */
const ids = isClientIds(configured) ? configured : {};

type Waiting = { resolve: (token: string | null) => void; reject: (error: Error) => void };

/** Signs in with Google in the system's browser sheet: an ID token, or null when cancelled. */
export function useGoogle() {
  const [, response, prompt] = Google.useIdTokenAuthRequest({
    androidClientId: ids.android ?? "",
    iosClientId: ids.ios ?? "",
  });
  const waiting = useRef<Waiting | null>(null);
  useEffect(() => {
    if (!response) return;
    // A success comes twice: with the code first, then with the token it was exchanged for.
    const token = response.type === "success" ? response.params.id_token : null;
    if (response.type === "success" && !token) return;
    if (response.type === "error")
      waiting.current?.reject(new Error(response.error?.message ?? t("auth.network")));
    else waiting.current?.resolve(token ?? null);
    waiting.current = null;
  }, [response]);
  return () =>
    new Promise<string | null>((resolve, reject) => {
      waiting.current = { resolve, reject };
      prompt().catch(reject);
    });
}
