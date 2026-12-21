import { snapshot } from "@trainio/core/undo";
import { useEffect, useSyncExternalStore } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { store } from "./store.ts";
import { usePalette } from "./theme.ts";

type Offer = { text: string; restore: () => void };

let offer: Offer | null = null;
const listeners = new Set<() => void>();
const show = (next: Offer | null) => {
  offer = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Runs a change and offers to undo it for 6 s: the docs under `keys` come back as they were. */
export function withUndo(text: string, keys: readonly string[], run: () => void) {
  const restore = snapshot(store, keys);
  run();
  show({ text, restore: () => void restore() });
}

/** The bar that offers the last undo, at the top like the web app's toast. */
export function UndoBar() {
  const current = useSyncExternalStore(subscribe, () => offer);
  const c = usePalette();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!current) return undefined;
    const timer = setTimeout(() => {
      if (offer === current) show(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [current]);
  if (!current) return null;
  return (
    <View
      style={{ position: "absolute", left: 16, right: 16, top: insets.top + 10 }}
      pointerEvents="box-none"
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingVertical: 12,
          paddingHorizontal: 14,
          borderRadius: c.radius,
          backgroundColor: c.surface3,
          borderWidth: 1,
          borderColor: c.borderStrong,
        }}
      >
        <Icon name="info" color={c.text} />
        <Text style={{ flex: 1, color: c.text, fontWeight: "600", fontSize: 14 }}>
          {current.text}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          style={{ minHeight: 32, justifyContent: "center", paddingHorizontal: 6 }}
          onPress={() => {
            current.restore();
            show(null);
          }}
        >
          <Text style={{ color: c.accentText, fontWeight: "800", fontSize: 14 }}>{t("undo")}</Text>
        </Pressable>
      </View>
    </View>
  );
}
