import { entryName, exerciseName } from "@trainio/core/i18n";
import { formatClock } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import {
  addDropSet,
  addExercises,
  addWarmups,
  autoSelect,
  deleteSet,
  duplicateSet,
  fillable,
  fillFromLast,
  fillWeight,
  goalWeight,
  moveEntry,
  plateTarget,
  removeEntry,
  replaceExercise,
  setEntryNote,
  setEntryRest,
  setFormFix,
  setKind,
  toggleSetFix,
  toggleUnilateral,
  type Draft,
} from "@trainio/core/draft";
import { kindOf, withNote, withUnilateral } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { contextOf } from "@trainio/core/save";
import { feature } from "@trainio/core/settings";
import { newId } from "@trainio/core/store";
import { draftTemplate } from "@trainio/core/summary";
import { parseNumber } from "@trainio/core/units";
import type { Box } from "@trainio/core/wave";
import { router } from "expo-router";
import { Alert } from "react-native";
import { workoutDraft } from "./draft.ts";
import { t } from "./i18n.ts";
import type { MenuItem } from "./menu.tsx";
import type { PlateAt } from "./plates.tsx";
import type { PromptSpec } from "./prompt.tsx";
import { rawDoc, store } from "./store.ts";

/** What the running workout shows on top of itself. */
export type Sheet =
  | { kind: "menu"; title: string; items: (MenuItem | false)[]; pick: (key: string) => void }
  | { kind: "prompt"; spec: PromptSpec }
  | { kind: "picker"; title: string; single?: boolean; done: (ids: string[]) => void }
  | { kind: "plates"; kg: number | null; at: PlateAt | null }
  | { kind: "goal"; ei: number }
  | { kind: "details" }
  | { kind: "hiitSetup"; uid: string }
  | { kind: "hiit" }
  /** Without a button to strike it asks first. */
  | { kind: "finish"; from: Box | null };
type Open = (sheet: Sheet) => void;

const ctxOf = (model: Model) => contextOf(model, Date.now(), newId);
const change = (edit: (draft: Draft) => Draft) => {
  const live = workoutDraft.get();
  if (live) workoutDraft.set(edit(live));
};
const commit = (edit: (draft: Draft) => Draft) => change((d) => autoSelect(edit(d)));

export function editPinNote(model: Model, id: string, open: Open) {
  const exercise = model.exerciseById.get(id);
  if (!exercise) return;
  open({
    kind: "prompt",
    spec: {
      title: t("wo.pinTitle"),
      label: t("wo.pinLabel", { name: exerciseName(t, exercise) }),
      value: exercise.myNote ?? "",
      placeholder: t("wo.pinPlaceholder"),
      ok: (value) =>
        void store.put(withNote(rawDoc("exercises", id), value), keyOf("exercises", id)),
    },
  });
}

