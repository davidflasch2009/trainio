import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { usePalette } from "./theme.ts";

/** The head of an editor screen: cancel, title, save. */
export function EditorHead({
  title,
  save,
  onSave,
}: {
  title: string;
  save: string;
  onSave: () => void;
}) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.back()}
        style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
      >
        <Text style={{ color: c.textDim, fontSize: 16 }}>{t("dialog.cancel")}</Text>
      </Pressable>
      <Text
        numberOfLines={1}
        style={{ color: c.text, fontSize: 17, fontWeight: "700", flex: 1, textAlign: "center" }}
      >
        {title}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onSave}
        style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
      >
        <Text style={{ color: c.accentText, fontSize: 16, fontWeight: "700" }}>{save}</Text>
      </Pressable>
    </View>
  );
}
