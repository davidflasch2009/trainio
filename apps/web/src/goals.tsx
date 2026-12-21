import { exerciseName } from "@trainio/core/i18n";
import { kindOf } from "@trainio/core/exercises";
import {
  best1rm,
  bestForReps,
  goalFromForm,
  goalState,
  goalSuggestion,
  goalsWith,
  goalsWithout,
  type Goal,
} from "@trainio/core/goals";
import { isObject } from "@trainio/core/json";
import type { Model } from "@trainio/core/model";
import { newId } from "@trainio/core/store";
import { goalLabel } from "@trainio/core/summary";
import { parseNumber, toUnit } from "@trainio/core/units";
import { useState } from "react";
import { actionMenu, Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { Icon } from "./icons.tsx";
import { pickExercises } from "./picker.tsx";
import { saveSettings } from "./store.ts";
import { toast } from "./toast.tsx";
import { InfoBtn, t, useFormat } from "./ui.tsx";

const comma = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

/** Saves the goal; false with a warning when the form is not complete. */
function saveGoal(
  model: Model,
  exerciseId: string,
  old: Goal | null,
  form: { type: Goal["type"]; weight: string; reps: string },
  f: ReturnType<typeof useFormat>,
) {
  const stored = Array.isArray(model.settingsFields.goals) ? model.settingsFields.goals : [];
  const previous = old ? stored.find((g) => isObject(g) && g.id === old.id) : undefined;
  const result = goalFromForm(form, {
    id: old?.id ?? newId().slice(0, 8),
    exerciseId,
    old: previous !== undefined && isObject(previous) ? previous : null,
    unit: model.settings.unit,
    now: Date.now(),
    reached: (goal) => goalState(goal, model.index, model.workouts).reached,
  });
  if ("error" in result) {
    toast(t(result.error), "warn");
    return false;
  }
  void saveSettings({ goals: goalsWith(model.settingsFields.goals, result.fields) });
  const label = `${exerciseName(t, model.exerciseById.get(exerciseId))} ${goalLabel(f, {
    type: form.type,
    kg: result.fields.kg,
    reps: Math.round(parseNumber(form.reps) ?? 0),
  })}`;
  toast(
    t(result.reachedAt && !old?.reachedAt ? "goals.savedReached" : "goals.saved", { label }),
    "success",
  );
  return true;
}

/** Art, Wdh., Gewicht – with the suggestion from the sets so far. */
function GoalEditor({
  dialog,
  model,
  exerciseId,
  old,
}: {
  dialog: Dialog<null>;
  model: Model;
  exerciseId: string;
  old: Goal | null;
}) {
  const f = useFormat();
  const unit = model.settings.unit;
  const oneRm = best1rm(model.index, exerciseId);
  const bestAt = (reps: number) =>
    reps > 0 ? bestForReps(model.workouts, exerciseId, reps) : null;
  const suggest = (type: Goal["type"], reps: number) =>
    comma(goalSuggestion(type, reps, bestAt(reps), oneRm, unit));
  const reps0 = old?.type === "wr" ? old.reps : 8;
  const [type, setType] = useState<Goal["type"]>(old?.type ?? "wr");
  const [reps, setReps] = useState(String(reps0));
  const [weight, setWeight] = useState(() =>
    old ? comma(Math.round(toUnit(old.kg, unit) * 100) / 100) : suggest("wr", reps0),
  );
  const n = Math.round(parseNumber(reps) ?? 0);
  const b = bestAt(n);
  const formula = model.settings.e1rmFormula;
  const save = () => {
    if (saveGoal(model, exerciseId, old, { type, weight, reps }, f)) dialog.close();
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t(old ? "goals.editTitle" : "goals.newTitle")}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="ok" onClick={save}>
            <Icon name="check" />
            {` ${t("dialog.save")}`}
          </button>
        </>
      }
    >
      <p className="bold">{exerciseName(t, model.exerciseById.get(exerciseId))}</p>
      <div className="seg fit mt-12" id="gType">
        {(
          [
            ["wr", t("goals.typeWr")],
            ["e1rm", t("goals.typeE1rm")],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            data-t={k}
            className={type === k ? "active" : ""}
            onClick={() => {
              if (k === type) return;
              setType(k);
              setWeight(suggest(k, k === "wr" ? n || 8 : 0));
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="form-grid mt-12">
        <label className={`field${type === "wr" ? "" : " hidden"}`} id="gRepsF">
          <span>
            {t("goals.repsLabel")}
            <InfoBtn text={t("goals.repsInfo")} />
          </span>
          <input
            className="input num-input"
            id="gReps"
            inputMode="numeric"
            value={reps}
            onChange={(e) => setReps(e.target.value)}
          />
        </label>
        <label
          className="field"
          id="gKgF"
          style={type === "wr" ? undefined : { gridColumn: "1 / -1" }}
        >
          <span id="gKgL">
            {t(type === "wr" ? "goals.weightLabel" : "goals.e1rmLabel", { unit })}
          </span>
          <input
            className="input num-input"
            id="gKg"
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </label>
      </div>
      <p className="tiny dim mt-12" id="gHint">
        {type === "wr"
          ? b
            ? t("goals.hintBest", { reps: n, set: `${f.weight(b.weight)} × ${b.reps}` })
            : t("goals.hintNone", { reps: n || "…" })
          : t("goals.hintE1rm", {
              formula: t(`st.formula.${formula}`),
              now: oneRm ? t("goals.e1rmNow", { weight: f.weight(oneRm, 1) }) : t("goals.e1rmNone"),
            })}
      </p>
    </Modal>
  );
}

/** "+ Ziel" picks a weighted exercise first; editing keeps the goal's exercise. */
export async function editGoal(model: Model, old: Goal | null) {
  let exerciseId = old?.exerciseId ?? null;
  if (!exerciseId) {
    const ids = await pickExercises({ multi: false, title: t("goals.pickTitle") });
    exerciseId = ids?.[0] ?? null;
    if (!exerciseId) return;
    if (kindOf(model.exerciseById.get(exerciseId)) !== "kg")
      return toast(t("goals.onlyKg"), "warn");
  }
  const id = exerciseId;
  return openDialog<null>((dialog) => (
    <GoalEditor dialog={dialog} model={model} exerciseId={id} old={old} />
  ));
}

export async function goalMenu(model: Model, goal: Goal, label: string) {
  const key = await actionMenu(label, [
    { key: "edit", label: t("goals.editTitle"), icon: "edit" },
    { key: "info", label: t("goals.history"), icon: "chart" },
    { key: "del", label: t("goals.delete"), icon: "trash", danger: true },
  ]);
  if (key === "edit") void editGoal(model, goal);
  else if (key === "info") void openExerciseDetail(goal.exerciseId);
  else if (key === "del")
    void saveSettings({ goals: goalsWithout(model.settingsFields.goals, goal.id) });
}
