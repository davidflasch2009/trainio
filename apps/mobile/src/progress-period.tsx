import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { dayOfNumber, isDay } from "@trainio/core/dates";
import { periods, type Phase } from "@trainio/core/progress";
import { Picker } from "./choices.tsx";
import { t } from "./i18n.ts";
import { usePalette } from "./theme.ts";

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
  const options = [
    ...periods.map(
      (v) =>
        [
          v,
          v === "custom" && period === "custom"
            ? `${custom.from} – ${custom.to}`
            : t(`period.${v}`),
        ] as const,
    ),
    ...phases.map((p) => [`ph:${p.id}`, p.name] as const),
    ...(period.startsWith("ph:")
      ? [
          [
            `edit:${period.slice(3)}`,
            t("period.editPhase", {
              name: phases.find((p) => `ph:${p.id}` === period)?.name ?? "",
            }),
          ] as const,
        ]
      : []),
    ["new", `+ ${t("period.newPhase")}`] as const,
  ];
  return (
    <>
      <Picker
        title={t("pg.period")}
        value={period}
        options={options}
        onChange={(v) => {
          if (v === "new" || v.startsWith("edit:")) {
            router.push({
              pathname: "/phase/[id]",
              params: { id: v === "new" ? "new" : v.slice(5) },
            });
            return;
          }
          setInvalid(false);
          setDraft(v === "custom" ? custom : null);
          if (v !== "custom") onChange(v);
        }}
      />
      {draft && (
        <View style={{ backgroundColor: c.surface, padding: 12, borderRadius: c.radius, gap: 8 }}>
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
                  borderRadius: c.radius,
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
              style={{ padding: 12, backgroundColor: c.btnBg, borderRadius: c.radius }}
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
              <Text style={{ color: c.btnFg }}>{t("period.apply")}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}
