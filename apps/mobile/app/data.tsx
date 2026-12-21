import {
  backupCounts,
  backupOf,
  parseBackup,
  restoreOf,
  wipeOf,
  workoutsCsv,
  type Backup,
} from "@trainio/core/backup";
import { collectionCount } from "@trainio/core/i18n";
import { isoDate } from "@trainio/core/dates";
import type { IconName } from "@trainio/core/icons";
import { lastImport, undoImportOf } from "@trainio/core/imports";
import { seedDocs } from "@trainio/core/legacy";
import { feature } from "@trainio/core/settings";
import { File, Paths } from "expo-file-system";
import { router } from "expo-router";
import { shareAsync } from "expo-sharing";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { workoutDraft } from "../src/draft.ts";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { Section } from "../src/settings.tsx";
import { applyChanges, saveSettings, store, useModel } from "../src/store.ts";
import { usePalette, type Palette } from "../src/theme.ts";

/** A file in the cache, handed to the system share sheet (save to files, send, …). */
async function share(name: string, text: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(text);
  await shareAsync(file.uri, { mimeType, dialogTitle: name });
}

async function exportCsv() {
  const { sets, text } = workoutsCsv(store.docs(), {
    workout: t("data.workout"),
    exercise: t("data.exercise"),
  });
  if (!sets) return Alert.alert(t("data.noWorkouts"));
  return share(`trainio-workouts-${isoDate()}.csv`, text, "text/csv");
}

const backup = () =>
  share(`trainio-backup-${isoDate()}.json`, backupOf(store.docs(), Date.now()), "application/json");

function confirmRestore(parsed: Backup, replace: boolean) {
  const when = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString(language) : "?";
  const counts = backupCounts(parsed)
    .map(([c, n]) => collectionCount(t, c, n))
    .join(", ");
  Alert.alert(t("data.restoreSure"), t("data.restoreText", { when, counts }), [
    { text: t("dialog.cancel"), style: "cancel" },
    {
      text: t("data.restoreOk"),
      style: replace ? "destructive" : "default",
      onPress: async () => {
        const { puts, removes } = restoreOf(store.docs(), parsed, replace);
        await applyChanges(puts, removes);
        Alert.alert(t("data.restored"));
      },
    },
  ]);
}

async function restore() {
  const picked = await File.pickFileAsync({ mimeTypes: ["application/json", "text/plain"] });
  if (picked.canceled) return;
  const parsed = parseBackup(await picked.result.text());
  if (parsed === "json") return Alert.alert(t("data.notJson"));
  if (parsed === "foreign") return Alert.alert(t("data.notBackup"));
  return Alert.alert(t("data.restoreTitle"), `${t("data.mergeSub")}\n\n${t("data.replaceSub")}`, [
    { text: t("dialog.cancel"), style: "cancel" },
    { text: t("data.merge"), onPress: () => confirmRestore(parsed, false) },
    { text: t("data.replace"), style: "destructive", onPress: () => confirmRestore(parsed, true) },
  ]);
}

function undoImport() {
  const last = lastImport(store.docs());
  if (!last) return;
  const when = new Date(last.importedAt).toLocaleString(language);
  Alert.alert(
    t("imp.undoTitle"),
    last.weight
      ? last.overwritten.length
        ? t("imp.undoWeightOver", {
            count: last.progress.length,
            over: last.overwritten.length,
            when,
          })
        : t("imp.undoWeight", { count: last.progress.length, when })
      : t("imp.undoArrow", {
          workouts: last.workouts.length,
          exercises: last.exercises.length,
          progress: last.progress.length,
          when,
        }),
    [
      { text: t("dialog.cancel"), style: "cancel" },
      {
        text: t("imp.undoOk"),
        style: "destructive",
        onPress: async () => {
          const { puts, removes } = undoImportOf(last, Date.now());
          await applyChanges(puts, removes);
          Alert.alert(t("imp.undone"));
        },
      },
    ],
  );
}

async function deleteAll() {
  const { removes, settings } = wipeOf(store.docs());
  workoutDraft.set(null);
  await Promise.all(removes.map((id) => store.remove({ id })));
  await store.merge(seedDocs(Date.now()));
  await saveSettings(settings);
  router.navigate("/");
  Alert.alert(t("data.deleted"));
}

/** A file job that reports when the device cannot share or read files. */
const run = (job: () => Promise<unknown>) => () =>
  void job().catch(() => Alert.alert(t("share.impossible")));

