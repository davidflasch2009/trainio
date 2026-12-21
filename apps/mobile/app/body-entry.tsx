import { bodyForm, measures, photoPut, savedBodyEntry, type BodyForm } from "@trainio/core/body";
import { isoDate } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { formatter } from "@trainio/core/format";
import { feature } from "@trainio/core/settings";
import { newId } from "@trainio/core/store";
import { toUnit } from "@trainio/core/units";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EditorHead } from "../src/editor-head.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { pickPhoto } from "../src/photo.ts";
import { store, useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";
import { withUndo } from "../src/undo.tsx";

/** Neuer Eintrag / Eintrag bearbeiten: weight, body fat, measurements and notes of one day. */
export default function BodyEntry() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const unit = model.settings.unit;
  const on = (k: string) => feature(model.settingsFields, k);
  const today = isoDate();
  const entry = model.bodyEntries.find((e) => e.id === id) ?? null;
  const [d, setD] = useState(() =>
    bodyForm(entry, model.bodyWeights.at(-1)?.kg ?? null, unit, today),
  );
  const set = (patch: Partial<BodyForm>) => setD({ ...d, ...patch });
  const [photo, setPhoto] = useState<string | null>(null);
  const existing = entry?.photoId ? model.photos.find((p) => p.id === entry.photoId) : undefined;
  const [photoId] = useState(() => entry?.photoId ?? newId());
  const choose = (camera: boolean) =>
    pickPhoto(camera).then(
      (data) => data && setPhoto(data),
      () => Alert.alert(t("body.photoUnreadable")),
    );
  const save = () => {
    const entryId = entry?.id ?? newId();
    const kept = entry?.photoId ?? (photo ? photoId : null);
    const result = savedBodyEntry(d, unit, today, kept, entry?.createdAt || Date.now());
    if (result.problem === "weightRange") {
      const range = t("body.between", {
        lo: Math.round(toUnit(20, unit)),
        hi: Math.round(toUnit(400, unit)),
        unit,
      });
      return Alert.alert(t("body.weightRange", { range }));
    }
    if (result.problem) return Alert.alert(t(`body.${result.problem}`));
    const key = kept ? keyOf("photos", kept) : "";
    const put = photoPut(
      entryId,
      kept,
      d.date,
      photo,
      store.docs().find((x) => x.id === key)?.data,
      Date.now(),
    );
    if (put) void store.put(put.fields, put.key);
    void store.put(result.fields, keyOf("progress", entryId));
    router.back();
    return undefined;
  };
  const remove = (gone: NonNullable<typeof entry>) => {
    router.back();
    const f = formatter(language, unit);
    withUndo(
      t(gone.photoId ? "body.deletedPhoto" : "body.deleted", {
        date: f.day(gone.date, { day: "numeric", month: "numeric" }),
      }),
      [keyOf("progress", gone.id), ...(gone.photoId ? [keyOf("photos", gone.photoId)] : [])],
      () => {
        void store.remove({ id: keyOf("progress", gone.id) });
        if (gone.photoId) void store.remove({ id: keyOf("photos", gone.photoId) });
      },
    );
  };
  const input = {
    color: c.text,
    backgroundColor: c.surface2,
    borderRadius: c.radius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  } as const;
  const label = { color: c.textDim, fontSize: 12, fontWeight: "600" } as const;
  const field = (title: string, value: string, change: (v: string) => void, ph = "") => (
    <View style={{ flex: 1, gap: 4, minWidth: 140 }}>
      <Text style={label}>{title}</Text>
      <TextInput
        value={value}
        onChangeText={change}
        placeholder={ph}
        placeholderTextColor={c.textFaint}
        keyboardType="decimal-pad"
        style={input}
      />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead
        title={t(entry ? "body.editTitle" : "body.newTitle")}
        save={t("phase.save")}
        onSave={save}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <View style={{ flex: 1, gap: 4, minWidth: 140 }}>
            <Text style={label}>{t("hr.date")}</Text>
            <TextInput
              value={d.date}
              onChangeText={(date) => set({ date })}
              placeholder={today}
              placeholderTextColor={c.textFaint}
              maxLength={10}
              autoCorrect={false}
              style={input}
            />
          </View>
          {field(
            t("body.weightLabel", { unit }),
            d.weight,
            (weight) => set({ weight }),
            t("body.weightPh"),
          )}
          {on("f_bodyFat")
            ? field(t("body.fatLabel"), d.fat, (fat) => set({ fat }), t("body.optional"))
            : null}
        </View>
        {on("f_measures") ? (
          <>
            <Text style={{ color: c.text, fontWeight: "700" }}>{t("body.measuresLabel")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {measures.map((k) => (
                <View key={k} style={{ width: "48%" }}>
                  {field(t(`measure.${k}`), d.sizes[k] ?? "", (v) =>
                    set({ sizes: { ...d.sizes, [k]: v } }),
                  )}
                </View>
              ))}
            </View>
          </>
        ) : null}
        {on("f_photos") ? (
          <>
            <Text style={label}>{t("body.photo")}</Text>
            {(photo ?? existing?.data) ? (
              <Image
                source={{ uri: photo ?? existing?.data }}
                accessibilityLabel={t("body.photo")}
                style={{ width: "100%", aspectRatio: 3 / 4, borderRadius: c.radius }}
                resizeMode="cover"
              />
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              {([true, false] as const).map((camera) => (
                <Pressable
                  key={String(camera)}
                  accessibilityRole="button"
                  onPress={() => void choose(camera)}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    gap: 6,
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 12,
                    borderRadius: c.radius,
                    backgroundColor: c.surface2,
                  }}
                >
                  <Icon name="camera" size={18} color={c.text} />
                  <Text style={{ color: c.text, fontWeight: "600" }}>
                    {t(
                      camera
                        ? "body.photoTake"
                        : existing || photo
                          ? "body.photoReplace"
                          : "body.photoPick",
                    )}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
        <Text style={label}>{t("body.notes")}</Text>
        <TextInput
          value={d.notes}
          onChangeText={(notes) => set({ notes })}
          multiline
          style={[input, { minHeight: 80, textAlignVertical: "top" }]}
        />
        {entry ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => remove(entry)}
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
