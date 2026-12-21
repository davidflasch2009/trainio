import { keyOf } from "@trainio/core/docs";
import {
  cardioOf,
  categories,
  equipments,
  exerciseForm,
  formExercise,
  isUnilateral,
  kindOf,
  muscles,
  savedExercise,
  type ExerciseForm as Form,
} from "@trainio/core/exercises";
import { categoryLabel, equipmentLabel, exerciseName, muscleLabel } from "@trainio/core/i18n";
import { newId } from "@trainio/core/store";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Picker, Segments } from "../src/choices.tsx";
import { EditorHead } from "../src/editor-head.tsx";
import { t } from "../src/i18n.ts";
import { store, useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

const units = [
  ["kg", "form.unit.kg"],
  ["reps", "form.unit.reps"],
  ["sec", "form.unit.sec"],
  ["cardio", "form.unit.cardio"],
] as const;
const modes = [
  ["dist", "form.mode.dist"],
  ["level", "form.mode.level"],
  ["time", "form.mode.time"],
] as const;

/** Neue Übung / Übung bearbeiten: a custom exercise, or the user's version of a built-in one. */
export default function ExerciseFormScreen() {
  const params = useLocalSearchParams<{ id?: string; name?: string }>();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const exercise = (params.id && model.exerciseById.get(params.id)) || null;
  const [d, setD] = useState(() => exerciseForm(exercise, params.name ?? ""));
  const set = (patch: Partial<Form>) => setD({ ...d, ...patch });
  const shown = formExercise(d, exercise);
  const kind = kindOf(shown);
  const save = () => {
    const result = savedExercise(
      d,
      exercise,
      exercise ? model.exerciseFields.get(exercise.id) : undefined,
      model.exercises,
      Date.now(),
    );
    if (result.problem === "needName") return Alert.alert(t("form.needName"));
    if (result.problem === "exists")
      return Alert.alert(t("form.exists", { name: exerciseName(t, result.dup) }));
    const id = exercise?.id ?? newId();
    void store.put(result.fields, keyOf("exercises", id));
    if (exercise) router.back();
    else router.replace({ pathname: "/exercise/[id]", params: { id } });
    return undefined;
  };
  const input = {
    color: c.text,
    fontSize: 16,
    backgroundColor: c.surface2,
    borderRadius: 10 * c.rs,
    paddingHorizontal: 12,
    paddingVertical: 10,
  } as const;
  const field = (label: string, control: ReactNode) => (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      {control}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead
        title={exercise ? t("form.editTitle") : t("form.newTitle")}
        save={t("dialog.save")}
        onSave={save}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
      >
        {field(
          t("form.name"),
          <TextInput
            style={input}
            value={d.name}
            placeholder={t("form.namePlaceholder")}
            placeholderTextColor={c.textFaint}
            autoCorrect={false}
            onChangeText={(name) => set({ name })}
          />,
        )}
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}>
            {field(
              t("form.category"),
              <Picker
                value={d.category}
                options={categories.map((k) => [k, categoryLabel(t, k)] as const)}
                onChange={(category) => set({ category })}
              />,
            )}
          </View>
          <View style={{ flex: 1 }}>
            {field(
              t("form.equipment"),
              <Picker
                value={d.equipment}
                options={equipments.map((k) => [k, equipmentLabel(t, k)] as const)}
                onChange={(equipment) => set({ equipment })}
              />,
            )}
          </View>
        </View>
        {field(
          t("form.recording"),
          <Segments
            value={kind}
            options={units.map(([k, l]) => [k, t(l)] as const)}
            onChange={(k) =>
              set({
                defaultUnit: k,
                category:
                  k === "cardio"
                    ? "Cardio"
                    : d.category === "Cardio" && kind === "cardio"
                      ? "Full Body"
                      : d.category,
              })
            }
          />,
        )}
        {kind === "cardio"
          ? field(
              t("form.cardioFields"),
              <Segments
                value={cardioOf(shown).mode}
                options={modes.map(([k, l]) => [k, t(l)] as const)}
                onChange={(cardioMode) => set({ cardioMode })}
              />,
            )
          : null}
        <View
          style={{ ...c.card, flexDirection: "row", alignItems: "center", padding: 14, gap: 10 }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: "600" }}>
              {t("form.unilateral")}
            </Text>
            <Text style={{ color: c.textDim, fontSize: 12.5, marginTop: 2 }}>
              {t("form.unilateralInfo")}
            </Text>
          </View>
          <Switch
            value={isUnilateral(shown)}
            accessibilityLabel={t("form.unilateralShort")}
            onValueChange={(unilateral) => set({ unilateral })}
            trackColor={{ true: c.accent, false: c.surface3 }}
            thumbColor={isUnilateral(shown) ? c.accentInk : c.surface}
          />
        </View>
        {field(
          t("form.muscles"),
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {muscles.map((m) => {
              const on = d.muscleGroups.includes(m);
              return (
                <Pressable
                  key={m}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() =>
                    set({
                      muscleGroups: on
                        ? d.muscleGroups.filter((x) => x !== m)
                        : [...d.muscleGroups, m],
                    })
                  }
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: on ? c.accent : c.border,
                    backgroundColor: on ? c.accentSoft : "transparent",
                  }}
                >
                  <Text style={{ color: on ? c.accentText : c.textDim, fontWeight: "600" }}>
                    {muscleLabel(t, m)}
                  </Text>
                </Pressable>
              );
            })}
          </View>,
        )}
        {field(
          t("form.tip"),
          <TextInput
            style={[input, { minHeight: 88, textAlignVertical: "top" }]}
            multiline
            value={d.notes}
            placeholder={t("form.tipPlaceholder")}
            placeholderTextColor={c.textFaint}
            onChangeText={(notes) => set({ notes })}
          />,
        )}
        {field(
          t("form.aliases"),
          <TextInput
            style={input}
            value={d.aliases}
            placeholder={t("form.aliasesPlaceholder")}
            placeholderTextColor={c.textFaint}
            autoCorrect={false}
            onChangeText={(aliases) => set({ aliases })}
          />,
        )}
      </ScrollView>
    </View>
  );
}
