import { keyOf } from "@trainio/core/docs";
import { formatter } from "@trainio/core/format";
import { newId } from "@trainio/core/store";
import { planFields } from "@trainio/core/templates";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Picker } from "../../src/choices.tsx";
import { language, t } from "../../src/i18n.ts";
import { PlanSummary } from "../../src/plan-analysis.tsx";
import { saveSettings, store, useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";
import { days, weekday } from "../../src/week.ts";

/** Neuer Plan / Plan bearbeiten: a name and a workout or rest for each weekday. */
export default function PlanEditor() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const { id } = useLocalSearchParams<{ id: string }>();
  const plan = model.plans.find((p) => p.id === id) ?? null;
  const [name, setName] = useState(plan?.name ?? t("plan.defaultName"));
  const [schedule, setSchedule] = useState<(string | null)[]>(() =>
    plan ? [...plan.schedule] : days.map(() => null),
  );
  const f = formatter(language, model.settings.unit);
  const exists = (x: string | null) => x !== null && model.templateById.has(x);
  const options = [
    ["", t("plan.restDay")] as const,
    ...model.templates.map((tpl) => [tpl.id, tpl.name] as const),
  ];
  const save = () => {
    const result = planFields(name, schedule, exists, plan?.createdAt ?? 0, Date.now());
    if ("error" in result) return Alert.alert(t(result.error));
    const key = plan?.id ?? newId();
    void store.put(result.fields, keyOf("plans", key));
    if (!plan || !model.activePlan) void saveSettings({ activePlanId: key });
    router.back();
    return undefined;
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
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
          {t(plan ? "plan.editTitle" : "plan.newTitle")}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={save}
          style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
        >
          <Text style={{ color: c.accentText, fontSize: 16, fontWeight: "700" }}>
            {t("dialog.save")}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>{t("plan.name")}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={{
            color: c.text,
            backgroundColor: c.surface2,
            borderRadius: c.radius,
            paddingHorizontal: 12,
            paddingVertical: 10,
            fontSize: 16,
          }}
        />
        <View style={{ ...c.card, paddingHorizontal: 14, paddingVertical: 4 }}>
          {days.map((i) => (
            <View
              key={i}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 52,
                borderTopWidth: i ? 1 : 0,
                borderColor: c.border,
              }}
            >
              <Text style={{ color: c.text, fontWeight: "600", flex: 1 }}>{weekday(i)}</Text>
              <Picker
                value={exists(schedule[i] ?? null) ? (schedule[i] ?? "") : ""}
                options={options}
                onChange={(x) => setSchedule((s) => s.map((v, j) => (j === i ? x || null : v)))}
              />
            </View>
          ))}
        </View>
        <PlanSummary model={model} schedule={schedule} name={name} number={f.number} c={c} />
      </ScrollView>
    </View>
  );
}
