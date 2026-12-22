import {
  pickRateGoal,
  rateDefaults,
  rateForm,
  rateGoals,
  rateIn,
  savedRate,
} from "@trainio/core/body";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Segments } from "../src/choices.tsx";
import { EditorHead } from "../src/editor-head.tsx";
import { language, t } from "../src/i18n.ts";
import { saveSettings, useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";
import { signedPad } from "../src/ui.tsx";

/** Allgemeines Wochenziel: the weekly weight change a week outside any phase is measured by. */
export default function BodyRate() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const unit = model.settings.unit;
  const [form, setForm] = useState(() => rateForm(model.settingsFields, unit, language));
  const suggested = rateDefaults[form.type || "bulk"];
  const save = () => {
    const saved = savedRate(form, unit);
    if ("problem" in saved) return Alert.alert(t(saved.problem));
    void saveSettings(saved);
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
  const unitLabel = unit === "kg" ? "g" : "lb";
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead title={t("body.rateTitle")} save={t("phase.save")} onSave={save} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("body.rateInfo")}</Text>
        <Segments
          options={[
            ...rateGoals.map((k) => [k, t(`body.goal.${k}`)] as const),
            ["", t("body.noGoal")] as const,
          ]}
          value={form.type}
          onChange={(next) => setForm(pickRateGoal(form, next, unit, language))}
        />
        {form.type ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["min", "max"] as const).map((k, i) => (
              <View key={k} style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>
                  {t(k === "min" ? "body.rateFrom" : "body.rateTo", { unit: unitLabel })}
                </Text>
                <TextInput
                  value={form[k]}
                  onChangeText={(v) => setForm({ ...form, [k]: v })}
                  placeholder={suggested ? rateIn(suggested[i] ?? null, unit, language) : ""}
                  placeholderTextColor={c.textFaint}
                  keyboardType={signedPad}
                  style={input}
                />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
