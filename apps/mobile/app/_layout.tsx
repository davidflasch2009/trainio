import { reloadAppAsync } from "expo";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Appearance, Keyboard, Pressable, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "../src/errlog.ts";
import { t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { ready, useModel } from "../src/store.ts";
import { startSync } from "../src/sync.ts";
import { usePalette } from "../src/theme.ts";
import { UndoBar } from "../src/undo.tsx";

export const unstable_settings = { initialRouteName: "(tabs)" };

function Root() {
  const c = usePalette();
  const { theme } = useModel().settings;
  useEffect(() => {
    Appearance.setColorScheme(theme === "system" ? "unspecified" : c.scheme);
  }, [theme, c.scheme]);
  return (
    <>
      <StatusBar style={c.scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: c.bg },
        }}
      />
      <UndoBar />
    </>
  );
}

/** Without the device's storage there is nothing to show or save. */
function NoStorage() {
  const c = usePalette();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        gap: 12,
        padding: 24,
        backgroundColor: c.bg,
      }}
    >
      <StatusBar style={c.scheme === "dark" ? "light" : "dark"} />
      <Icon name="database" size={32} color={c.textDim} />
      <Text style={{ color: c.text, fontWeight: "700", fontSize: 18, textAlign: "center" }}>
        {t("err.storage")}
      </Text>
      <Text style={{ color: c.textDim, fontSize: 15, textAlign: "center" }}>
        {t("err.storageApp")}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void reloadAppAsync()}
        style={{
          minHeight: 48,
          justifyContent: "center",
          paddingHorizontal: 24,
          borderRadius: c.radius,
          backgroundColor: c.accent,
        }}
      >
        <Text style={{ color: c.accentInk, fontWeight: "700", fontSize: 16 }}>
          {t("err.reload")}
        </Text>
      </Pressable>
    </View>
  );
}

export default function Layout() {
  const [storage, setStorage] = useState<"opening" | "open" | "failed">("opening");
  // Android keeps the focus when Back closes the keyboard; without it a field saves what it holds.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => Keyboard.dismiss());
    return () => sub.remove();
  }, []);
  useEffect(() => {
    void ready.then(
      () => {
        setStorage("open");
        startSync();
      },
      (error: unknown) => {
        console.error("[Trainio]", error);
        setStorage("failed");
      },
    );
  }, []);
  return (
    <SafeAreaProvider>
      {storage === "open" ? <Root /> : storage === "failed" ? <NoStorage /> : null}
    </SafeAreaProvider>
  );
}
