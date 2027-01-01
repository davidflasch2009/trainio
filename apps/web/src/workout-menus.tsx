import { entryName } from "@trainio/core/i18n";
import { cardioGoal } from "@trainio/core/summary";
import { formatClock, isoDate } from "@trainio/core/dates";
import {
  bumpEntryGoal,
  entryGoalApplied,
  entryGoalOf,
  entryGoalSummary,
  entryGoalText,
  quickRanges,
  typeEntryGoal,
  type EntryGoal,
  type EntryGoalField,
} from "@trainio/core/entry-goal";
import { keyOf } from "@trainio/core/docs";
import {
  addDropSet,
  addWarmups,
  applyGoal,
  autoSelect,
  cardioTotals,
  deleteSet,
  duplicateSet,
  fillable,
  fillWeight,
  liveStats,
  moveEntry,
  removeEntry,
  replaceExercise,
  setEntryNote,
  setEntryRest,
  setFormFix,
  setKind,
  toggleSetFix,
  toggleUnilateral,
  type Draft,
  goalWeight,
  plateTarget,
} from "@trainio/core/draft";
import { cardioOf, withUnilateral } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import { lastBodyWeight, type Model } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import { useState, useSyncExternalStore } from "react";
import { BodyWeightInput } from "./body-weight.tsx";
import { actionMenu, Modal, openDialog, promptDialog, type Dialog } from "./dialogs.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { vibrate } from "./feedback.ts";
import { Icon } from "./icons.tsx";
import { pickExercises } from "./picker.tsx";
import { openPlates } from "./plates.tsx";
import { rawDoc, store, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { language, replay, t, useClock } from "./ui.tsx";
import {
  addExercisesTo,
  cancel,
  cardioText,
  cardOf,
  editPinNote,
  fillAt,
  goalReps,
  inputWeight,
  kindIn,
  openCard,
  patchDraft,
  rename,
  repsText,
  rowSelector,
  save,
  saveAsTemplate,
  scrollToExercise,
  secText,
  workSets,
} from "./workout-actions.tsx";
import { contextOf } from "./workout-context.ts";

function Details({ dialog, model }: { dialog: Dialog<null>; model: Model }) {
  const { settings } = model;
  const draft = workoutDraft.get();
  return (
    <Modal dialog={dialog.id} title={t("wo.detailsTitle")} size="sm">
      <div className="form-grid">
        <label className="field">
          <span>{t("wo.bodyWeight", { unit: settings.unit })}</span>
          <BodyWeightInput
            settings={settings}
            last={lastBodyWeight(model, draft?.editing ? draft.date : undefined)}
            defaultValue={inputWeight(settings, draft?.bodyWeightKg ?? null)}
            placeholder={t("wo.optional")}
            onInput={(event) => {
              const v = parseNumber(event.currentTarget.value);
              patchDraft({ bodyWeightKg: v ? fromUnit(v, settings.unit) : null });
            }}
          />
        </label>
        <label className="field">
          <span>{t("wo.date")}</span>
          <input
            className="input"
            type="date"
            defaultValue={draft?.date}
            max={isoDate()}
            onChange={(event) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(event.currentTarget.value))
                patchDraft({ date: event.currentTarget.value });
            }}
          />
        </label>
        <label className="field full">
          <span>{t("wo.notes")}</span>
          <textarea
            className="textarea"
            defaultValue={draft?.notes}
            placeholder={t("wo.notesPlaceholder")}
            onInput={(event) => patchDraft({ notes: event.currentTarget.value })}
          />
        </label>
      </div>
    </Modal>
  );
}

const commit = (next: Draft) => save(autoSelect(next));

