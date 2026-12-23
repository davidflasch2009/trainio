import type { Message, Notice, Reply, Request } from "@trainio/core/bridge";
import { scriptJson } from "@trainio/core/bridge";
import { Asset } from "expo-asset";
import { setStringAsync } from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { shareAsync } from "expo-sharing";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Linking, Platform, Share, Vibration } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { clearDocs, pageWithData, saveDoc, saveValue } from "./device.ts";
import { useGoogle } from "./google.ts";
import { askToNotify, followRest, mayNotify } from "./rest-notification.ts";

/** The page's origin: its storage and Firebase see the address of the web app. */
const origin = "https://davidflasch2009.github.io";
const baseUrl = `${origin}/trainio/`;

const loadPage = async () => {
  const asset = await Asset.fromModule(require("../assets/web/web.html")).downloadAsync();
  const html = await new File(asset.localUri ?? asset.uri).text();
  return pageWithData(html, await mayNotify());
};

async function share({ title, text, file }: Extract<Request, { type: "share" }>) {
  if (!file) {
    await Share.share({ message: text, title });
    return;
  }
  const target = new File(Paths.cache, file.name);
  target.create({ overwrite: true });
  await target.write(file.base64, { encoding: "base64" });
  await shareAsync(target.uri, { mimeType: file.type, dialogTitle: title });
}

/** The iPhone knows no lengths: a tick for a short one, the long buzz for the rest. */
const vibrate = (pattern: number[]) => {
  const [first = 0] = pattern;
  if (Platform.OS === "android") Vibration.vibrate(pattern.length > 1 ? [0, ...pattern] : first);
  else if (Math.max(...pattern) >= 200) Vibration.vibrate();
  else void impactAsync(first < 20 ? ImpactFeedbackStyle.Light : ImpactFeedbackStyle.Medium);
};

/** The web app, full screen, with the phone behind it (`apps/web/src/device.ts` is its other end). */
export function Shell() {
  const view = useRef<WebView<object>>(null);
  const canGoBack = useRef(false);
  const [page, setPage] = useState<{ html: string; at: number } | null>(null);
  const [look, setLook] = useState({ background: "#0c111c", dark: true });
  const signIn = useGoogle();
  const load = () => {
    loadPage().then(
      (html) => setPage({ html, at: Date.now() }),
      (error: unknown) => console.error("[Trainio]", error),
    );
  };
  useEffect(load, []);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!canGoBack.current) return false;
      view.current?.goBack();
      return true;
    });
    return () => back.remove();
  }, []);

  const heed = (m: Notice) => {
    if (m.type === "value") {
      saveValue(m.key, m.value);
      if (m.key === "trainio.draft") followRest(m.value);
    } else if (m.type === "vibrate") vibrate(m.pattern);
    else if (m.type === "look") setLook({ background: m.background, dark: m.dark });
    else if (m.type === "reload") load();
    else if (m.on) void activateKeepAwakeAsync("workout");
    else void deactivateKeepAwake("workout");
  };
  const answer = async (m: Request): Promise<unknown> => {
    switch (m.type) {
      case "save":
        return saveDoc(m.doc);
      case "clear":
        return clearDocs();
      case "share":
        return share(m);
      case "copy":
        return setStringAsync(m.text);
      case "permit":
        return askToNotify();
      case "signIn":
        return signIn();
      default:
        return undefined;
    }
  };
  const reply = (r: Reply) =>
    view.current?.injectJavaScript(`trainioReply(${scriptJson(JSON.stringify(r))});true`);
  const receive = async (data: string) => {
    const message: Message = JSON.parse(data);
    if (!("id" in message)) {
      heed(message);
      return;
    }
    const { id } = message;
    try {
      reply({ id, value: await answer(message) });
    } catch (error) {
      reply({ id, error: error instanceof Error ? error.message : String(error) });
    }
  };

  return (
    <SafeAreaProvider style={{ backgroundColor: look.background }}>
      <StatusBar style={look.dark ? "light" : "dark"} />
      {/* The page draws under the iPhone's bars itself; Android's web view does not know them. */}
      <SafeAreaView
        edges={Platform.OS === "android" ? ["top", "bottom", "left", "right"] : []}
        style={{ flex: 1 }}
      >
        {page ? (
          <WebView<object>
            key={page.at}
            ref={view}
            source={{ html: page.html, baseUrl }}
            originWhitelist={["*"]}
            style={{ flex: 1, backgroundColor: look.background }}
            onMessage={(e) => void receive(e.nativeEvent.data)}
            onNavigationStateChange={(e) => (canGoBack.current = e.canGoBack)}
            onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
              if (!isTopFrame || url.startsWith(baseUrl) || !/^(https?|mailto):/.test(url))
                return true;
              void Linking.openURL(url);
              return false;
            }}
            onContentProcessDidTerminate={load}
            onRenderProcessGone={load}
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustContentInsets={false}
            hideKeyboardAccessoryView
            keyboardDisplayRequiresUserAction={false}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            bounces={false}
            overScrollMode="never"
            textZoom={100}
            setSupportMultipleWindows={false}
            webviewDebuggingEnabled={__DEV__}
          />
        ) : null}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
