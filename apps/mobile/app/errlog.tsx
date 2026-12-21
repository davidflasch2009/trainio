import { setStringAsync } from "expo-clipboard";
import { Stack } from "expo-router";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { clearErrors, report, useErrors, when } from "../src/errlog.ts";
import { t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { usePalette } from "../src/theme.ts";

/** Fehlerprotokoll: what went wrong on this device, newest first, to copy into a bug report. */
export default function ErrLog() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const list = useErrors().toReversed();
  const button = (label: string, icon: "copy" | "trash", color: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: 44,
        borderRadius: c.radius,
        backgroundColor: c.surface2,
      }}
    >
      <Icon name={icon} size={18} color={color} />
      <Text style={{ color, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
  return (
    <FlatList
      data={list}
      keyExtractor={(e) => `${e.t}${e.msg}`}
      contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 24 }}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 4 }}>
          <Stack.Screen options={{ headerShown: true, title: t("err.title") }} />
          <Text style={{ color: c.textDim, fontSize: 13 }}>{t("err.intro")}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {button(
              t("err.copy"),
              "copy",
              c.text,
              () => void setStringAsync(report()).then(() => Alert.alert(t("err.copied"))),
            )}
            {list.length ? button(t("err.clear"), "trash", c.danger, clearErrors) : null}
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={{ ...c.card, padding: 20, gap: 6, alignItems: "center" }}>
          <Icon name="checkCircle" size={28} color={c.success} />
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("err.none")}</Text>
          <Text style={{ color: c.textDim }}>{t("err.noneText")}</Text>
        </View>
      }
      renderItem={({ item: e }) => (
        <View style={{ ...c.card, padding: 12, gap: 4 }}>
          <Text style={{ color: c.text, fontWeight: "700", fontSize: 13 }}>{e.msg}</Text>
          <Text style={{ color: c.textDim, fontSize: 12 }}>
            {`${when(e.t)} · v${e.v} · ${e.where || "–"}`}
          </Text>
          {e.stack ? <Text style={{ color: c.textFaint, fontSize: 11 }}>{e.stack}</Text> : null}
        </View>
      )}
    />
  );
}
