import { exerciseName } from "@trainio/core/i18n";
import { dayNumber, isoDate } from "@trainio/core/dates";
import { formatter } from "@trainio/core/format";
import { pdfName, pdfRanges, rangeStart, reportExercises, type PdfRange } from "@trainio/core/pdf";
import { File, Paths } from "expo-file-system";
import { printToFileAsync } from "expo-print";
import { router } from "expo-router";
import { shareAsync } from "expo-sharing";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Picker, Segments } from "../src/choices.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { logHtml, reportHtml } from "../src/pdf.ts";
import { useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

/** PDF: the training log or an exercise report over a period, to save or send. */
export default function PdfExport() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const ids = reportExercises(model, t);
  const [type, setType] = useState<"log" | "ex">("log");
  const [range, setRange] = useState<PdfRange>("all");
  const [ex, setEx] = useState(ids[0] ?? "");
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const f = formatter(language, model.settings.unit);
      const from = rangeStart(range, dayNumber(isoDate()));
      const name =
        typeof model.settingsFields.displayName === "string"
          ? model.settingsFields.displayName
          : "";
      const html = type === "log" ? logHtml(model, f, from, name) : reportHtml(model, f, ex, from);
      const { uri } = await printToFileAsync({ html });
      const exercise =
        type === "ex" ? exerciseName(t, model.exerciseById.get(ex)) || ex : undefined;
      const file = new File(Paths.cache, pdfName(isoDate(), exercise));
      await new File(uri).move(file, { overwrite: true });
      await shareAsync(file.uri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: t("pdf.title"),
      });
    } catch (error) {
      Alert.alert(
        t("pdf.title"),
        t("pdf.failed", { why: error instanceof Error ? error.message : t("pdf.offline") }),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="chevL" size={22} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{t("pdf.title")}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>{t("pdf.kind")}</Text>
        <Segments
          options={[
            ["log", t("pdf.log")],
            ["ex", t("pdf.report")],
          ]}
          value={type}
          onChange={setType}
        />
        <Picker
          title={t("pdf.range")}
          value={range}
          options={pdfRanges.map((r) => [r, t(`pdf.range.${r}`)] as const)}
          onChange={setRange}
        />
        {type === "ex" ? (
          <Picker
            title={t("pdf.exercise")}
            value={ex}
            options={ids.map(
              (id) => [id, exerciseName(t, model.exerciseById.get(id)) || id] as const,
            )}
            onChange={setEx}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void make()}
          style={{
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            justifyContent: "center",
            padding: 14,
            borderRadius: c.radius,
            ...c.btn,
            opacity: busy ? 0.6 : 1,
          }}
        >
          <Icon name="download" size={18} color={c.btnFg} />
          <Text style={{ color: c.btnFg, fontWeight: "700" }}>
            {busy ? t("pdf.making") : t("pdf.make")}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
