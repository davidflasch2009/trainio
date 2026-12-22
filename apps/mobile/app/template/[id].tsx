import { formatClock } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { exerciseName, categoryLabel } from "@trainio/core/i18n";
import { kindOf } from "@trainio/core/exercises";
import { newId } from "@trainio/core/store";
import {
  rowUni,
  templateFields,
  templateMinutes,
  templateRow,
  templateSets,
  type TemplateExercise,
} from "@trainio/core/templates";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Picker } from "../../src/choices.tsx";
import { ExercisePicker } from "../../src/exercise-picker.tsx";
import { t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { store, useModel } from "../../src/store.ts";
import { usePalette, type Palette } from "../../src/theme.ts";

type Row = TemplateExercise & { uid: string };
const restChoices = [30, 45, 60, 90, 120, 150, 180, 240, 300];

function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
  c,
}: {
  icon: "chevU" | "x" | "minus" | "plus";
  label: string;
  onPress: () => void;
  disabled?: boolean;
  c: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        minWidth: 40,
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.3 : 1,
      }}
    >
      <Icon name={icon} size={20} color={c.textDim} />
    </Pressable>
  );
}

/** Neues Workout / Workout bearbeiten: name, exercises with sets, reps, rest and notes. */
export default function TemplateEditor() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const { id } = useLocalSearchParams<{ id: string }>();
  const template = model.templateById.get(id) ?? null;
  const [name, setName] = useState(template?.name ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    (template?.exercises ?? []).map((x) => Object.assign({ uid: newId() }, x)),
  );
  const [picking, setPicking] = useState(false);
  const exercise = (x: string) => model.exerciseById.get(x);
  const isCardio = (x: string) => kindOf(exercise(x)) === "cardio";
  const { defaultRestSec } = model.settings;
  const asTemplate = { id: "", name, createdAt: 0, exercises: rows };
  const update = (index: number, patch: Partial<Row>) =>
    setRows((r) => r.map((x, i) => (i === index ? Object.assign({}, x, patch) : x)));
  const move = (index: number) =>
    setRows((r) => {
      const next = [...r];
      const [x] = next.splice(index, 1);
      if (x) next.splice(index - 1, 0, x);
      return next;
    });
  const save = () => {
    const result = templateFields(
      name,
      rows,
      exercise,
      defaultRestSec,
      template?.createdAt ?? 0,
      Date.now(),
    );
    if ("error" in result) return Alert.alert(t(result.error));
    void store.put(result.fields, keyOf("templates", template?.id ?? newId()));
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
  const label = { color: c.textDim, fontSize: 12, fontWeight: "600" } as const;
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
          {t(template ? "tpl.editTitle" : "tpl.newTitle")}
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
        <Text style={label}>{t("tpl.name")}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t("tpl.namePlaceholder")}
          placeholderTextColor={c.textFaint}
          style={input}
        />
        <Text style={{ color: c.textDim }}>
          {rows.length
            ? t("tpl.summary", {
                exercises: t("share.exercises", { count: rows.length }),
                sets: t("sets.count", { count: templateSets(asTemplate, isCardio) }),
                minutes: templateMinutes(asTemplate, isCardio, defaultRestSec),
              })
            : t("tpl.empty")}
        </Text>
        {rows.map((x, xi) => {
          const cardio = isCardio(x.exerciseId);
          const uni = rowUni(x, exercise(x.exerciseId));
          const rest = x.restSec || defaultRestSec;
          return (
            <View key={x.uid} style={{ ...c.card, padding: 12, gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: c.text, fontWeight: "700", fontSize: 16, flex: 1 }}
                >
                  {exerciseName(t, exercise(x.exerciseId)) || x.exerciseId}
                </Text>
                {cardio ? (
                  <Text style={{ color: c.textDim, fontSize: 12 }}>
                    {categoryLabel(t, "Cardio")}
                  </Text>
                ) : (
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: uni }}
                    accessibilityLabel={t("tpl.uniTitle")}
                    onPress={() => update(xi, { uni: !uni })}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      borderRadius: 999,
                      paddingHorizontal: 10,
                      minHeight: 32,
                      borderWidth: 1,
                      borderColor: uni ? c.accent : c.border,
                      backgroundColor: uni ? c.accentSoft : "transparent",
                    }}
                  >
                    <Icon name="swap" size={14} color={uni ? c.accentText : c.textDim} />
                    <Text style={{ color: uni ? c.accentText : c.textDim, fontSize: 12 }}>L/R</Text>
                  </Pressable>
                )}
                <IconButton
                  icon="chevU"
                  label={t("tpl.up")}
                  disabled={xi === 0}
                  onPress={() => move(xi)}
                  c={c}
                />
                <IconButton
                  icon="x"
                  label={t("tpl.remove")}
                  onPress={() => setRows(rows.filter((_, i) => i !== xi))}
                  c={c}
                />
              </View>
              {cardio ? (
                <View style={{ gap: 4 }}>
                  <Text style={label}>{t("tpl.targetMinutes")}</Text>
                  <TextInput
                    value={x.reps}
                    keyboardType="number-pad"
                    placeholder={t("tpl.targetPlaceholder")}
                    placeholderTextColor={c.textFaint}
                    onChangeText={(reps) => update(xi, { reps })}
                    style={input}
                  />
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ gap: 4 }}>
                    <Text style={label}>{t("tpl.sets")}</Text>
                    <View
                      style={{
                        minHeight: 44,
                        flexDirection: "row",
                        alignItems: "center",
                        backgroundColor: c.surface2,
                        borderRadius: c.radius,
                      }}
                    >
                      <IconButton
                        icon="minus"
                        label={t("tpl.fewer")}
                        onPress={() => update(xi, { sets: Math.min(20, Math.max(1, x.sets - 1)) })}
                        c={c}
                      />
                      <Text
                        style={{ color: c.text, fontSize: 16, minWidth: 22, textAlign: "center" }}
                      >
                        {x.sets}
                      </Text>
                      <IconButton
                        icon="plus"
                        label={t("tpl.more")}
                        onPress={() => update(xi, { sets: Math.min(20, Math.max(1, x.sets + 1)) })}
                        c={c}
                      />
                    </View>
                  </View>
                  <View style={{ gap: 4, flex: 1 }}>
                    <Text style={label} numberOfLines={1}>
                      {`${t(kindOf(exercise(x.exerciseId)) === "sec" ? "tpl.seconds" : "tpl.reps")}${uni ? t("tpl.perSide") : ""}`}
                    </Text>
                    <TextInput
                      value={x.reps}
                      placeholder="8-12"
                      placeholderTextColor={c.textFaint}
                      onChangeText={(reps) => update(xi, { reps })}
                      style={{ ...input, minHeight: 44 }}
                    />
                  </View>
                  <View style={{ gap: 4 }}>
                    <Text style={label}>{t("tpl.rest")}</Text>
                    <Picker
                      value={rest}
                      options={[...new Set([...restChoices, rest])]
                        .toSorted((p, q) => p - q)
                        .map((v) => [v, formatClock(v)] as const)}
                      onChange={(restSec) => update(xi, { restSec })}
                    />
                  </View>
                </View>
              )}
              <TextInput
                value={x.notes}
                placeholder={t("tpl.notes")}
                placeholderTextColor={c.textFaint}
                onChangeText={(notes) => update(xi, { notes })}
                style={{ ...input, fontSize: 14 }}
              />
            </View>
          );
        })}
        <Pressable
          accessibilityRole="button"
          onPress={() => setPicking(true)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            borderRadius: c.radius,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface,
            paddingVertical: 14,
          }}
        >
          <Icon name="plus" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: "600" }}>{t("tpl.addExercises")}</Text>
        </Pressable>
      </ScrollView>
      {picking ? (
        <ExercisePicker
          title={t("tpl.addExercises")}
          onClose={() => setPicking(false)}
          onDone={(ids) => {
            setPicking(false);
            setRows((r) => [
              ...r,
              ...ids.map((x) =>
                Object.assign(templateRow(exercise(x), model.settings), {
                  uid: newId(),
                  exerciseId: x,
                }),
              ),
            ]);
          }}
        />
      ) : null}
    </View>
  );
}
