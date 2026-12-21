import { router } from "expo-router";
import {
  exerciseMatches,
  regionOf,
  regions,
  type Exercise,
  type Region,
} from "@trainio/core/exercises";
import { exerciseName, equipmentLabel, muscleLabel, regionLabel } from "@trainio/core/i18n";
import { useDeferredValue, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { useModel } from "../../src/store.ts";
import { usePalette, type Palette } from "../../src/theme.ts";

const regionKeys = regions.map(([region]) => region);
/** The region dot's colour, as `.reg-0` … `.reg-6` pick it from the chart series. */
const regionSeries = [0, 1, 6, 3, 2, 7, 4] as const;

/** A colour at 18 % on transparent, as `color-mix(in srgb, c 18%, transparent)`. */
const soft = (hex: string, alpha = 0.18) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

function RegionDot({ exercise, c }: { exercise: Exercise; c: Palette }) {
  const region = regionOf(exercise);
  const i = region ? regionKeys.indexOf(region) : -1;
  const color = i < 0 ? c.textFaint : c.series[regionSeries[i] ?? 0];
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 12 * c.rs,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: i < 0 ? c.surface2 : soft(color ?? c.textFaint, i === 2 ? 0.2 : 0.18),
      }}
    >
      <Text style={{ color, fontWeight: "700", fontSize: 13 }}>
        {region ? t(`region.short.${region}`) : "·"}
      </Text>
    </View>
  );
}

const newExercise = (name: string) =>
  router.push({ pathname: "/exercise-form", params: { name: name.trim() } });

/** Übungen: the library with search and the region chips. */
export default function Exercises() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [text, setText] = useState("");
  const [region, setRegion] = useState<Region | "all">("all");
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
    .toSorted((a, b) => exerciseName(t, a).localeCompare(exerciseName(t, b), language));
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
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginTop: 12 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
      >
        {(["all", ...regionKeys] as const).map((r) => {
          const on = region === r;
          return (
            <Pressable
              key={r}
              onPress={() => setRegion(r)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: on ? c.accent : c.border,
                backgroundColor: on ? c.accent : c.surface,
              }}
            >
              <Text
                style={{ color: on ? c.accentInk : c.textDim, fontWeight: "600", fontSize: 14 }}
              >
                {r === "all" ? t("exercises.all") : regionLabel(t, r)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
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
                backgroundColor: c.btnBg,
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
