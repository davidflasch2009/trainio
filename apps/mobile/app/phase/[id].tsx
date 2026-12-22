import {
  phaseFromForm,
  phasesWithout,
  rateDefaults,
  rateIn,
  type PhaseForm,
} from "@trainio/core/body";
import { dayOfNumber, dayNumber, isoDate } from "@trainio/core/dates";
import { phasesOf, phaseTypes, type PhaseType } from "@trainio/core/progress";
import { newId } from "@trainio/core/store";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Segments } from "../../src/choices.tsx";
import { useMinute } from "../../src/draft.ts";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { saveSettings, useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";
import { signedPad } from "../../src/ui.tsx";

const typeName = (k: PhaseType) => t(`phase.${k}`);

/** Neue Phase / Phase bearbeiten: type, name, start and end, the planned weekly rate. */
export default function PhaseEditor() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const unit = model.settings.unit;
  const { id } = useLocalSearchParams<{ id: string }>();
  const old = phasesOf(model.settingsFields).find((p) => p.id === id) ?? null;
  const minute = useMinute();
  const today = dayNumber(isoDate(new Date(minute)));
  const year = new Date(minute).getFullYear();
  const [start] = useState(() => ({
    id: old?.id ?? newId().slice(0, 8),
    type: old?.type ?? "bulk",
  }));
  const [form, setForm] = useState<PhaseForm>(() => {
    const rate = old ? [old.rateMin, old.rateMax] : rateDefaults.bulk;
    return {
      type: start.type,
      name: old?.name ?? "",
      from: old?.from ?? dayOfNumber(today - 30),
      to: old?.to ?? "",
      min: rateIn(rate?.[0] ?? null, unit, language),
      max: rateIn(rate?.[1] ?? null, unit, language),
    };
  });
  const suggested = rateDefaults[start.type];
  const pickType = (type: PhaseType) => {
    const prev = rateDefaults[form.type];
    const next = rateDefaults[type];
    const untouched =
      (!form.min && !form.max) ||
      (prev &&
        form.min === rateIn(prev[0], unit, language) &&
        form.max === rateIn(prev[1], unit, language));
    const plainName =
      !form.name.trim() || phaseTypes.some((k) => form.name.startsWith(typeName(k)));
    setForm(
      Object.assign(
        {},
        form,
        { type },
        untouched
          ? {
              min: next ? rateIn(next[0], unit, language) : "",
              max: next ? rateIn(next[1], unit, language) : "",
            }
          : {},
        plainName ? { name: `${typeName(type)} ${year}` } : {},
      ),
    );
  };
  const save = () => {
    const result = phaseFromForm(start.id, form, unit, `${typeName(form.type)} ${year}`);
    if ("error" in result) return Alert.alert(t(result.error));
    void saveSettings({
      phases: [...phasesWithout(model.settingsFields.phases, start.id), result.phase],
    });
    router.back();
    return undefined;
  };
  const remove = () =>
    Alert.alert(t("menu.delete"), old?.name ?? "", [
      { text: t("dialog.cancel"), style: "cancel" },
      {
        text: t("menu.delete"),
        style: "destructive",
        onPress: () => {
          void saveSettings({ phases: phasesWithout(model.settingsFields.phases, start.id) });
          router.back();
        },
      },
    ]);
  const set = (key: keyof PhaseForm) => (value: string) =>
    setForm((f) => Object.assign({}, f, { [key]: value }));
  const input = {
    color: c.text,
    backgroundColor: c.surface2,
    borderRadius: c.radius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  } as const;
  const label = { color: c.textDim, fontSize: 12, fontWeight: "600" } as const;
  const unitLabel = unit === "kg" ? "g" : "lb";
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
          {t(old ? "phase.edit" : "phase.new")}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={save}
          style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
        >
          <Text style={{ color: c.accentText, fontSize: 16, fontWeight: "700" }}>
            {t("phase.save")}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <Segments
          options={phaseTypes.map((k) => [k, typeName(k)] as const)}
          value={form.type}
          onChange={pickType}
        />
        <Text style={label}>{t("phase.name")}</Text>
        <TextInput
          value={form.name}
          onChangeText={set("name")}
          placeholder={t("phase.namePh")}
          placeholderTextColor={c.textFaint}
          style={input}
        />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["from", "to"] as const).map((key) => (
            <View key={key} style={{ flex: 1, gap: 4 }}>
              <Text style={label}>{t(key === "from" ? "phase.start" : "phase.end")}</Text>
              <TextInput
                value={form[key]}
                onChangeText={set(key)}
                placeholder="2026-12-31"
                placeholderTextColor={c.textFaint}
                maxLength={10}
                autoCorrect={false}
                style={input}
              />
            </View>
          ))}
        </View>
        <Text style={{ color: c.text, fontWeight: "700" }}>{t("phase.rate")}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["min", "max"] as const).map((key) => (
            <View key={key} style={{ flex: 1, gap: 4 }}>
              <Text style={label}>
                {t(key === "min" ? "phase.rateFrom" : "phase.rateTo", { unit: unitLabel })}
              </Text>
              <TextInput
                value={form[key]}
                onChangeText={set(key)}
                placeholder={
                  suggested ? rateIn(suggested[key === "min" ? 0 : 1], unit, language) : ""
                }
                placeholderTextColor={c.textFaint}
                keyboardType={signedPad}
                style={input}
              />
            </View>
          ))}
        </View>
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("phase.info")}</Text>
        {old ? (
          <Pressable
            accessibilityRole="button"
            onPress={remove}
            style={{
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
              padding: 14,
            }}
          >
            <Icon name="trash" size={18} color={c.danger} />
            <Text style={{ color: c.danger, fontWeight: "700" }}>{t("menu.delete")}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}