/** ⋯ at an exercise: warm-ups, sets and rest, notes and technique, managing the exercise. */
export function exerciseMenu(model: Model, draft: Draft, ei: number, open: Open): Sheet | null {
  const en = draft.entries[ei];
  if (!en) return null;
  const on = (k: string) => feature(model.settingsFields, k);
  const kind = kindOf(model.exerciseById.get(en.exerciseId));
  const cardio = kind === "cardio";
  const pick = (key: string) => {
    const live = workoutDraft.get();
    const now = live?.entries[ei];
    if (!live || !now || now.uid !== en.uid) return;
    if (key === "goal") open({ kind: "goal", ei });
    else if (key === "hiit")
      open(live.hiit ? { kind: "hiit" } : { kind: "hiitSetup", uid: en.uid });
    else if (key === "info")
      router.push({ pathname: "/exercise/[id]", params: { id: en.exerciseId } });
    else if (key === "pin") editPinNote(model, en.exerciseId, open);
    else if (key === "plates") {
      const at = plateTarget(live, ctxOf(model), ei);
      open({ kind: "plates", kg: at ? null : goalWeight(en), at });
    } else if (key === "warm") {
      const result = addWarmups(live, ctxOf(model), ei);
      if (result.problem === "noWeight") Alert.alert(t("wx.noWeight"));
      else if (result.problem === "tooLight") Alert.alert(t("wx.tooLight"));
      else workoutDraft.set(result.draft);
    } else if (key === "fill") change((d) => fillFromLast(d, ctxOf(model), ei).draft);
    else if (key === "drop") change((d) => addDropSet(d, ctxOf(model), ei));
    else if (key === "uni") {
      const next = toggleUnilateral(live, ei);
      const uni = next.entries[ei]?.uni ?? false;
      const exercise = model.exerciseById.get(en.exerciseId);
      const fields = exercise && withUnilateral(exercise, rawDoc("exercises", exercise.id), uni);
      if (exercise && fields) void store.put(fields, keyOf("exercises", exercise.id));
      commit(() => next);
    } else if (key === "note")
      open({
        kind: "prompt",
        spec: {
          title: t("wx.noteTitle"),
          label: entryName(t, en),
          value: en.note,
          placeholder: t("wx.notePlaceholder"),
          ok: (value) => commit((d) => setEntryNote(d, ei, value)),
        },
      });
    else if (key === "fix") {
      if (en.formFix) commit((d) => setFormFix(d, ei, null, Date.now()));
      else
        open({
          kind: "prompt",
          spec: {
            title: t("wx.fix"),
            label: t("wx.fixLabel"),
            placeholder: t("wx.fixPlaceholder"),
            okLabel: t("wx.fixSet"),
            ok: (value) => commit((d) => setFormFix(d, ei, value, Date.now())),
          },
        });
    } else if (key === "rest")
      open({
        kind: "prompt",
        spec: {
          title: t("wx.restTitle"),
          label: t("wx.restLabel"),
          value: String(en.target.restSec || model.settings.defaultRestSec),
          numeric: true,
          ok: (value) => {
            const seconds = parseNumber(value);
            if (seconds && seconds > 0) commit((d) => setEntryRest(d, ei, seconds));
          },
        },
      });
    else if (key === "swap")
      open({
        kind: "picker",
        title: t("wx.replace"),
        single: true,
        done: ([id]) => {
          const exercise = id ? model.exerciseById.get(id) : undefined;
          if (exercise) commit((d) => replaceExercise(d, ctxOf(model), ei, exercise));
        },
      });
    else if (key === "up" || key === "down")
      commit((d) => moveEntry(d, ei, key === "up" ? ei - 1 : ei + 1));
    else if (key === "del")
      Alert.alert(t("wx.remove"), entryName(t, en), [
        { text: t("dialog.cancel"), style: "cancel" },
        {
          text: t("wx.remove"),
          style: "destructive",
          onPress: () => commit((d) => removeEntry(d, ei)),
        },
      ]);
  };
  return {
    kind: "menu",
    title: entryName(t, en),
    items: [
      on("f_warmup") && kind === "kg" && { key: "warm", label: t("wx.warmups"), icon: "flame" },
      !cardio && { key: "goal", label: t("wx.goal"), icon: "target" },
      cardio && { key: "hiit", label: t("cd.intervals"), icon: "timer" },
      fillable(draft, ctxOf(model), ei) && {
        key: "fill",
        label: t("wx.fill"),
        icon: "fillIn",
      },
      !cardio && on("f_setTypes") && { key: "drop", label: t("wx.drop"), icon: "arrowDown" },
      !cardio &&
        on("f_plates") &&
        kind === "kg" && { key: "plates", label: t("wx.plates"), icon: "plate" },
      !cardio && {
        key: "rest",
        label: `${t("wx.rest")} · ${formatClock(en.target.restSec || model.settings.defaultRestSec)}`,
        icon: "timer",
      },
      !cardio && { key: "uni", label: t(en.uni ? "wx.bilateral" : "wx.unilateral"), icon: "swap" },
      { key: "note", label: t(en.note ? "wx.noteEdit" : "wx.noteToday"), icon: "note" },
      {
        key: "pin",
        label: t(model.exerciseById.get(en.exerciseId)?.myNote ? "wx.pinEdit" : "wx.pin"),
        icon: "flag",
      },
      !cardio && { key: "fix", label: t(en.formFix ? "wx.fixRemove" : "wx.fix"), icon: "refresh" },
      { key: "info", label: t("wx.info"), icon: "chart" },
      { key: "swap", label: t("wx.replace"), icon: "swap" },
      ei > 0 && { key: "up", label: t("wx.up"), icon: "arrowUp" },
      ei < draft.entries.length - 1 && { key: "down", label: t("wx.down"), icon: "arrowDown" },
      { key: "del", label: t("wx.remove"), icon: "trash", danger: true },
    ],
    pick,
  };
}

