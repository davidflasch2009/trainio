import { exerciseName } from "@trainio/core/i18n";
import { kindOf } from "@trainio/core/exercises";
import { formatter } from "@trainio/core/format";
import {
  best1rm,
  bestForReps,
  goalFromForm,
  goalState,
  goalSuggestion,
  goalsOf,
  goalsWith,
  type Goal,
} from "@trainio/core/goals";
import { isObject } from "@trainio/core/json";
import type { Model } from "@trainio/core/model";
import { newId } from "@trainio/core/store";
import { parseNumber, toUnit } from "@trainio/core/units";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Segments } from "../../src/choices.tsx";
import { ExercisePicker } from "../../src/exercise-picker.tsx";
import { language, t } from "../../src/i18n.ts";
import { saveSettings, useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";

const comma = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

/** Saves the goal; false with a message when the form is not complete. */
function saveGoal(
  model: Model,
  exerciseId: string,
  old: Goal | null,
  form: { type: Goal["type"]; weight: string; reps: string },
) {
  const stored = Array.isArray(model.settingsFields.goals) ? model.settingsFields.goals : [];
  const previous = old ? stored.find((g) => isObject(g) && g.id === old.id) : undefined;
  const result = goalFromForm(form, {
    id: old?.id ?? newId().slice(0, 8),
    exerciseId,
    old: previous !== undefined && isObject(previous) ? previous : null,
    unit: model.settings.unit,
    now: Date.now(),
    reached: (goal) => goalState(goal, model.index, model.workouts).reached,
  });
  if ("error" in result) {
    Alert.alert(t(result.error));
    return false;
  }
  void saveSettings({ goals: goalsWith(model.settingsFields.goals, result.fields) });
  if (result.reachedAt && !old?.reachedAt)
    Alert.alert(
      t("goals.savedReached", { label: exerciseName(t, model.exerciseById.get(exerciseId)) }),
    );
  return true;
}

function Form({ model, exerciseId, old }: { model: Model; exerciseId: string; old: Goal | null }) {
  const c = usePalette();
  const unit = model.settings.unit;
  const f = formatter(language, unit);
  const oneRm = best1rm(model.index, exerciseId);
  const bestAt = (reps: number) =>
    reps > 0 ? bestForReps(model.workouts, exerciseId, reps) : null;
  const suggest = (type: Goal["type"], reps: number) =>
    comma(goalSuggestion(type, reps, bestAt(reps), oneRm, unit));
  const reps0 = old?.type === "wr" ? old.reps : 8;
  const [type, setType] = useState<Goal["type"]>(old?.type ?? "wr");
  const [reps, setReps] = useState(String(reps0));
  const [weight, setWeight] = useState(() =>
    old ? comma(Math.round(toUnit(old.kg, unit) * 100) / 100) : suggest("wr", reps0),
  );
  const n = Math.round(parseNumber(reps) ?? 0);
  const b = bestAt(n);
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
    <>
      <Header
        title={t(old ? "goals.editTitle" : "goals.newTitle")}
        onSave={() => {
          if (saveGoal(model, exerciseId, old, { type, weight, reps })) router.back();
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        <Text style={{ color: c.text, fontWeight: "700", fontSize: 17 }}>
          {exerciseName(t, model.exerciseById.get(exerciseId))}
        </Text>
        <Segments
          options={[
            ["wr", t("goals.typeWr")],
            ["e1rm", t("goals.typeE1rm")],
          ]}
          value={type}
          onChange={(k) => {
            if (k === type) return;
            setType(k);
            setWeight(suggest(k, k === "wr" ? n || 8 : 0));
          }}
        />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {type === "wr" ? (
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={label}>{t("goals.repsLabel")}</Text>
              <TextInput
                value={reps}
                onChangeText={setReps}
                keyboardType="number-pad"
                style={input}
              />
            </View>
          ) : null}
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={label}>
              {t(type === "wr" ? "goals.weightLabel" : "goals.e1rmLabel", { unit })}
            </Text>
            <TextInput
              value={weight}
              onChangeText={setWeight}
              keyboardType="decimal-pad"
              style={input}
            />
          </View>
        </View>
        <Text style={{ color: c.textDim, fontSize: 12 }}>
          {type === "wr"
            ? `${b ? t("goals.hintBest", { reps: n, set: `${f.weight(b.weight)} × ${b.reps}` }) : t("goals.hintNone", { reps: n || "…" })} ${t("goals.repsInfo")}`
            : t("goals.hintE1rm", {
                formula: t(`st.formula.${model.settings.e1rmFormula}`),
                now: oneRm
                  ? t("goals.e1rmNow", { weight: f.weight(oneRm, 1) })
                  : t("goals.e1rmNone"),
              })}
        </Text>
      </ScrollView>
    </>
  );
}

function Header({ title, onSave }: { title: string; onSave?: () => void }) {
  const c = usePalette();
  return (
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
        {title}
      </Text>
      {onSave ? (
        <Pressable
          accessibilityRole="button"
          onPress={onSave}
          style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
        >
          <Text style={{ color: c.accentText, fontSize: 16, fontWeight: "700" }}>
            {t("dialog.save")}
          </Text>
        </Pressable>
      ) : (
        <View style={{ width: 60 }} />
      )}
    </View>
  );
}

/** Neues Ziel / Ziel ändern; a new goal picks its weighted exercise first. */
export default function GoalEditor() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const { id } = useLocalSearchParams<{ id: string }>();
  const old = goalsOf(model.settingsFields).find((g) => g.id === id) ?? null;
  const [exerciseId, setExerciseId] = useState(old?.exerciseId ?? null);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      {exerciseId ? (
        <Form model={model} exerciseId={exerciseId} old={old} />
      ) : (
        <>
          <Header title={t("goals.newTitle")} />
          <ExercisePicker
            title={t("goals.pickTitle")}
            single
            onClose={() => router.back()}
            onDone={(ids) => {
              const picked = ids[0];
              if (!picked) return;
              if (kindOf(model.exerciseById.get(picked)) !== "kg") {
                Alert.alert(t("goals.onlyKg"));
                return;
              }
              setExerciseId(picked);
            }}
          />
        </>
      )}
    </View>
  );
}
