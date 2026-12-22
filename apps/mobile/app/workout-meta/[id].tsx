import { bodyWeightMax, bodyWeightMin } from "@trainio/core/body";
import { isoDate } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { formatter } from "@trainio/core/format";
import { toUnit } from "@trainio/core/units";
import {
  workoutMetaFields,
  workoutMetaForm,
  type WorkoutMetaForm,
} from "@trainio/core/workout-meta";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { language, t } from "../../src/i18n.ts";
import { store, useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";

/** Datum, Uhrzeit & Dauer: name, date, start, duration, body weight and note of a saved workout. */
export default function WorkoutMeta() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const { settings } = model;
  const { id } = useLocalSearchParams<{ id: string }>();
  const [fields] = useState(() => model.workoutFields.get(id));
  const [form, setForm] = useState(() => workoutMetaForm(fields ?? {}, settings.unit, language));
  const unit = settings.unit;
  const save = () => {
    if (!fields) return router.back();
    const result = workoutMetaFields(fields, form, unit, isoDate(), Date.now(), t("sum.untitled"));
    if ("error" in result) {
      const f = formatter(language, unit);
      return Alert.alert(
        t(result.error, {
          min: f.number(toUnit(bodyWeightMin, unit), 0),
          max: f.number(toUnit(bodyWeightMax, unit), 0),
          unit,
        }),
      );
    }
    void store.put(result.fields, keyOf("workouts", id));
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
  const field = (
    key: keyof WorkoutMetaForm,
    label: string,
    extra: { placeholder?: string; keyboardType?: KeyboardTypeOptions; multiline?: boolean } = {},
  ) => (
    <View style={{ gap: 4, flex: 1 }}>
      <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>{label}</Text>
      <TextInput
        value={form[key]}
        onChangeText={(v) => setForm((x) => Object.assign({}, x, { [key]: v }))}
        placeholderTextColor={c.textFaint}
        accessibilityLabel={label}
        {...extra}
        style={extra.multiline ? { ...input, minHeight: 80, textAlignVertical: "top" } : input}
      />
    </View>
  );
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
          {t("wd.editTitle")}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={save}
          style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
        >
          <Text style={{ color: c.accentText, fontSize: 16, fontWeight: "700" }}>
            {t("wo.save")}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        {field("name", t("wo.name"), { placeholder: t("sum.untitled") })}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {field("date", t("wo.date"), { placeholder: "2026-12-31" })}
          {field("time", t("wd.startTime"), { placeholder: "18:00" })}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {field("hours", `${t("wd.hours")} (h)`, { keyboardType: "number-pad" })}
          {field("minutes", `${t("wd.minutes")} (min)`, { keyboardType: "number-pad" })}
        </View>
        {field("weight", t("wo.bodyWeight", { unit }), {
          placeholder: t("wo.optional"),
          keyboardType: "decimal-pad",
        })}
        {field("notes", t("wd.note"), { placeholder: t("wd.notePlaceholder"), multiline: true })}
      </ScrollView>
    </View>
  );
}
