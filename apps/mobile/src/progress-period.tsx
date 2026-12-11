import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { dayOfNumber, isDay } from "@trainio/core/dates";
import { periods, type Phase } from "@trainio/core/progress";
import { Picker } from "./progress-ui.tsx";
import { t } from "./i18n.ts";
import { radius, usePalette } from "./theme.ts";

type Dates = { from: string; to: string };
export function PeriodPicker({
  phases,
  period,
  custom,
  today,
  onChange,
  onCustom,
}: {
  phases: Phase[];
  period: string;
  custom: Dates;
  today: number;
  onChange: (v: string) => void;
  onCustom: (v: Dates) => void;
}) {
  const c = usePalette();
  const [draft, setDraft] = useState<Dates | null>(null);
  const [invalid, setInvalid] = useState(false);
  const label = (v: string) => {
    const preset = periods.find((p) => p === v);
    if (preset === "custom" && period === "custom") return `${custom.from} – ${custom.to}`;
    return preset ? t(`period.${preset}`) : (phases.find((p) => `ph:${p.id}` === v)?.name ?? v);
  };
  return (
    <>
      <Picker
        title={t("pg.period")}
        value={period}
        label={label}
        options={[...periods, ...phases.map((p) => `ph:${p.id}`)]}
        onChange={(v) => {
          setInvalid(false);
          setDraft(v === "custom" ? custom : null);
          if (v !== "custom") onChange(v);
        }}
      />
      {draft && (
        <View style={{ backgroundColor: c.surface, padding: 12, borderRadius: radius, gap: 8 }}>
          {(["from", "to"] as const).map((key) => (
            <View key={key} style={{ gap: 3 }}>
              <Text style={{ color: c.textDim }}>{t(`period.${key}`)}</Text>
              <TextInput
                accessibilityLabel={t(`period.${key}`)}
                value={draft[key]}
                maxLength={10}
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(value) => setDraft({ ...draft, [key]: value })}
                style={{
                  padding: 10,
                  color: c.text,
                  borderColor: c.borderStrong,
                  borderWidth: 1,
                  borderRadius: radius,
                }}
              />
            </View>
          ))}
          {invalid && <Text style={{ color: c.danger }}>{t("period.badDates")}</Text>}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 12 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDraft(null)}
              style={{ padding: 12 }}
            >
              <Text style={{ color: c.textDim }}>{t("dialog.cancel")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={{ padding: 12, backgroundColor: c.accent, borderRadius: radius }}
              onPress={() => {
                if (
                  !isDay(draft.from) ||
                  !isDay(draft.to) ||
                  draft.from > dayOfNumber(today) ||
                  draft.to > dayOfNumber(today)
                ) {
                  setInvalid(true);
                  return;
                }
                onCustom(draft);
                setDraft(null);
              }}
            >
              <Text style={{ color: c.accentInk }}>{t("period.apply")}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}
