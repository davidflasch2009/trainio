import type { IconName } from "@trainio/core/icons";
import { Modal, Pressable, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { usePalette } from "./theme.ts";

export type MenuItem = { key: string; label: string; icon: IconName; danger?: boolean };

/** A bottom sheet of actions, as the PWA's action menu; `null` items are left out. */
export function ActionMenu({
  title,
  items,
  onPick,
  onClose,
}: {
  title: string;
  items: readonly (MenuItem | null | false)[];
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const c = usePalette();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("dialog.close")}
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}
        onPress={onClose}
      />
      <View
        style={{
          backgroundColor: c.surface,
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          paddingTop: 16,
          paddingBottom: 32,
        }}
      >
        <Text
          numberOfLines={1}
          style={{ color: c.textDim, fontWeight: "600", paddingHorizontal: 20, paddingBottom: 8 }}
        >
          {title}
        </Text>
        {items.map((item) =>
          item ? (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => {
                onClose();
                onPick(item.key);
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                paddingHorizontal: 20,
                minHeight: 52,
              }}
            >
              <Icon name={item.icon} size={20} color={item.danger ? c.danger : c.textDim} />
              <Text style={{ color: item.danger ? c.danger : c.text, fontSize: 16 }}>
                {item.label}
              </Text>
            </Pressable>
          ) : null,
        )}
      </View>
    </Modal>
  );
}
