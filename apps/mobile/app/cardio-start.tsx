import { exerciseName } from "@trainio/core/i18n";
import { dayNumber, isoDate } from "@trainio/core/dates";
import { addExercises, autoSelect, startDraft } from "@trainio/core/draft";
import { kindOf, type Exercise } from "@trainio/core/exercises";
import { recentBodyWeight, type Model } from "@trainio/core/model";
import { contextOf } from "@trainio/core/save";
import { newId } from "@trainio/core/store";
import { router, useLocalSearchParams } from "expo-router";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { workoutDraft } from "../src/draft.ts";
import { hiitRequest } from "../src/hiit.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

/** Adds the cardio exercise to the running workout, else starts one with it; asks for intervals. */
function start(model: Model, exercise: Exercise, intervals: boolean) {
  const ctx = contextOf(model, Date.now(), newId);
  const draft = workoutDraft.get();
  const next = draft
    ? autoSelect(
        Object.assign({}, addExercises(draft, ctx, [exercise]), { open: draft.entries.length }),
      )
    : addExercises(
        startDraft(
          { name: exerciseName(t, exercise) },
          ctx,
          recentBodyWeight(model, dayNumber(isoDate())),
        ),
        ctx,
        [exercise],
      );
  workoutDraft.set(next);
  const uid = next.entries.at(-1)?.uid ?? null;
  if (intervals && uid) hiitRequest.set(uid);
  router.navigate("/training");
}

/** Cardio starten: the cardio exercises, the ones used lately first. */
export default function CardioStart() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const { hiit } = useLocalSearchParams<{ hiit?: string }>();
  const uses = new Map<string, { count: number; day: number }>();
  for (const row of model.index.rows)
    for (const id of Object.keys(row.cardioBy))
      uses.set(id, { count: (uses.get(id)?.count ?? 0) + 1, day: row.day });
  const use = (id: string) => uses.get(id) ?? { count: 0, day: 0 };
  const list = model.exercises
    .filter((e) => kindOf(e) === "cardio")
    .toSorted(
      (a, b) =>
        use(b.id).day - use(a.id).day ||
        use(b.id).count - use(a.id).count ||
        exerciseName(t, a).localeCompare(exerciseName(t, b), language),
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="x" size={22} color={c.text} />
        </Pressable>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>
          {t(workoutDraft.get() ? "wo.addCardio" : "cd.start")}
        </Text>
      </View>
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 16, gap: 6, paddingBottom: insets.bottom + 24 }}
        renderItem={({ item: e }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => start(model, e, hiit === "1")}
            style={{ ...c.card, padding: 14, flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            <Icon name="heart" size={18} color={uses.has(e.id) ? c.accentText : c.textDim} />
            <Text style={{ color: c.text, fontWeight: "600", flex: 1 }}>{exerciseName(t, e)}</Text>
            <Icon name="chevR" size={18} color={c.textFaint} />
          </Pressable>
        )}
      />
    </View>
  );
}
