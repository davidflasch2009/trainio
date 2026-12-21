import { dayNumber, isoDate } from "@trainio/core/dates";
import { exerciseChartOptions, exerciseSeries, exerciseTiles } from "@trainio/core/exercise-detail";
import { keyOf } from "@trainio/core/docs";
import type { Exercise } from "@trainio/core/exercises";
import { formatter } from "@trainio/core/format";
import {
  exerciseName,
  exerciseTip,
  categoryLabel,
  equipmentLabel,
  muscleLabel,
} from "@trainio/core/i18n";
import { modelOf } from "@trainio/core/model";
import { withoutExercise } from "@trainio/core/templates";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMinute } from "../../src/draft.ts";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { rawDoc, store, useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";
import { withUndo } from "../../src/undo.tsx";
import { LineChart } from "../../src/charts.tsx";
import { Segments } from "../../src/choices.tsx";

function Chart({ series }: { series: ReturnType<typeof exerciseSeries> }) {
  const c = usePalette();
  if (!series) return <Text style={{ color: c.textDim, padding: 16 }}>{t("chart.noData")}</Text>;
  return <LineChart series={[{ label: series.label, points: series.data, dots: true }]} />;
}

/** Deleting an exercise also takes it out of every workout; undo brings both back. */
function remove(exercise: Exercise) {
  const id = exercise.id;
  const model = modelOf(store.docs());
  const templates = model.templates.filter((tpl) => tpl.exercises.some((x) => x.exerciseId === id));
  router.back();
  withUndo(
    t("exercise.deleted", { name: exerciseName(t, exercise) }),
    [keyOf("exercises", id), ...templates.map((tpl) => keyOf("templates", tpl.id))],
    () => {
      for (const tpl of templates)
        void store.put(
          withoutExercise(rawDoc("templates", tpl.id) ?? {}, id),
          keyOf("templates", tpl.id),
        );
      void store.remove({ id: keyOf("exercises", id) });
    },
  );
}

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = usePalette(),
    model = useModel();
  const insets = useSafeAreaInsets();
  const today = dayNumber(isoDate(new Date(useMinute())));
  const [selected, setSelected] = useState("");
  const exercise = model.exerciseById.get(id);
  if (!exercise)
    return <Stack.Screen options={{ headerShown: true, title: t("exercise.unknown") }} />;
  const f = formatter(language, model.settings.unit);
  const options = exerciseChartOptions(exercise, t);
  const key = options.find(([k]) => k === selected)?.[0] ?? options[0]?.[0] ?? "";
  const tiles = exerciseTiles(model, exercise, today, f, t);
  const card = {
    backgroundColor: c.surface,
    borderRadius: c.radius,
    borderWidth: 1,
    borderColor: c.border,
    padding: 14,
    gap: 6,
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 16 + insets.bottom, gap: 12 }}>
      <Stack.Screen options={{ headerShown: true, title: exerciseName(t, exercise) }} />
      <View style={card}>
        <Text style={{ color: c.text, fontWeight: "700" }}>
          {categoryLabel(t, exercise.category)} · {equipmentLabel(t, exercise.equipment)}
        </Text>
        <Text style={{ color: c.textDim }}>
          {exercise.muscleGroups.map((m) => muscleLabel(t, m)).join(", ") || t("detail.noMuscles")}
        </Text>
      </View>
      {exercise.myNote && (
        <View style={card}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("pin.mine")}</Text>
          <Text style={{ color: c.text }}>{exercise.myNote}</Text>
        </View>
      )}
      {exerciseTip(t, exercise) ? (
        <View style={card}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("detail.tip")}</Text>
          <Text style={{ color: c.text }}>{exerciseTip(t, exercise)}</Text>
        </View>
      ) : null}
      {tiles.length ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tiles.map((tile) => (
              <View key={tile.label} style={[card, { flexGrow: 1, flexBasis: "46%" }]}>
                <Text style={{ color: c.textDim, fontSize: 13 }}>{tile.label}</Text>
                <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{tile.value}</Text>
                {tile.hint ? (
                  <Text style={{ color: c.textDim, fontSize: 12 }}>{tile.hint}</Text>
                ) : null}
              </View>
            ))}
          </View>
          <View style={card}>
            {options.length > 1 && (
              <Segments value={key} options={options} onChange={setSelected} />
            )}
            <Chart series={exerciseSeries(model, exercise, key, f, t)} />
          </View>
        </>
      ) : (
        <View style={card}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("detail.emptyTitle")}</Text>
          <Text style={{ color: c.textDim }}>{t("detail.emptyText")}</Text>
        </View>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(
          [
            [
              "edit",
              t("detail.edit"),
              c.text,
              () => router.push({ pathname: "/exercise-form", params: { id } }),
            ],
            ["trash", t("detail.delete"), c.danger, () => remove(exercise)],
          ] as const
        ).map(([icon, label, color, onPress]) => (
          <Pressable
            key={icon}
            accessibilityRole="button"
            onPress={onPress}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 44,
              borderRadius: c.radius,
              backgroundColor: c.surface2,
            }}
          >
            <Icon name={icon} size={18} color={color} />
            <Text style={{ color, fontWeight: "700" }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
