import { e1rm, repsAtPercent } from "@trainio/core/analytics";
import { formatter } from "@trainio/core/format";
import { parseNumber } from "@trainio/core/units";
import { Stack } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { language, t } from "../src/i18n.ts";
import { useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

const percents = [100, 95, 90, 85, 80, 75, 70, 65, 60, 50] as const;

/** 1RM-Rechner: the estimated max of a weight and reps, and what each percentage of it is. */
export default function OneRm() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { settings } = useModel();
  const f = formatter(language, settings.unit);
  const [weight, setWeight] = useState(80);
  const [reps, setReps] = useState(5);
  const formula = settings.e1rmFormula;
  const one = e1rm(weight, reps, formula) || weight;
  const field = (label: string, value: number, decimal: boolean, commit: (v: number) => void) => (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      <TextInput
        key={value}
        defaultValue={f.number(value, decimal ? 2 : 0)}
        keyboardType={decimal ? "decimal-pad" : "number-pad"}
        selectTextOnFocus
        onEndEditing={(e) => commit(parseNumber(e.nativeEvent.text) ?? 0)}
        style={{
          color: c.text,
          fontSize: 17,
          fontWeight: "600",
          backgroundColor: c.surface2,
          borderRadius: 10 * c.rs,
          paddingHorizontal: 12,
          paddingVertical: 10,
        }}
      />
    </View>
  );
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 24 }}
    >
      <Stack.Screen options={{ headerShown: true, title: t("rm.title") }} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        {field(t("rm.weight", { unit: settings.unit }), weight, true, setWeight)}
        {field(t("rm.reps"), reps, false, (v) => setReps(Math.max(1, Math.round(v || 1))))}
      </View>
      <View style={{ alignItems: "center", gap: 2 }}>
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("rm.estimated")}</Text>
        <Text style={{ color: c.text, fontSize: 42, fontWeight: "800" }}>
          {f.number(one, 1)}
          <Text style={{ color: c.textDim, fontSize: 18 }}>{` ${settings.unit}`}</Text>
        </Text>
        <Text style={{ color: c.textFaint, fontSize: 12, textAlign: "center" }}>
          {t(`rm.formula.${formula}`)}
        </Text>
      </View>
      <View style={c.card}>
        {percents.map((p, i) => (
          <View
            key={p}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: c.border,
            }}
          >
            <Text style={{ color: c.text, width: 56 }}>{`${p} %`}</Text>
            <Text style={{ color: c.text, fontWeight: "700", flex: 1, textAlign: "right" }}>
              {`${f.number((one * p) / 100, 1)} ${settings.unit}`}
            </Text>
            <Text style={{ color: c.textDim, width: 90, textAlign: "right" }}>
              {t("rm.repsAt", { count: repsAtPercent(p, formula) })}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
