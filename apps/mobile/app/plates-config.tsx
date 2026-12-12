import { formatter } from "@trainio/core/format";
import { allPlates, plateColor } from "@trainio/core/plates";
import { fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EditorHead } from "../src/editor-head.tsx";
import { language, t } from "../src/i18n.ts";
import { saveSettings, useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Scheiben & Stange: the plates there are and the usual bar. */
export default function PlatesConfig() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { settings } = useModel();
  const unit = settings.unit;
  const f = formatter(language, unit);
  const lb = unit === "lb";
  const [picked, setPicked] = useState(() => new Set(lb ? settings.platesLb : settings.platesKg));
  const [bar, setBar] = useState(() => round(toUnit(settings.barKg, unit), 1));
  const save = () => {
    if (!picked.size) return Alert.alert(t("pc.pickOne"));
    void saveSettings({
      [lb ? "platesLb" : "platesKg"]: [...picked].toSorted((a, b) => b - a),
      barKg: round(fromUnit(bar, unit), 3),
    });
    router.back();
    return undefined;
  };
  const chip = (on: boolean) =>
    ({
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: on ? c.accent : c.border,
      backgroundColor: on ? c.accentSoft : "transparent",
    }) as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead title={t("pc.title")} save={t("wo.save")} onSave={save} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("pc.info")}</Text>
        <Text style={{ color: c.text, fontWeight: "700" }}>{t("pc.available", { unit })}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {allPlates[unit].map((v) => (
            <Pressable
              key={v}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: picked.has(v) }}
              onPress={() =>
                setPicked((s) => {
                  const next = new Set(s);
                  if (!next.delete(v)) next.add(v);
                  return next;
                })
              }
              style={chip(picked.has(v))}
            >
              <View
                style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: plateColor(v) }}
              />
              <Text style={{ color: c.text }}>{f.number(v, 2)}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ color: c.text, fontWeight: "700", marginTop: 12 }}>
          {t("pc.defaultBar")}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {[...(lb ? [45, 35, 25, 15] : [20, 15, 10, 7]), 0].map((v) => (
            <Pressable
              key={v}
              accessibilityRole="button"
              accessibilityState={{ selected: bar === v }}
              onPress={() => setBar(v)}
              style={chip(bar === v)}
            >
              <Text style={{ color: c.text }}>{v ? `${v} ${unit}` : t("pl.none")}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>{t("pc.ownBar")}</Text>
        <TextInput
          key={bar}
          defaultValue={f.number(bar, 2)}
          keyboardType="decimal-pad"
          onEndEditing={(e) => {
            const v = parseNumber(e.nativeEvent.text);
            if (v !== null && v >= 0) setBar(v);
          }}
          style={{
            color: c.text,
            backgroundColor: c.surface2,
            borderRadius: c.radius,
            paddingHorizontal: 12,
            paddingVertical: 10,
            fontSize: 16,
            width: 120,
          }}
        />
      </ScrollView>
    </View>
  );
}