export async function exerciseMenu(model: Model, ei: number) {
  const draft = workoutDraft.get();
  const en = draft?.entries[ei];
  if (!draft || !en) return;
  const { settings } = model;
  const ctx = contextOf(model);
  const kind = kindIn(model, en.exerciseId);
  const cardio = kind === "cardio";
  const setTypes = feature(model.settingsFields, "f_setTypes");
  const key = await actionMenu(entryName(t, en), [
    feature(model.settingsFields, "f_warmup") &&
      kind === "kg" && { key: "warm", label: t("wx.warmups"), icon: "flame" },
    !cardio && { key: "goal", label: t("wx.goal"), icon: "target" },
    fillable(draft, ctx, ei) && { key: "fill", label: t("wx.fill"), icon: "fillIn" },
    !cardio && {
      label: t("wx.setsRest"),
      icon: "layers",
      items: [
        setTypes && { key: "drop", label: t("wx.drop"), icon: "arrowDown" },
        feature(model.settingsFields, "f_plates") &&
          kind === "kg" && { key: "plates", label: t("wx.plates"), icon: "plate" },
        {
          key: "rest",
          label: t("wx.rest"),
          sub: t("wx.restNow", {
            clock: formatClock(en.target.restSec || settings.defaultRestSec),
          }),
          icon: "timer",
        },
        { key: "uni", label: t(en.uni ? "wx.bilateral" : "wx.unilateral"), icon: "swap" },
      ],
    },
    {
      label: t(cardio ? "wx.notes" : "wx.notesTechnique"),
      icon: "note",
      items: [
        { key: "note", label: t(en.note ? "wx.noteEdit" : "wx.noteToday"), icon: "note" },
        {
          key: "pin",
          label: t(model.exerciseById.get(en.exerciseId)?.myNote ? "wx.pinEdit" : "wx.pin"),
          icon: "flag",
        },
        !cardio && {
          key: "fix",
          label: t(en.formFix ? "wx.fixRemove" : "wx.fix"),
          icon: "refresh",
        },
      ],
    },
    {
      label: t("wx.manage"),
      icon: "sliders",
      items: [
        { key: "info", label: t("wx.info"), icon: "chart" },
        { key: "swap", label: t("wx.replace"), icon: "swap" },
        ei > 0 && { key: "up", label: t("wx.up"), icon: "arrowUp" },
        ei < draft.entries.length - 1 && { key: "down", label: t("wx.down"), icon: "arrowDown" },
        { key: "del", label: t("wx.remove"), icon: "trash", danger: true },
      ],
    },
  ]);
  const live = workoutDraft.get();
  if (!key || !live?.entries[ei]) return;
  if (key === "goal") return void openGoalEditor(model, ei);
  if (key === "fill") return fillAt(model, ei);
  if (key === "info") return void openExerciseDetail(en.exerciseId);
  if (key === "pin") return void editPinNote(model, en.exerciseId);
  if (key === "plates") {
    const at = plateTarget(live, ctx, ei);
    return void (at ? openPlates(null, at) : openPlates(goalWeight(en)));
  }
  if (key === "warm") {
    const result = addWarmups(live, ctx, ei);
    if (result.problem === "noWeight") return toast(t("wx.noWeight"), "warn");
    if (result.problem === "tooLight") return toast(t("wx.tooLight"), "info", { cat: "always" });
    save(result.draft);
    return toast(t("wx.warmupsAdded", { count: result.added }), "success", { cat: "workout" });
  }
  if (key === "drop") {
    const next = addDropSet(live, ctx, ei);
    save(next);
    return replay(
      document.querySelector(rowSelector(ei, (next.entries[ei]?.sets.length ?? 1) - 1)),
      "fx-up",
    );
  }
  if (key === "uni") {
    const next = toggleUnilateral(live, ei);
    const uni = next.entries[ei]?.uni ?? false;
    const exercise = model.exerciseById.get(en.exerciseId);
    const fields = exercise && withUnilateral(exercise, rawDoc("exercises", exercise.id), uni);
    if (exercise && fields) void store.put(fields, keyOf("exercises", exercise.id));
    toast(t(uni ? "wx.uniOn" : "wx.uniOff", { name: entryName(t, en) }), "success", {
      cat: "workout",
    });
    return commit(next);
  }
  if (key === "note") {
    const value = await promptDialog({
      title: t("wx.noteTitle"),
      label: entryName(t, en),
      value: en.note,
      placeholder: t("wx.notePlaceholder"),
    });
    const now = workoutDraft.get();
    if (value !== null && now) commit(setEntryNote(now, ei, value));
    return;
  }
  if (key === "fix") {
    if (en.formFix) {
      toast(t("wx.fixRemoved", { name: entryName(t, en) }), "success", { cat: "workout" });
      return commit(setFormFix(live, ei, null, Date.now()));
    }
    const value = await promptDialog({
      title: t("wx.fix"),
      label: t("wx.fixLabel"),
      placeholder: t("wx.fixPlaceholder"),
      okLabel: t("wx.fixSet"),
    });
    const now = workoutDraft.get();
    if (value === null || !now) return;
    toast(t("wx.fixDone", { name: entryName(t, en) }), "success", { cat: "workout" });
    return commit(setFormFix(now, ei, value, Date.now()));
  }
  if (key === "rest") {
    const value = await promptDialog({
      title: t("wx.restTitle"),
      label: t("wx.restLabel"),
      value: String(en.target.restSec || settings.defaultRestSec),
      inputMode: "numeric",
    });
    const seconds = parseNumber(value ?? "");
    const now = workoutDraft.get();
    if (seconds && seconds > 0 && now) commit(setEntryRest(now, ei, seconds));
    return;
  }
  if (key === "swap") {
    const ids = await pickExercises({ multi: false, title: t("wx.replace") });
    const exercise = ids?.[0] ? model.exerciseById.get(ids[0]) : undefined;
    const now = workoutDraft.get();
    if (exercise && now) commit(replaceExercise(now, contextOf(model), ei, exercise));
    return;
  }
  if (key === "up" || key === "down")
    return commit(moveEntry(live, ei, key === "up" ? ei - 1 : ei + 1));
  if (key === "del") {
    commit(removeEntry(live, ei));
    toast(t("wx.removed", { name: entryName(t, en) }), "info", {
      duration: 6000,
      action: {
        label: t("undo"),
        fn: () => {
          const now = workoutDraft.get();
          if (!now || now.id !== live.id || now.entries.some((e) => e.uid === en.uid)) return;
          const entries = [...now.entries];
          entries.splice(Math.min(ei, entries.length), 0, en);
          commit({ ...now, entries });
          replay(cardOf(en), "fx-up");
        },
      },
    });
  }
}

