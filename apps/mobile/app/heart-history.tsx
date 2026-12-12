import { dayNumber } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { formatter } from "@trainio/core/format";
import { router } from "expo-router";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dateLabel } from "../src/charts.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { store, useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

const how = (m: string) => (m === "tap" ? t("hr.tapped") : m === "count" ? t("hr.counted") : "");

/** Alle Werte: every day's resting pulse and VO2max, newest first, each deletable. */
export default function HeartHistory() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const f = formatter(language, model.settings.unit);
  const list = model.heartEntries.toReversed();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="chevL" size={22} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>
          {t("hr.historyTitle")}
        </Text>
      </View>
      <FlatList
        data={list}
        keyExtractor={(h) => h.id}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          <View style={{ ...c.card, padding: 20, gap: 6 }}>
            <Text style={{ color: c.text, fontWeight: "700" }}>{t("hr.noValues")}</Text>
            <Text style={{ color: c.textDim }}>{t("hr.noValuesText")}</Text>
          </View>
        }
        renderItem={({ item: h }) => (
          <View
            style={{ ...c.card, padding: 12, flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "600" }}>
                {dateLabel(dayNumber(h.date))}
              </Text>
              <Text style={{ color: c.textDim, fontSize: 12 }}>
                {[
                  h.rhr ? `${t("hr.rhrValue", { bpm: h.rhr })}${how(h.how)}` : "",
                  h.vo2 ? t("hr.vo2Value", { v: f.number(h.vo2, 1) }) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("hr.deleteEntry")}
              onPress={() =>
                Alert.alert(t("hr.deleteEntry"), dateLabel(dayNumber(h.date)), [
                  { text: t("dialog.cancel"), style: "cancel" },
                  {
                    text: t("menu.delete"),
                    style: "destructive",
                    onPress: () => void store.remove({ id: keyOf("heart", h.id) }),
                  },
                ])
              }
              style={{
                minWidth: 40,
                minHeight: 40,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="trash" size={18} color={c.textDim} />
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}
