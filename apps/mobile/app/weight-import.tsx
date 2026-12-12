import { isoDate } from "@trainio/core/dates";
import { formatter } from "@trainio/core/format";
import { parseWeightCsv, weightDuplicates, weightImportOf } from "@trainio/core/imports";
import { newId } from "@trainio/core/store";
import { toUnit } from "@trainio/core/units";
import { File } from "expo-file-system";
import { router } from "expo-router";
import { useDeferredValue, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LineChart } from "../src/charts.tsx";
import { EditorHead } from "../src/editor-head.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { applyChanges, store, useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

const longDay = { day: "2-digit", month: "2-digit", year: "numeric" } as const;

async function importWeights(rows: readonly { date: string; kg: number }[], over: boolean) {
  const { puts, created, overwritten } = weightImportOf(
    store.docs(),
    rows,
    over,
    Date.now(),
    newId,
  );
  if (!puts.length) return Alert.alert(t("imp.weightNothing"));
  await applyChanges(puts, []);
  router.back();
  return Alert.alert(
    overwritten
      ? t("imp.weightDoneOver", { count: created, over: overwritten })
      : t("imp.weightDone", { count: created }),
  );
}

/** Körpergewicht importieren: a CSV of date and weight from a scale app, with a preview. */
export default function WeightImport() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const unit = model.settings.unit;
  const f = formatter(language, unit);
  const [text, setText] = useState("");
  const shown = useDeferredValue(text);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const parsed = shown.trim() ? parseWeightCsv(shown, isoDate()) : null;
  const rows = parsed?.error === null ? parsed.rows : [];
  const dup = weightDuplicates(store.docs(), rows);
  const count = over ? rows.length : rows.length - dup;
  const kgs = rows.map((r) => r.kg);
  const first = rows[0];
  const last = rows.at(-1);
  const pick = async () => {
    const picked = await File.pickFileAsync({
      mimeTypes: ["text/csv", "text/plain", "text/comma-separated-values"],
    });
    if (!picked.canceled) setText(await picked.result.text());
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead
        title={t("imp.weightTitle")}
        save={
          !parsed || parsed.error !== null
            ? t("imp.weightGo")
            : count
              ? t("imp.weightGoN", { count })
              : t("imp.weightAllThere")
        }
        onSave={() => {
          if (busy || !parsed || parsed.error !== null || !count) return;
          setBusy(true);
          void importWeights(rows, over).finally(() => setBusy(false));
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("imp.weightInfo")}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void pick().catch(() => Alert.alert(t("share.impossible")))}
          style={{
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
            borderRadius: c.radius,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <Icon name="upload" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: "600" }}>{t("imp.weightFile")}</Text>
        </Pressable>
        <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>
          {t("imp.weightPaste")}
        </Text>
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={'"Datum";"Gewicht (kg)"\n"2026-10-15";"75,8"'}
          placeholderTextColor={c.textFaint}
          style={{
            minHeight: 96,
            maxHeight: 240,
            color: c.text,
            backgroundColor: c.surface2,
            borderRadius: c.radius,
            padding: 12,
            fontFamily: "monospace",
            fontSize: 13,
            textAlignVertical: "top",
          }}
        />
        {parsed?.error ? (
          <Text style={{ color: c.danger }}>{t(`imp.weightError.${parsed.error}`)}</Text>
        ) : first && last ? (
          <>
            <View
              style={{ backgroundColor: c.surface2, borderRadius: c.radius, padding: 12, gap: 4 }}
            >
              <Text style={{ color: c.text }}>
                <Text style={{ fontWeight: "700" }}>{rows.length}</Text>
                {` ${parsed?.error === null && parsed.lb ? t("imp.weightDaysLb", { count: rows.length }) : t("imp.weightDays", { count: rows.length })}`}
              </Text>
              <Text
                style={{ color: c.text }}
              >{`${f.day(first.date, longDay)} – ${f.day(last.date, longDay)}`}</Text>
              <Text style={{ color: c.text }}>
                {`${f.weight(first.kg)} → ${f.weight(last.kg)} · min ${f.weight(Math.min(...kgs))} · max ${f.weight(Math.max(...kgs))}`}
              </Text>
              {parsed?.skipped ? (
                <Text style={{ color: c.textDim }}>
                  {t("imp.weightSkipped", { count: parsed.skipped })}
                </Text>
              ) : null}
              <LineChart
                unit={unit}
                series={[
                  {
                    label: t("body.weight"),
                    points: kgs.map((kg, i) => ({ x: i, y: toUnit(kg, unit) })),
                  },
                ]}
                xLabel={(i) =>
                  rows[i] ? f.day(rows[i].date, { day: "2-digit", month: "2-digit" }) : ""
                }
              />
            </View>
            {dup ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "600" }}>
                    {t("imp.weightDup", { count: dup })}
                  </Text>
                  <Text style={{ color: c.textDim, fontSize: 12 }}>{t("imp.weightDupSub")}</Text>
                </View>
                <Switch
                  accessibilityLabel={t("imp.weightOver")}
                  value={over}
                  onValueChange={setOver}
                  trackColor={{ true: c.accent, false: c.surface3 }}
                  thumbColor={over ? c.accentInk : c.surface}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
