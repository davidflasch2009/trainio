import {
  deviceCodeOf,
  deviceCodeUrl,
  deviceGrant,
  pollStep,
  tokenUrl,
  type DeviceCode,
} from "@trainio/core/github-device";
import { setStringAsync } from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { providerLabels } from "./sync.ts";
import { usePalette } from "./theme.ts";

async function post(url: string, body: Record<string, string>, signal: AbortSignal) {
  const r = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: Object.entries(body)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&"),
    signal,
  });
  const json: unknown = await r.json();
  return json;
}

const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(id);
      reject(new Error("aborted"));
    });
  });

/** Asks GitHub until the user has entered the code: the token, or null when they declined. */
async function poll(
  clientId: string,
  code: DeviceCode,
  signal: AbortSignal,
  wait: number,
  end: number,
): Promise<string | null> {
  if (Date.now() >= end) throw new Error(t("mobile.githubExpired"));
  await delay(wait * 1000, signal);
  const body = { client_id: clientId, device_code: code.deviceCode, grant_type: deviceGrant };
  const step = pollStep(await post(tokenUrl, body, signal), wait);
  if ("token" in step) return step.token;
  if ("wait" in step) return poll(clientId, code, signal, step.wait, end);
  if (step.error === "access_denied") return null;
  throw new Error(step.error === "expired_token" ? t("mobile.githubExpired") : step.error);
}

/** Signing in with GitHub without a client secret: the user enters a code on github.com, the app gets a token. */
export function useGitHub(clientId: string, onToken: (token: string) => void) {
  const c = usePalette();
  const [code, setCode] = useState<DeviceCode | null>(null);
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  const start = async () => {
    const ctrl = new AbortController();
    run.current = ctrl;
    try {
      const body = { client_id: clientId, scope: "user:email" };
      const answer = await post(deviceCodeUrl, body, ctrl.signal);
      const next = deviceCodeOf(answer);
      if (!next) throw new Error(JSON.stringify(answer));
      setCode(next);
      const token = await poll(
        clientId,
        next,
        ctrl.signal,
        next.interval,
        Date.now() + next.expiresIn * 1000,
      );
      if (token) onToken(token);
    } catch (e) {
      if (!ctrl.signal.aborted)
        Alert.alert(t("auth.error", { message: e instanceof Error ? e.message : String(e) }));
    }
    setCode(null);
  };
  const cancel = () => {
    run.current?.abort();
    setCode(null);
  };
  const dialog = code ? (
    <Modal visible transparent animationType="fade" onRequestClose={cancel}>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 24,
          backgroundColor: "rgba(0,0,0,0.45)",
        }}
      >
        <View style={{ backgroundColor: c.surface, borderRadius: 16, padding: 20, gap: 12 }}>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>
            {providerLabels.github}
          </Text>
          <Text style={{ color: c.textDim, fontSize: 13 }}>{t("mobile.githubText")}</Text>
          <Text
            selectable
            style={{
              color: c.text,
              fontSize: 30,
              fontWeight: "700",
              letterSpacing: 3,
              textAlign: "center",
            }}
          >
            {code.userCode}
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={cancel} style={{ padding: 12 }}>
              <Text style={{ color: c.textDim, fontWeight: "600" }}>{t("dialog.cancel")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                void setStringAsync(code.userCode).then(() => WebBrowser.openBrowserAsync(code.uri))
              }
              style={{ padding: 12, paddingHorizontal: 16, borderRadius: c.radius, ...c.btn }}
            >
              <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("mobile.githubOpen")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  ) : null;
  return { start: () => void start(), dialog };
}
