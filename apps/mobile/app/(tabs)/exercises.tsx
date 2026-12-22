import { router } from "expo-router";
import { exerciseMatches, regionOf } from "@trainio/core/exercises";
import { byExerciseName, exerciseName, equipmentLabel, muscleLabel } from "@trainio/core/i18n";
import { useDeferredValue, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { RegionChips, RegionDot, type RegionFilter } from "../../src/regions.tsx";
import { useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";

const byName = byExerciseName(t, language);
const newExercise = (name: string) =>
  router.push({ pathname: "/exercise-form", params: { name: name.trim() } });

/** Übungen: the library with search and the region chips. */
export default function Exercises() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [text, setText] = useState("");
  const [region, setRegion] = useState<RegionFilter>("all");
  const search = useDeferredValue(text);
  const items = model.exercises
    .filter(
      (e) =>
        (region === "all" || regionOf(e) === region) &&
        exerciseMatches(e, search, [
          exerciseName(t, e),
          ...e.muscleGroups.map((m) => muscleLabel(t, m)),
          equipmentLabel(t, e.equipment),
        ]),
    )
    .toSorted(byName);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            ...c.card,
            paddingHorizontal: 12,
          }}
        >
          <Icon name="search" size={18} color={c.textFaint} />
          <TextInput
            style={{ flex: 1, color: c.text, fontSize: 16, paddingVertical: 12 }}
            placeholder={t("exercises.search")}
            placeholderTextColor={c.textFaint}
            value={text}
            onChangeText={setText}
            autoCorrect={false}
            returnKeyType="search"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("exercises.new")}
            hitSlop={8}
            onPress={() => newExercise(text)}
          >
            <Icon name="plus" size={22} color={c.accentText} />
          </Pressable>
        </View>
      </View>
      <RegionChips region={region} onChange={setRegion} c={c} />
      <FlatList
        data={items}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ gap: 8, padding: 16 }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View
            style={{
              backgroundColor: c.surface,
              borderRadius: c.radius,
              padding: 24,
              alignItems: "center",
            }}
          >
            <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>
              {t("exercises.noneTitle")}
            </Text>
            <Text style={{ color: c.textDim, marginTop: 6, textAlign: "center" }}>
              {t("exercises.noneText")}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => newExercise(text)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                marginTop: 14,
                minHeight: 44,
                paddingHorizontal: 16,
                borderRadius: c.radius,
                ...c.btn,
              }}
            >
              <Icon name="plus" size={18} color={c.btnFg} />
              <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("exercises.new")}</Text>
            </Pressable>
          </View>
        }
        renderItem={({ item: e }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/exercise/[id]", params: { id: e.id } })}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              minHeight: 64,
              paddingHorizontal: 14,
              paddingVertical: 12,
              ...c.card,
            }}
          >
            {c.design === "schlicht" ? null : <RegionDot exercise={e} c={c} />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: c.text, fontWeight: "700", fontSize: 15 }}>
                {exerciseName(t, e)}
              </Text>
              <Text numberOfLines={1} style={{ color: c.textDim, fontSize: 12.5, marginTop: 2 }}>
                {`${e.muscleGroups.map((m) => muscleLabel(t, m)).join(", ") || "–"} · ${equipmentLabel(t, e.equipment)}`}
              </Text>
            </View>
            <Icon name="chevR" size={16} color={c.textFaint} />
          </Pressable>
        )}
      />
    </View>
  );
}
