import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ready } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

function Root() {
  const c = usePalette();
  return (
    <>
      <StatusBar style={c.scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
    </>
  );
}

export default function Layout() {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void ready.then(() => setLoaded(true));
  }, []);
  return <SafeAreaProvider>{loaded ? <Root /> : null}</SafeAreaProvider>;
}
