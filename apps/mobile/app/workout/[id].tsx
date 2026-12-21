import { entryName, exerciseName } from "@trainio/core/i18n";
import { formatClock } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { cardioOf, kindOf, type Exercise } from "@trainio/core/exercises";
import { formatter, type Format } from "@trainio/core/format";
import { modelOf } from "@trainio/core/model";
import { draftFromWorkout } from "@trainio/core/draft";
import { contextOf, recordsWithout } from "@trainio/core/save";
import { newId } from "@trainio/core/store";
import { repsText, secText, workNumbers, type WorkoutEntry } from "@trainio/core/workouts";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { workoutDraft } from "../../src/draft.ts";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { store, useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";

function Entry({
  entry,
  exercise,
  f,
}: {
  entry: WorkoutEntry;
  exercise: Exercise | undefined;
  f: Format;
}) {
  const c = usePalette();
  const kind = kindOf(exercise);
  const level = kind === "cardio" && exercise ? cardioOf(exercise).level : null;
  const numbers = workNumbers(entry.sets);
  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderRadius: c.radius,
        padding: 14,
        gap: 8,
        borderColor: c.border,
        borderWidth: 1,
      }}
    >
      <Pressable
        disabled={!exercise}
        accessibilityRole={exercise ? "button" : undefined}
        onPress={() =>
          router.push({ pathname: "/exercise/[id]", params: { id: entry.exerciseId } })
        }
      >
        <Text style={{ color: c.text, fontWeight: "700", fontSize: 17 }}>
          {exerciseName(t, exercise) || entryName(t, entry) || t("exercise.unknown")}
        </Text>
      </Pressable>
      {entry.formFix && (
        <Text style={{ color: c.textDim }}>
          {[t("wd.formFix"), entry.formFix.note].filter(Boolean).join(" · ")}
        </Text>
      )}
      {entry.sets.map((s, i) => {
        const values =
          kind === "cardio"
            ? [
                s.durationSec ? formatClock(s.durationSec) : "",
                s.distKm ? `${f.number(s.distKm, 2)} km` : "",
                level && s.level !== undefined ? `${t(`level.${level}`)} ${f.number(s.level)}` : "",
              ]
            : [
                kind === "kg" || s.weightKg ? f.weight(s.weightKg) : "",
                kind === "sec" ? secText(s) : `${repsText(s)} ${t("unit.repsShort")}`,
                s.rpe !== null ? `@${f.number(s.rpe)}` : "",
                s.kind ? t(s.kind === "drop" ? "sx.drop" : "sx.fail") : "",
                s.fix ? t("wd.formFix") : "",
              ];
        return (
          // Stored sets have no id and retain their original order.
          <View
            // oxlint-disable-next-line react/no-array-index-key
            key={i}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              paddingTop: 8,
              borderTopWidth: 1,
              borderColor: c.border,
            }}
          >
            <Text style={{ color: c.textDim }}>
              {s.warmup
                ? t("sx.warmup")
                : `${t(kind === "cardio" ? "wd.section" : "wd.set")} ${numbers[i]}`}
            </Text>
            <Text style={{ color: s.done ? c.text : c.textDim, flexShrink: 1, textAlign: "right" }}>
              {[...values, s.done ? "" : t("wd.open")].filter(Boolean).join(" · ") || "–"}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export default function WorkoutDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const workout = model.workouts.find((w) => w.id === id);
  const row = model.index.rows.find((r) => r.id === id);
  if (!workout || !row)
    return <Stack.Screen options={{ headerShown: true, title: t("wd.notFound") }} />;
  const f = formatter(language, model.settings.unit);
  const name = workout.name || t("sum.untitled");
  const date = f.day(workout.date, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const notes = model.workoutFields.get(id)?.notes;
  const load = (mode: "edit" | "repeat") => {
    const fields = model.workoutFields.get(id);
    if (!fields) return;
    if (workoutDraft.get()) {
      Alert.alert(t("wo.finishFirst"));
      return;
    }
    workoutDraft.set(draftFromWorkout(id, fields, mode, contextOf(model, Date.now(), newId)));
    router.navigate("/training");
  };
  const confirmDelete = () =>
    Alert.alert(t("wd.delete"), `${name} · ${date}`, [
      { text: t("dialog.cancel"), style: "cancel" },
      {
        text: t("wd.delete"),
        style: "destructive",
        onPress: async () => {
          const current = modelOf(store.docs());
          if (current.workoutFields.has(id)) {
            const { puts, removes } = recordsWithout(current, id, Date.now());
            await Promise.all([
              store.remove({ id: keyOf("workouts", id) }),
              ...puts.map((r) => store.put(r.fields, keyOf("prs", r.id))),
              ...removes.map((r) => store.remove({ id: keyOf("prs", r) })),
            ]);
          }
          router.back();
        },
      },
    ]);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 16 + insets.bottom, gap: 12 }}>
      <Stack.Screen options={{ headerShown: true, title: name }} />
      <Text style={{ color: c.text, fontWeight: "700", fontSize: 18 }}>{date}</Text>
      <View style={{ backgroundColor: c.surface2, padding: 14, borderRadius: c.radius, gap: 4 }}>
        <Text style={{ color: c.text }}>
          {t("sum.duration")} · {f.duration(workout.durationSec)}
        </Text>
        {!row.cardioOnly && (
          <Text style={{ color: c.text }}>
            {t("sum.volume")} · {f.volume(row.volume)}
          </Text>
        )}
        {row.cardioSec > 0 && (
          <Text style={{ color: c.text }}>
            {t("sum.cardio")} · {f.duration(row.cardioSec)}
          </Text>
        )}
        {row.cardioKm > 0 && (
          <Text style={{ color: c.text }}>
            {t("sum.distance")} · {f.number(row.cardioKm, 2)} km
          </Text>
        )}
      </View>
      {typeof notes === "string" && notes ? <Text style={{ color: c.text }}>{notes}</Text> : null}
      {workout.entries.map((entry, i) => (
        // An exercise can appear more than once in a workout.
        // oxlint-disable-next-line react/no-array-index-key
        <Entry key={i} entry={entry} exercise={model.exerciseById.get(entry.exerciseId)} f={f} />
      ))}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(
          [
            [
              "calendar",
              t("wd.editMeta"),
              () => router.push({ pathname: "/workout-meta/[id]", params: { id } }),
            ],
            ["dumbbell", t("wd.editSets"), () => load("edit")],
            ["repeat", t("wd.repeat"), () => load("repeat")],
            [
              "share",
              t("sum.share"),
              () => router.push({ pathname: "/share/[id]", params: { id } }),
            ],
          ] as const
        ).map(([icon, label, onPress]) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={onPress}
            style={{
              flexGrow: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: c.radius,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
            }}
          >
            <Icon name={icon} size={18} color={c.text} />
            <Text style={{ color: c.text, fontWeight: "600" }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={confirmDelete}
        style={{ alignItems: "center", padding: 14 }}
      >
        <Text style={{ color: c.danger, fontWeight: "700" }}>{t("wd.delete")}</Text>
      </Pressable>
    </ScrollView>
  );
}
