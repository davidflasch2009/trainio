import { isoDate } from "@trainio/core/dates";
import { parseNumber } from "@trainio/core/units";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EditorHead } from "../src/editor-head.tsx";
import { saveHeart } from "../src/heart.ts";
import { t } from "../src/i18n.ts";
import { usePalette } from "../src/theme.ts";

/** VO2max eintragen: a measured value (from a watch or a test) on a day. */
export default function Vo2Entry() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [today] = useState(() => isoDate());
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const save = () => {
    const v = parseNumber(value);
    if (v === null || !(v >= 10 && v <= 95)) return Alert.alert(t("hr.vo2Range"));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return Alert.alert(t("hr.vo2Date"));
    void saveHeart(date, { vo2: Math.round(v * 10) / 10 });
    router.back();
    return undefined;
  };
  const input = {
    color: c.text,
    backgroundColor: c.surface2,
    borderRadius: c.radius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  } as const;
  const label = { color: c.textDim, fontSize: 12, fontWeight: "600" } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead title={t("hr.vo2Title")} save={t("phase.save")} onSave={save} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("hr.vo2Info")}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={label}>{t("hr.vo2Label")}</Text>
            <TextInput
              value={value}
              onChangeText={setValue}
              keyboardType="decimal-pad"
              autoFocus
              placeholder={t("hr.vo2Ph")}
              placeholderTextColor={c.textFaint}
              style={input}
            />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={label}>{t("hr.date")}</Text>
            <TextInput
              value={date}
              onChangeText={setDate}
              maxLength={10}
              autoCorrect={false}
              placeholderTextColor={c.textFaint}
              style={input}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
