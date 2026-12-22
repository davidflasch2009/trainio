import { isoDate } from "@trainio/core/dates";
import type { Draft } from "@trainio/core/draft";
import type { Unit } from "@trainio/core/units";
import { fromUnit, parseNumber, weightInput } from "@trainio/core/units";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput } from "react-native";
import { workoutDraft } from "./draft.ts";
import { language, t } from "./i18n.ts";
import { usePalette } from "./theme.ts";
import { signedPad } from "./ui.tsx";

const patch = (fields: Partial<Draft>) => {
  const live = workoutDraft.get();
  if (live) workoutDraft.set({ ...live, ...fields });
};

/** Notiz & Details of the running workout: body weight, date and notes, as on web. */
export function WorkoutDetailsSheet({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const c = usePalette();
  const [draft] = useState(() => workoutDraft.get());
  if (!draft) return null;
  const label = { color: c.textDim, fontSize: 12, fontWeight: "600" } as const;
  const input = {
    color: c.text,
    backgroundColor: c.surface2,
    borderRadius: c.radius,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  } as const;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("dialog.close")}
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}
        onPress={onClose}
      />
      <ScrollView
        style={{
          backgroundColor: c.surface,
          flexGrow: 0,
          maxHeight: "85%",
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
        }}
        contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 6 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>
          {t("wo.detailsTitle")}
        </Text>
        <Text style={label}>{t("wo.bodyWeight", { unit })}</Text>
        <TextInput
          defaultValue={weightInput(draft.bodyWeightKg, unit, language)}
          placeholder={t("wo.optional")}
          placeholderTextColor={c.textFaint}
          accessibilityLabel={t("wo.bodyWeight", { unit })}
          keyboardType="decimal-pad"
          onChangeText={(text) => {
            const v = parseNumber(text);
            patch({ bodyWeightKg: v ? fromUnit(v, unit) : null });
          }}
          style={input}
        />
        <Text style={label}>{t("wo.date")}</Text>
        <TextInput
          defaultValue={draft.date}
          placeholder="2026-12-31"
          placeholderTextColor={c.textFaint}
          accessibilityLabel={t("wo.date")}
          keyboardType={signedPad}
          onChangeText={(text) => {
            if (/^\d{4}-\d{2}-\d{2}$/.test(text) && text <= isoDate()) patch({ date: text });
          }}
          style={input}
        />
        <Text style={label}>{t("wo.notes")}</Text>
        <TextInput
          defaultValue={draft.notes}
          placeholder={t("wo.notesPlaceholder")}
          placeholderTextColor={c.textFaint}
          accessibilityLabel={t("wo.notes")}
          multiline
          onChangeText={(notes) => patch({ notes })}
          style={{ ...input, minHeight: 80, textAlignVertical: "top" }}
        />
      </ScrollView>
    </Modal>
  );
}
