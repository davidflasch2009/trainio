import { exerciseMatches } from "@trainio/core/exercises";
import { exerciseName, equipmentLabel, muscleLabel } from "@trainio/core/i18n";
import { useDeferredValue, useState } from "react";
import { FlatList, Modal, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { language, t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { useModel } from "./store.ts";
import { usePalette } from "./theme.ts";

/** Picks exercises from the library: search, tap to mark, then add them in the order marked. */
export function ExercisePicker({
  title,
  onDone,
  onClose,
}: {
  title: string;
  onDone: (ids: string[]) => void;
  onClose: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [text, setText] = useState("");
  const [marked, setMarked] = useState<string[]>([]);
  const search = useDeferredValue(text);
  const items = model.exercises
    .filter((e) =>
      exerciseMatches(e, search, [
        exerciseName(t, e),
        ...e.muscleGroups.map((m) => muscleLabel(t, m)),
        equipmentLabel(t, e.equipment),
      ]),
    )
    .toSorted((a, b) => exerciseName(t, a).localeCompare(exerciseName(t, b), language));
  const toggle = (id: string) =>
    setMarked((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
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
        <FlatList
          data={items}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 6 }}
          renderItem={({ item: e }) => {
            const n = marked.indexOf(e.id) + 1;
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: n > 0 }}
                onPress={() => toggle(e.id)}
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
                    <Text style={{ color: c.accentInk, fontWeight: "700", fontSize: 13 }}>{n}</Text>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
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
              backgroundColor: c.btnBg,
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
      </View>
    </Modal>
  );
}