export async function setMenu(model: Model, ei: number, si: number, f: Format) {
  const draft = workoutDraft.get();
  const en = draft?.entries[ei];
  const s = en?.sets[si];
  if (!draft || !en || !s) return;
  const setTypes = feature(model.settingsFields, "f_setTypes");
  const cardio = kindIn(model, en.exerciseId) === "cardio";
  const key = await actionMenu(
    t(cardio ? "sx.titleCardio" : "sx.title", { name: entryName(t, en) }),
    cardio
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
          (s.warmup || s.kind) && { key: "normal", label: t("sx.normal"), icon: "check" },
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
  );
  const live = workoutDraft.get();
  if (!key || !live) return;
  if (key === "normal" || key === "warmup" || key === "drop" || key === "fail")
    save(setKind(live, ei, si, key));
  else if (key === "fixset") {
    toast(t(s.fix ? "sx.fixOff" : "sx.fixOn"), "success", { cat: "workout" });
    save(toggleSetFix(live, ei, si));
  } else if (key === "fillW") save(fillWeight(live, ei, si));
  else if (key === "dup") save(duplicateSet(live, ei, si));
  else if (key === "del") save(deleteSet(live, ei, si));
}

/* ---------- Goal editor: what, how often, how heavy, how long a rest ---------- */