/** The set number tapped: its type, Form-Fix for this set, copy, delete. */
export function setMenu(
  model: Model,
  draft: Draft,
  ei: number,
  si: number,
  f: Format,
): Sheet | null {
  const en = draft.entries[ei];
  const s = en?.sets[si];
  if (!en || !s) return null;
  const setTypes = feature(model.settingsFields, "f_setTypes");
  const cardio = kindOf(model.exerciseById.get(en.exerciseId)) === "cardio";
  return {
    kind: "menu",
    title: t(cardio ? "sx.titleCardio" : "sx.title", { name: entryName(t, en) }),
    items: cardio
      ? [
          { key: "dup", label: t("sx.duplicateCardio"), icon: "copy" },
          en.sets.length > 1 && {
            key: "del",
            label: t("sx.deleteCardio"),
            icon: "trash",
            danger: true,
          },
        ]
      : [
          Boolean(s.warmup || s.kind) && { key: "normal", label: t("sx.normal"), icon: "check" },
          !s.warmup && { key: "warmup", label: t("sx.warmup"), icon: "flame" },
          setTypes && s.kind !== "drop" && { key: "drop", label: t("sx.drop"), icon: "arrowDown" },
          setTypes && s.kind !== "fail" && { key: "fail", label: t("sx.fail"), icon: "bolt" },
          !s.warmup && {
            key: "fixset",
            label: t(s.fix ? "sx.fixRemove" : "sx.fix"),
            icon: "refresh",
          },
          s.weightKg !== null && {
            key: "fillW",
            label: t("sx.fillWeight", { weight: f.weight(s.weightKg) }),
            icon: "copy",
          },
          { key: "dup", label: t("sx.duplicate"), icon: "copy" },
          { key: "del", label: t("sx.delete"), icon: "trash", danger: true },
        ],
    pick: (key) => {
      if (key === "normal" || key === "warmup" || key === "drop" || key === "fail")
        change((d) => setKind(d, ei, si, key));
      else if (key === "fixset") change((d) => toggleSetFix(d, ei, si));
      else if (key === "fillW") change((d) => fillWeight(d, ei, si));
      else if (key === "dup") change((d) => duplicateSet(d, ei, si));
      else if (key === "del") change((d) => deleteSet(d, ei, si));
    },
  };
}

/** The library, to add exercises to the running workout. */
export const addExercisesSheet = (model: Model): Sheet => ({
  kind: "picker",
  title: t("wo.addExercises"),
  done: (ids) => {
    const exercises = ids.flatMap((id) => model.exerciseById.get(id) ?? []);
    commit((d) => addExercises(d, ctxOf(model), exercises));
  },
});

/** ⋯ of the running workout: add exercises, plates, rename, details, keep as workout, cancel. */
export function workoutMenu(model: Model, draft: Draft, open: Open): Sheet {
  return {
    kind: "menu",
    title: draft.name,
    items: [
      { key: "add", label: t("wo.addExercises"), icon: "plus" },
      feature(model.settingsFields, "f_plates") && {
        key: "plates",
        label: t("wx.plates"),
        icon: "plate",
      },
      { key: "rename", label: t("wo.rename"), icon: "edit" },
      feature(model.settingsFields, "f_woExtras") && {
        key: "details",
        label: t("wo.details"),
        icon: "note",
      },
      draft.entries.length > 0 && { key: "tpl", label: t("wo.saveTemplate"), icon: "copy" },
      {
        key: "cancel",
        label: t(draft.editing ? "wo.discard" : "wo.cancel"),
        icon: "x",
        danger: true,
      },
    ],
    pick: (key) => {
      if (key === "add") open(addExercisesSheet(model));
      else if (key === "plates") {
        const live = workoutDraft.get();
        const at = live ? plateTarget(live, ctxOf(model)) : null;
        open({ kind: "plates", kg: null, at });
      } else if (key === "rename")
        open({
          kind: "prompt",
          spec: {
            title: t("wo.renameTitle"),
            label: t("wo.name"),
            value: draft.name,
            ok: (value) => {
              if (value.trim()) change((d) => Object.assign({}, d, { name: value.trim() }));
            },
          },
        });
      else if (key === "details") open({ kind: "details" });
      else if (key === "tpl")
        open({
          kind: "prompt",
          spec: {
            title: t("wo.saveTemplate"),
            label: t("wo.name"),
            value: draft.name || t("wo.templateDefault"),
            okLabel: t("wo.save"),
            ok: (value) => {
              const live = workoutDraft.get();
              if (!value.trim() || !live) return;
              const { id, fields } = draftTemplate(model, live, value.trim(), Date.now());
              void store.put(fields, keyOf("templates", id ?? newId()));
              Alert.alert(t("wo.templateSaved", { name: value.trim() }));
            },
          },
        });
      else if (key === "cancel")
        Alert.alert(t(draft.editing ? "wo.discard" : "wo.cancel"), draft.name, [
          { text: t("dialog.close"), style: "cancel" },
          {
            text: t(draft.editing ? "wo.discard" : "wo.cancel"),
            style: "destructive",
            onPress: () => workoutDraft.set(null),
          },
        ]);
    },
  };
}
