import { entryName } from "@trainio/core/i18n";
import { applyGoal, workSets } from "@trainio/core/draft";
import {
  bumpEntryGoal,
  entryGoalApplied,
  entryGoalOf,
  entryGoalSummary,
  entryGoalText,
  quickRanges,
  typeEntryGoal,
  type EntryGoalField,
} from "@trainio/core/entry-goal";
import { kindOf } from "@trainio/core/exercises";
import type { Model } from "@trainio/core/model";
import { contextOf } from "@trainio/core/save";
import { newId } from "@trainio/core/store";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { workoutDraft } from "./draft.ts";
import { language, t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { usePalette } from "./theme.ts";

/** Ziel at an exercise: work sets, reps or seconds, weight, rest, filling the open sets, note. */
export function EntryGoalSheet({
  model,
  ei,
  onClose,
}: {
  model: Model;
  ei: number;
  onClose: () => void;
}) {
  const c = usePalette();
  const { settings } = model;
  const [en] = useState(() => workoutDraft.get()?.entries[ei]);
  const sec = en ? kindOf(model.exerciseById.get(en.exerciseId)) === "sec" : false;
  const kg = en ? kindOf(model.exerciseById.get(en.exerciseId)) === "kg" : true;
  const done = en ? workSets(en).filter((s) => s.done).length : 0;
  const [goal, setGoal] = useState(() => (en ? entryGoalOf(en, sec, settings) : null));
  if (!en || !goal) return null;
  const ok = () => {
    const live = workoutDraft.get();
    if (live?.entries[ei]?.uid === en.uid)
      workoutDraft.set(
        applyGoal(live, contextOf(model, Date.now(), newId), ei, entryGoalApplied(goal, settings)),
      );
    onClose();
  };
  const button = (field: EntryGoalField, label: string, d: 1 | -1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(d < 0 ? "goal.less" : "goal.more", { label })}
      onPress={() =>
        setGoal(bumpEntryGoal(goal, field, d, { sec, done, weightSteps: settings.weightSteps }))
      }
      style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name={d < 0 ? "minus" : "plus"} size={18} color={c.text} />
    </Pressable>
  );
  const stepper = (field: EntryGoalField, label: string) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: c.surface2,
        borderRadius: c.radius,
      }}
    >
      {button(field, label, -1)}
      <TextInput
        key={entryGoalText(goal, field, language)}
        defaultValue={entryGoalText(goal, field, language)}
        placeholder="–"
        placeholderTextColor={c.textFaint}
        accessibilityLabel={label}
        keyboardType={field === "rest" ? "numbers-and-punctuation" : "decimal-pad"}
        selectTextOnFocus
        onEndEditing={(e) => setGoal(typeEntryGoal(goal, field, e.nativeEvent.text, done))}
        style={{ color: c.text, fontWeight: "600", minWidth: 52, textAlign: "center" }}
      />
      {button(field, label, 1)}
    </View>
  );
  const row = {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
  } as const;
  const label = { color: c.text, fontWeight: "700" } as const;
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
          maxHeight: "85%",
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
        }}
        contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 6 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{entryName(t, en)}</Text>
        <Text style={{ color: c.accentText, fontWeight: "600" }}>
          {entryGoalSummary(goal, sec, settings.unit, t, language)}
        </Text>
        <View style={row}>
          <View>
            <Text style={label}>{t("goal.workSets")}</Text>
            {done ? (
              <Text style={{ color: c.textDim, fontSize: 12 }}>
                {t("goal.alreadyDone", { count: done })}
              </Text>
            ) : null}
          </View>
          {stepper("sets", t("goal.sets"))}
        </View>
        <Text style={label}>{t(sec ? "wo.seconds" : "wo.reps")}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {stepper("low", t("goal.from"))}
          <Text style={{ color: c.textDim }}>–</Text>
          {stepper("high", t("goal.to"))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingVertical: 4 }}>
          {quickRanges[sec ? "sec" : "reps"].map(([a, b]) => (
            <Pressable
              key={`${a}-${b ?? ""}`}
              accessibilityRole="button"
              onPress={() => setGoal({ ...goal, low: a, high: b ?? null })}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <Text style={{ color: c.text }}>{`${a}${b ? `–${b}` : ""}`}</Text>
            </Pressable>
          ))}
        </View>
        <View style={row}>
          <Text style={label}>
            {t(kg ? "goal.weight" : "goal.extraWeight", { unit: settings.unit })}
          </Text>
          {stepper("weight", t("goal.weightAria"))}
        </View>
        <View style={row}>
          <Text style={label}>{t("goal.rest")}</Text>
          {stepper("rest", t("goal.rest"))}
        </View>
        <View style={row}>
          <Text style={label}>{t("goal.apply")}</Text>
          <Switch
            value={goal.apply}
            onValueChange={(apply) => setGoal({ ...goal, apply })}
            trackColor={{ true: c.accent, false: c.surface3 }}
            thumbColor={goal.apply ? c.accentInk : c.surface}
          />
        </View>
        <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>{t("goal.note")}</Text>
        <TextInput
          value={goal.note}
          onChangeText={(note) => setGoal({ ...goal, note })}
          placeholder={t("wx.notePlaceholder")}
          placeholderTextColor={c.textFaint}
          style={{
            color: c.text,
            backgroundColor: c.surface2,
            borderRadius: c.radius,
            paddingHorizontal: 12,
            paddingVertical: 10,
          }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={ok}
          style={{
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            justifyContent: "center",
            marginTop: 10,
            padding: 14,
            borderRadius: c.radius,
            ...c.btn,
          }}
        >
          <Icon name="check" size={18} color={c.btnFg} />
          <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("goal.ok")}</Text>
        </Pressable>
      </ScrollView>
    </Modal>
  );
}