function GoalEditor({ dialog, model, ei }: { dialog: Dialog<boolean>; model: Model; ei: number }) {
  const { settings } = model;
  const [draft] = useState(() => workoutDraft.get());
  const en = draft?.entries[ei];
  const kind = en ? kindIn(model, en.exerciseId) : "kg";
  const sec = kind === "sec";
  const ws = en ? workSets(en) : [];
  const doneN = ws.filter((s) => s.done).length;
  const [goal, setGoal] = useState<EntryGoal | null>(() =>
    en ? entryGoalOf(en, sec, settings) : null,
  );
  const [typing, setTyping] = useState<{ field: EntryGoalField; text: string } | null>(null);
  if (!en || !goal) return null;
  const shownValue = (field: EntryGoalField) => entryGoalText(goal, field, language);
  const summary = entryGoalSummary(goal, sec, settings.unit, t, language);
  const bump = (field: EntryGoalField, d: 1 | -1) => {
    vibrate(settings, 6);
    setGoal(bumpEntryGoal(goal, field, d, { sec, done: doneN, weightSteps: settings.weightSteps }));
  };
  const typed = (field: EntryGoalField, text: string) =>
    setGoal(typeEntryGoal(goal, field, text, doneN));
  const stepper = (field: EntryGoalField, label: string) => (
    <div className="stepper">
      <button
        data-g={field}
        data-d="-1"
        aria-label={t("goal.less", { label })}
        onClick={() => bump(field, -1)}
      >
        <Icon name="minus" />
      </button>
      <input
        data-gin={field}
        inputMode="decimal"
        value={typing?.field === field ? typing.text : shownValue(field)}
        placeholder="–"
        aria-label={label}
        onFocus={() => setTyping({ field, text: shownValue(field) })}
        onChange={(event) => setTyping({ field, text: event.target.value })}
        onBlur={(event) => {
          typed(field, event.target.value);
          setTyping(null);
        }}
      />
      <button
        data-g={field}
        data-d="1"
        aria-label={t("goal.more", { label })}
        onClick={() => bump(field, 1)}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
  const ok = () => {
    const live = workoutDraft.get();
    if (live?.entries[ei]) {
      save(applyGoal(live, contextOf(model), ei, entryGoalApplied(goal, settings)));
      toast(t("goal.saved"), "success");
    }
    dialog.close(true);
  };
  return (
    <Modal
      dialog={dialog.id}
      title={entryName(t, en)}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close(false)}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="ok" onClick={ok}>
            <Icon name="check" />
            {` ${t("goal.ok")}`}
          </button>
        </>
      }
    >
      <div className="ge-sum" id="geSum">
        {summary}
      </div>
      <div className="mt-12">
        <div className="ge-row">
          <div className="ge-l">
            <b>{t("goal.workSets")}</b>
            {doneN ? <small>{t("goal.alreadyDone", { count: doneN })}</small> : null}
          </div>
          {stepper("sets", t("goal.sets"))}
        </div>
        <div className="ge-row stack">
          <div className="ge-l">
            <b>{t(sec ? "wo.seconds" : "wo.reps")}</b>
          </div>
          <div className="ge-pair">
            {stepper("low", t("goal.from"))}
            <span className="dim">–</span>
            {stepper("high", t("goal.to"))}
          </div>
          <div className="ge-quick" style={{ width: "100%" }}>
            {quickRanges[sec ? "sec" : "reps"].map(([a, b]) => (
              <button
                key={`${a}-${b ?? ""}`}
                data-q={`${a}-${b ?? ""}`}
                onClick={() => setGoal({ ...goal, low: a, high: b ?? null })}
              >
                {`${a}${b ? `–${b}` : ""}`}
              </button>
            ))}
          </div>
        </div>
        <div className="ge-row">
          <div className="ge-l">
            <b>{t(kind === "kg" ? "goal.weight" : "goal.extraWeight", { unit: settings.unit })}</b>
          </div>
          {stepper("weight", t("goal.weightAria"))}
        </div>
        <div className="ge-row">
          <div className="ge-l">
            <b>{t("goal.rest")}</b>
          </div>
          {stepper("rest", t("goal.rest"))}
        </div>
        <div className="ge-row">
          <div className="ge-l">
            <b>{t("goal.apply")}</b>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              ref={(el) => el?.setAttribute("switch", "")}
              id="geApply"
              checked={goal.apply}
              onChange={(event) => setGoal({ ...goal, apply: event.target.checked })}
            />
            <span />
          </label>
        </div>
      </div>
      <label className="field mt-12">
        <span>{t("goal.note")}</span>
        <input
          className="input"
          id="geNote"
          value={goal.note}
          placeholder={t("wx.notePlaceholder")}
          onChange={(event) => setGoal({ ...goal, note: event.target.value })}
        />
      </label>
    </Modal>
  );
}

export const openGoalEditor = (model: Model, ei: number) =>
  openDialog<boolean>((dialog) => <GoalEditor dialog={dialog} model={model} ei={ei} />);

/* ---------- Overview of all exercises ---------- */

function jump(model: Model, ei: number) {
  const draft = workoutDraft.get();
  const en = draft?.entries[ei];
  if (!draft || !en) return;
  if (model.settings.collapse) return openCard(model, ei);
  const set = en.sets.findIndex((s) => !s.done);
  if (set >= 0) save({ ...draft, selected: { entry: ei, set } });
  scrollToExercise(model.settings, en);
}

const move = (ei: number, to: number) => {
  const live = workoutDraft.get();
  if (live && to >= 0 && to < live.entries.length) commit(moveEntry(live, ei, to));
};

