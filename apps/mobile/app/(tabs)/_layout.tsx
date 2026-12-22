import type { IconName } from "@trainio/core/icons";
import { feature } from "@trainio/core/settings";
import { router, Tabs } from "expo-router";
import { Storage } from "expo-sqlite/kv-store";
import { useEffect } from "react";
import { View, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";

const tabIcon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Icon name={name} color={typeof color === "string" ? color : "#9b9a97"} />;
  };

const tabs = [
  ["index", "tab.start", tabIcon("home")],
  ["training", "tab.training", tabIcon("dumbbell")],
  ["exercises", "tab.exercises", tabIcon("book")],
  ["progress", "tab.progress", tabIcon("chart")],
  ["more", "tab.more", tabIcon("grid")],
] as const;

const lastTabKey = "trainio.tab";
const paths = {
  index: "/",
  training: "/training",
  exercises: "/exercises",
  progress: "/progress",
  more: "/more",
} as const;
let opened = false;

/** The tab bar; the library is a screen in it, opened from More only. */
export default function TabsLayout() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { settings, settingsFields } = useModel();
  const hidden = (name: string) =>
    name === "exercises" || (name === "progress" && !feature(settingsFields, "f_progress"));
  const start = settingsFields.startTab;
  useEffect(() => {
    if (opened) return;
    opened = true;
    const first =
      start === "start"
        ? "index"
        : start === "training"
          ? "training"
          : Storage.getItemSync(lastTabKey);
    const tab = tabs.find(([name]) => name === first && !hidden(name))?.[0];
    if (tab && tab !== "index") router.navigate(paths[tab]);
  });
  return (
    <>
      <Tabs
        screenListeners={({ route }) => ({
          focus: () => Storage.setItemSync(lastTabKey, route.name),
        })}
        screenOptions={{
          tabBarShowLabel: settings.navLabels,
          headerShown: false,
          sceneStyle: { backgroundColor: c.bg },
          tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
          tabBarActiveTintColor: c.accentText,
          tabBarInactiveTintColor: c.textDim,
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        }}
      >
        {tabs.map(([name, label, icon]) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{ title: t(label), tabBarIcon: icon, ...(hidden(name) ? { href: null } : {}) }}
          />
        ))}
      </Tabs>
      {/* The tabs scroll under the status bar; its icons keep a plain ground. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: insets.top,
          backgroundColor: c.bg,
        }}
      />
    </>
  );
}
