import { formatter } from "@trainio/core/format";
import {
  heartPlanFields,
  heartPlanOf,
  heartPlanStart,
  stepHeartPlan,
  type HeartPlan,
  heartPlanLimits,
} from "@trainio/core/heart";
import { feature } from "@trainio/core/settings";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EditorHead } from "../src/editor-head.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { saveSettings, useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";
import { vibrate } from "../src/haptics.ts";

const unit = { sessions: "", hard: "×", z2: " min" } as const;

/** Herz-Plan: cardio sessions, hard ones and easy minutes per week, the goals, the Start card. */
export default function HeartPlanEditor() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const f = formatter(language, model.settings.unit);
  const [cur] = useState(() => heartPlanOf(model.settingsFields));
  const [p, setP] = useState<HeartPlan>(cur ?? heartPlanStart);
  const [rhr, setRhr] = useState(cur?.rhrGoal ? String(cur.rhrGoal) : "");
  const [vo2, setVo2] = useState(cur?.vo2Goal ? f.number(cur.vo2Goal, 1) : "");
  const [home, setHome] = useState(feature(model.settingsFields, "homeHeart"));
  const save = () => {
    void saveSettings({ heartPlan: heartPlanFields(p, rhr, vo2), homeHeart: home });
    router.back();
  };
  const step = (k: keyof typeof heartPlanLimits, d: number) => {
    setP(stepHeartPlan(p, k, d));
    vibrate(8);
  };
  const row = (k: keyof typeof heartPlanLimits, label: string, d: number) => (
    <View
      key={k}
      style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 }}
    >
      <Text style={{ color: c.text, fontWeight: "600", flex: 1 }}>{label}</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: c.surface2,
          borderRadius: c.radius,
        }}
      >
        {([-d, d] as const).map((x) => (
          <Pressable
            key={x}
            accessibilityRole="button"
            accessibilityLabel={t(x < 0 ? "hp.less" : "hp.more", { label })}
            onPress={() => step(k, x)}
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name={x < 0 ? "minus" : "plus"} size={18} color={c.text} />
          </Pressable>
        ))}
      </View>
      <Text
        style={{ color: c.text, fontWeight: "700", minWidth: 70, textAlign: "right" }}
      >{`${p[k]}${unit[k]}`}</Text>
    </View>
  );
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
      <EditorHead
        title={t("hp.title")}
        save={t(cur ? "phase.save" : "hp.activate")}
        onSave={save}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("hp.info")}</Text>
        <View style={{ ...c.card, paddingHorizontal: 14 }}>
          {row("sessions", t("hp.sessions"), 1)}
          {row("hard", t("hp.hard"), 1)}
          {row("z2", t("hp.easyMin"), 15)}
        </View>
        <Text style={{ color: c.text, fontWeight: "700" }}>{t("hp.goals")}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={label}>{t("hp.rhrGoal")}</Text>
            <TextInput
              value={rhr}
              onChangeText={setRhr}
              keyboardType="number-pad"
              placeholder={t("hp.rhrPh")}
              placeholderTextColor={c.textFaint}
              style={input}
            />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={label}>{t("hp.vo2Goal")}</Text>
            <TextInput
              value={vo2}
              onChangeText={setVo2}
              keyboardType="decimal-pad"
              placeholder={t("hp.vo2Ph")}
              placeholderTextColor={c.textFaint}
              style={input}
            />
          </View>
        </View>
        <View
          style={{ ...c.card, flexDirection: "row", alignItems: "center", gap: 10, padding: 14 }}
        >
          <Text style={{ color: c.text, fontWeight: "600", flex: 1 }}>{t("hp.onStart")}</Text>
          <Switch
            value={home}
            onValueChange={setHome}
            trackColor={{ true: c.accent, false: c.surface3 }}
            thumbColor={home ? c.accentInk : c.surface}
          />
        </View>
        {cur ? (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              Alert.alert(t("hp.end"), "", [
                { text: t("dialog.cancel"), style: "cancel" },
                {
                  text: t("hp.end"),
                  style: "destructive",
                  onPress: () => {
                    void saveSettings({ heartPlan: null });
                    router.back();
                  },
                },
              ])
            }
            style={{ alignItems: "center", padding: 14 }}
          >
            <Text style={{ color: c.danger, fontWeight: "700" }}>{t("hp.end")}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}