function Overview({ dialog, model, f }: { dialog: Dialog<null>; model: Model; f: Format }) {
  const draft = useSyncExternalStore(workoutDraft.subscribe, workoutDraft.get);
  const now = useClock();
  if (!draft) return null;
  const { settings } = model;
  const stats = liveStats(draft);
  return (
    <Modal dialog={dialog.id} title={t("ov.title")} size="lg">
      <div className="pr-grid">
        <div className="pr-box">
          <span>{t("ov.exercises")}</span>
          <b>{draft.entries.length}</b>
        </div>
        <div className="pr-box">
          <span>{t("ov.sets")}</span>
          <b>{`${stats.done}/${stats.total}`}</b>
        </div>
        <div className="pr-box">
          <span>{t("ov.volume")}</span>
          <b>{f.volume(stats.volume)}</b>
        </div>
        <div className="pr-box">
          <span>{t(draft.editing ? "ov.date" : "ov.duration")}</span>
          <b>
            {draft.editing
              ? f.day(draft.date, { day: "2-digit", month: "2-digit" })
              : formatClock((now - draft.startedAt) / 1000)}
          </b>
        </div>
      </div>
      <div className="list mt-16">
        {draft.entries.length ? (
          draft.entries.map((en, ei) => {
            const exercise = model.exerciseById.get(en.exerciseId);
            const kind = kindIn(model, en.exerciseId);
            const ws = workSets(en);
            const done = ws.filter((s) => s.done);
            const weight = goalWeight(en);
            const cardio = kind === "cardio";
            const goal = cardio
              ? cardioGoal(f, en, t)
              : `${ws.length} × ${goalReps(en, kind)}${kind === "sec" ? " s" : ""}${en.uni ? t("wo.perSide") : ""}${weight ? ` · ${f.weight(weight)}` : ""} · ${t("ov.restIn", { clock: formatClock(en.target.restSec || settings.defaultRestSec) })}`;
            const doneText = cardio
              ? done.length && exercise
                ? cardioText(f, cardioTotals(done), cardioOf(exercise))
                : ""
              : done
                  .map((s) =>
                    kind === "sec"
                      ? secText(s)
                      : `${s.weightKg ? `${f.number(toUnit(s.weightKg, settings.unit))}×` : ""}${repsText(s)}`,
                  )
                  .join(" · ");
            const first = ei === 0;
            const last = ei === draft.entries.length - 1;
            return (
              <div key={en.uid} className="list-item ov-item">
                <span
                  className={`ex-idx cat-${(exercise?.category ?? "Full Body").replace(/\s+/g, "")}`}
                >
                  {ws.length && done.length === ws.length ? (
                    <Icon name="check" size={16} />
                  ) : (
                    ei + 1
                  )}
                </span>
                <div className="li-main">
                  <div className="li-title">
                    {`${entryName(t, en)} `}
                    <span className="small dim">{`${done.length}/${ws.length}`}</span>
                  </div>
                  <div className="li-sub">{goal}</div>
                  {doneText ? <div className="ov-done">{`✓ ${doneText}`}</div> : null}
                </div>
                <div className="ov-acts">
                  <button
                    className="btn-icon"
                    data-x="up"
                    data-ei={ei}
                    aria-label={t("ov.up")}
                    disabled={first}
                    style={first ? { opacity: 0.3 } : undefined}
                    onClick={() => move(ei, ei - 1)}
                  >
                    <Icon name="chevU" />
                  </button>
                  <button
                    className="btn-icon"
                    data-x="down"
                    data-ei={ei}
                    aria-label={t("ov.down")}
                    disabled={last}
                    style={last ? { opacity: 0.3 } : undefined}
                    onClick={() => move(ei, ei + 1)}
                  >
                    <Icon name="chevD" />
                  </button>
                  {cardio ? null : (
                    <button
                      className="btn-icon"
                      data-x="goal"
                      data-ei={ei}
                      aria-label={t("wo.editGoal")}
                      onClick={() => void openGoalEditor(model, ei)}
                    >
                      <Icon name="edit" />
                    </button>
                  )}
                  <button
                    className="btn-icon"
                    data-x="go"
                    data-ei={ei}
                    aria-label={t("ov.jump")}
                    onClick={() => {
                      dialog.close();
                      jump(model, ei);
                    }}
                  >
                    <Icon name="chevR" />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="list-item">
            <span className="dim">{t("wo.emptyTitle")}</span>
          </div>
        )}
      </div>
      <div className="row mt-12">
        <button
          className="btn btn-secondary grow"
          data-x="add"
          onClick={() => void addExercisesTo(model)}
        >
          <Icon name="plus" />
          {` ${t("wo.addExercise")}`}
        </button>
        <button
          className="btn btn-secondary grow"
          data-x="tpl"
          disabled={!draft.entries.length}
          onClick={() => void saveAsTemplate(model, draft)}
        >
          <Icon name="copy" />
          {` ${t("ov.asTemplate")}`}
        </button>
      </div>
    </Modal>
  );
}

export async function moreMenu(model: Model, f: Format) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const key = await actionMenu(draft.name, [
    draft.entries.length > 0 && { key: "ov", label: t("ov.menu"), icon: "layers" },
    { key: "rename", label: t("wo.rename"), icon: "edit" },
    feature(model.settingsFields, "f_woExtras") && {
      key: "notes",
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
  ]);
  if (key === "ov")
    void openDialog<null>((dialog) => <Overview dialog={dialog} model={model} f={f} />);
  else if (key === "rename") void rename();
  else if (key === "notes")
    void openDialog<null>((dialog) => <Details dialog={dialog} model={model} />);
  else if (key === "tpl") void saveAsTemplate(model, draft);
  else if (key === "cancel") cancel();
}