function Item({
  icon,
  title,
  sub,
  danger = false,
  onPress,
  c,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  danger?: boolean;
  onPress: () => void;
  c: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderTopColor: c.border,
        borderTopWidth: 1,
        marginTop: -1,
      }}
    >
      <Icon name={icon} size={20} color={danger ? c.danger : c.textDim} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? c.danger : c.text, fontSize: 15, fontWeight: "600" }}>
          {title}
        </Text>
        {sub ? <Text style={{ color: c.textDim, fontSize: 12.5, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      <Icon name="chevR" size={18} color={c.textFaint} />
    </Pressable>
  );
}

/** Daten: export, backup and restore, undo the last import, delete everything. */
export default function Data() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [wiping, setWiping] = useState(false);
  const [word, setWord] = useState("");
  const last = lastImport(store.docs());
  const confirmed = word.trim().toUpperCase() === t("data.deleteWord");
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 18, padding: 16, paddingTop: insets.top + 8 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, justifyContent: "center" }}
        >
          <Icon name="chevL" size={22} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 28, fontWeight: "700" }}>{t("more.g.data")}</Text>
      </View>
      <Section head={t("data.import")}>
        {feature(model.settingsFields, "f_arrow") ? (
          <Item
            icon="upload"
            title={t("data.arrow")}
            sub={t("data.arrowSub")}
            onPress={() => router.push("/arrow-import")}
            c={c}
          />
        ) : null}
        {last ? (
          <Item
            icon="undo"
            title={t("imp.undo")}
            sub={
              last.weight
                ? t("imp.undoWeights", { count: last.progress.length + last.overwritten.length })
                : t("imp.undoWorkouts", { count: last.workouts.length })
            }
            onPress={undoImport}
            c={c}
          />
        ) : null}
        <Item
          icon="scale"
          title={t("data.weight")}
          sub={t("data.weightSub")}
          onPress={() => router.push("/weight-import")}
          c={c}
        />
      </Section>
      <Section head={t("data.export")}>
        <Item
          icon="file"
          title={t("data.pdf")}
          sub={t("data.pdfSub")}
          onPress={() => router.push("/pdf-export")}
          c={c}
        />
        <Item
          icon="file"
          title={t("data.csv")}
          sub={t("data.csvSub")}
          onPress={run(exportCsv)}
          c={c}
        />
        <Item
          icon="download"
          title={t("data.backup")}
          sub={t("data.backupSub")}
          onPress={run(backup)}
          c={c}
        />
        <Item
          icon="upload"
          title={t("data.restore")}
          sub={t("data.restoreSub")}
          onPress={run(restore)}
          c={c}
        />
      </Section>
      <Section head="">
        <Item
          icon="trash"
          title={t("data.delete")}
          sub={t("data.deleteSub")}
          danger
          onPress={() =>
            Alert.alert(t("data.deleteTitle"), t("data.deleteText"), [
              { text: t("dialog.cancel"), style: "cancel" },
              { text: t("data.deleteNext"), style: "destructive", onPress: () => setWiping(true) },
            ])
          }
          c={c}
        />
        {wiping ? (
          <View style={{ padding: 14, gap: 10 }}>
            <Text style={{ color: c.text, fontWeight: "700" }}>{t("data.deleteLast")}</Text>
            <Text style={{ color: c.textDim }}>{t("data.deleteLastText")}</Text>
            <Text style={{ color: c.textDim, fontSize: 12 }}>
              {t("dialog.typeToConfirm", { text: t("data.deleteWord") })}
            </Text>
            <TextInput
              value={word}
              onChangeText={setWord}
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                color: c.text,
                backgroundColor: c.surface2,
                borderRadius: c.radius,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setWiping(false);
                  setWord("");
                }}
                style={{ flex: 1, alignItems: "center", padding: 12 }}
              >
                <Text style={{ color: c.text, fontWeight: "600" }}>{t("dialog.cancel")}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={!confirmed}
                onPress={run(deleteAll)}
                style={{
                  flex: 1,
                  alignItems: "center",
                  padding: 12,
                  borderRadius: c.radius,
                  backgroundColor: c.danger,
                  opacity: confirmed ? 1 : 0.4,
                }}
              >
                <Text style={{ color: "#ffffff", fontWeight: "700" }}>{t("data.deleteOk")}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </Section>
    </ScrollView>
  );
}
