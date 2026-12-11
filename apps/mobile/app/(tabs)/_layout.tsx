import type { IconName } from "@trainio/core/icons";
import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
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

/** The PWA's 5 tabs as the native tab bar. */
export default function TabsLayout() {
  const c = usePalette();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarActiveTintColor: c.accentText,
        tabBarInactiveTintColor: c.textDim,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      {tabs.map(([name, label, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title: t(label), tabBarIcon: icon }} />
      ))}
    </Tabs>
  );
}
