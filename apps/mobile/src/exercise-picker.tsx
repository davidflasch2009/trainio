import { exerciseMatches, regionOf, type Exercise } from "@trainio/core/exercises";
import { byExerciseName, exerciseName, equipmentLabel, muscleLabel } from "@trainio/core/i18n";
import { router } from "expo-router";
import { useDeferredValue, useState } from "react";
import { FlatList, Modal, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { language, t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { RegionChips, type RegionFilter } from "./regions.tsx";
import { useModel } from "./store.ts";
import { usePalette } from "./theme.ts";

const byName = byExerciseName(t, language);

/** Picks exercises from the library, the most used first: search, tap to mark, then add them in
 *  the order marked. With `single` a tap picks the one. */
export function ExercisePicker({
  title,
  single = false,
  onDone,
  onClose,
}: {
  title: string;
  single?: boolean;
  onDone: (ids: string[]) => void;
  onClose: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [text, setText] = useState("");
  const [region, setRegion] = useState<RegionFilter>("all");
  const [marked, setMarked] = useState<string[]>([]);
  const search = useDeferredValue(text);
  const used = (e: Exercise) => model.index.sessions.get(e.id)?.length ?? 0;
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
    .toSorted((a, b) => (search.trim() ? 0 : used(b) - used(a)) || byName(a, b));
  const toggle = (id: string) =>
    setMarked((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  return (
    <Modal
      visible
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("dialog.close")}
            onPress={onClose}
            style={{ minWidth: 44, minHeight: 44, justifyContent: "center" }}
          >
            <Icon name="x" size={22} color={c.text} />
          </Pressable>
          <Text style={{ color: c.text, fontSize: 20, fontWeight: "700", flex: 1 }}>{title}</Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            ...c.card,
            marginHorizontal: 16,
            marginTop: 8,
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
        </View>
        <RegionChips region={region} onChange={setRegion} c={c} />
        <FlatList
          data={items}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 16,
            gap: 6,
            paddingBottom: single ? insets.bottom + 16 : 16,
          }}
          ListEmptyComponent={
            <View style={{ alignItems: "center", gap: 6, padding: 24 }}>
              <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>
                {t("pick.noneTitle")}
              </Text>
              <Text style={{ color: c.textDim, textAlign: "center" }}>{t("pick.noneText")}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  router.push({ pathname: "/exercise-form", params: { name: text.trim() } });
                }}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}
              >
                <Icon name="plus" size={18} color={c.accentText} />
                <Text style={{ color: c.accentText, fontWeight: "700" }}>{t("exercises.new")}</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item: e }) => {
            const n = marked.indexOf(e.id) + 1;
            return (
              <Pressable
                accessibilityRole={single ? "button" : "checkbox"}
                accessibilityState={single ? undefined : { checked: n > 0 }}
                onPress={() => (single ? onDone([e.id]) : toggle(e.id))}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  minHeight: 52,
                  paddingHorizontal: 12,
                  borderRadius: c.radius,
                  backgroundColor: n ? c.accentSoft : c.surface,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "600" }}>{exerciseName(t, e)}</Text>
                  <Text style={{ color: c.textDim, fontSize: 12 }}>
                    {e.muscleGroups.map((m) => muscleLabel(t, m)).join(", ")}
                  </Text>
                </View>
                {single ? null : (
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      alignItems: "center",
                      justifyContent: "center",
                      borderWidth: n ? 0 : 1.5,
                      borderColor: c.border,
                      backgroundColor: n ? c.accent : "transparent",
                    }}
                  >
                    {n ? (
                      <Text style={{ color: c.accentInk, fontWeight: "700", fontSize: 13 }}>
                        {n}
                      </Text>
                    ) : null}
                  </View>
                )}
              </Pressable>
            );
          }}
        />
        {single ? null : (
          <View style={{ padding: 16, paddingBottom: insets.bottom + 16 }}>
            <Pressable
              accessibilityRole="button"
              disabled={!marked.length}
              onPress={() => onDone(marked)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                ...c.btn,
                borderRadius: c.radius,
                paddingVertical: 14,
                opacity: marked.length ? 1 : 0.5,
              }}
            >
              <Icon name="plus" size={18} color={c.btnFg} />
              <Text style={{ color: c.btnFg, fontWeight: "700" }}>
                {marked.length
                  ? `${t("tpl.addExercises")} (${marked.length})`
                  : t("tpl.addExercises")}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}
