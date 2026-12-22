import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Appearance } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "../src/errlog.ts";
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

export default function Layout() {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void ready.then(() => {
      setLoaded(true);
      startSync();
    });
  }, []);
  return <SafeAreaProvider>{loaded ? <Root /> : null}</SafeAreaProvider>;
}
