import { dayNumber, formatClock, isoDate } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import {
  addExercises,
  addSet,
  completeSet,
  draftFromWorkout,
  fillable,
  fillFromLast,
  hintsFor,
  lastSession,
  liveStats,
  openEntry,
  openIndex,
  restLeft,
  adjustRest,
  setValue,
  startDraft,
  stopRest,
  type Draft,
  type DraftEntry,
  type DraftSet,
} from "@trainio/core/draft";
import { kindOf, type Exercise, type ExerciseKind } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import { recentBodyWeight, type Model } from "@trainio/core/model";
import { feature, type Settings } from "@trainio/core/settings";
import { newId } from "@trainio/core/store";
import type { Template } from "@trainio/core/templates";
import { fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { flushSync } from "react-dom";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { actionMenu, Modal, openDialog, promptDialog, type Dialog } from "./dialogs.tsx";
import { playSound, vibrate } from "./feedback.ts";
import { Icon } from "./icons.tsx";
import { pickExercises } from "./picker.tsx";
import { rawDoc, store, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { Dropdown, EmptyState, goTab, motionFull, replay, smallIcon, t, useClock } from "./ui.tsx";
import { contextOf } from "./workout-context.ts";

const rpeValues: readonly string[] = ["", "6", "6.5", "7", "7.5", "8", "8.5", "9", "9.5", "10"];
const noteIcon = { size: 13, style: { ...smallIcon, flexShrink: 0 } };

const save = (next: Draft | null) => flushSync(() => workoutDraft.set(next));
const kindIn = (model: Model, id: string) => kindOf(model.exerciseById.get(id));
const workSets = (en: DraftEntry) => en.sets.filter((s) => !s.warmup);
const column = () => document.querySelector<HTMLElement>(".main-col");
const cardOf = (en: DraftEntry) => document.getElementById(`ex-${en.uid}`);
const rowSelector = (ei: number, si: number) => `.set-row[data-ei="${ei}"][data-si="${si}"]`;

/** A weight for an input field: in the user's unit, with a decimal comma. */
const inputWeight = (settings: Settings, kg: number | null) =>
  kg === null
    ? ""
    : String(
        Math.round(toUnit(kg, settings.unit) * (settings.unit === "lb" ? 10 : 100)) /
          (settings.unit === "lb" ? 10 : 100),
      ).replace(".", ",");
const repsText = (s: DraftSet) =>
  s.repsR !== null ? `${s.reps ?? 0}/${s.repsR}` : `${s.reps ?? "–"}`;
const secText = (s: DraftSet) =>
  s.durationSecR !== null
    ? `${formatClock(s.durationSec ?? 0)}/${formatClock(s.durationSecR)}`
    : formatClock(s.durationSec ?? 0);

function goalWeight(en: DraftEntry) {
  if (en.suggestion?.weightKg) return en.suggestion.weightKg;
  return workSets(en).find((s) => s.weightKg !== null)?.weightKg ?? null;
}
function goalReps(en: DraftEntry, kind: ExerciseKind) {
  if (en.target.reps) return en.target.reps.replace("-", "–");
  const s = workSets(en).find((x) => (kind === "sec" ? x.durationSec : x.reps) !== null);
  return s ? String(kind === "sec" ? s.durationSec : s.reps) : "–";
}
/** "2 × 4–8 per side · 82.5 kg ↑" – the arrow marks a suggested increase. */
function goalText(en: DraftEntry, kind: ExerciseKind, f: Format, arrow: boolean) {
  const weight = goalWeight(en);
  return `${workSets(en).length} × ${goalReps(en, kind)}${kind === "sec" ? " s" : ""}${en.uni ? t("wo.perSide") : ""}${weight ? ` · ${f.weight(weight)}` : ""}${arrow && en.suggestion?.type === "up" ? " ↑" : ""}`;
}

export function startWorkout(
  model: Model,
  from: { template: Template } | { name: string; exercises?: readonly Exercise[] },
) {
  if (workoutDraft.get()) {
    toast(t("wo.running"), "warn");
    goTab("training");
    return;
  }
  const ctx = contextOf(model);
  const bodyWeight = recentBodyWeight(model, dayNumber(isoDate()));
  const draft =
    "template" in from
      ? startDraft(
          { template: from.template, planId: model.settings.activePlanId || null },
          ctx,
          bodyWeight,
        )
      : addExercises(startDraft({ name: from.name }, ctx, bodyWeight), ctx, from.exercises ?? []);
  save(draft);
  goTab("training", "fx-zoom-in");
  toast(t("wo.started", { name: draft.name }), "success", { cat: "workout" });
}

export function repeatWorkout(model: Model, id: string) {
  const fields = model.workoutFields.get(id);
  if (!fields) return;
  if (workoutDraft.get()) {
    toast(t("wo.running"), "warn");
    goTab("training");
    return;
  }
  save(draftFromWorkout(id, fields, "repeat", contextOf(model)));
  goTab("training", "fx-zoom-in");
}

/** Lets cards that grow or shrink glide to their new height instead of jumping. */
const cardDelta = new Map<string, number>();
const cards = () => [...document.querySelectorAll<HTMLElement>(".wo-body .ex-card")];
function withCards(settings: Settings, run: () => void) {
  const before = new Map(cards().map((c) => [c.id, c.offsetHeight]));
  run();
  if (!motionFull(settings)) return;
  for (const card of cards()) {
    const from = before.get(card.id);
    const to = card.offsetHeight;
    if (from === undefined || Math.abs(to - from) < 3) continue;
    card.style.height = `${from}px`;
    card.style.overflow = "hidden";
    void card.offsetHeight;
    card.style.transition = "height .34s cubic-bezier(.2, .8, .2, 1)";
    card.style.height = `${to}px`;
    cardDelta.set(card.id, to - from);
    let timer = 0;
    const end = (event?: Event) => {
      if (event && event.target !== card) return;
      clearTimeout(timer);
      card.style.height = card.style.overflow = card.style.transition = "";
      cardDelta.delete(card.id);
      card.removeEventListener("transitionend", end);
    };
    card.addEventListener("transitionend", end);
    timer = window.setTimeout(end, 500);
  }
}

function scrollToExercise(settings: Settings, en: DraftEntry | undefined) {
  const card = en && cardOf(en);
  const scroller = column();
  if (!card || !scroller) return;
  let shift = 0;
  for (const [id, d] of cardDelta) {
    const other = document.getElementById(id);
    if (
      other &&
      other !== card &&
      other.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING
    )
      shift += d;
  }
  const head = document.querySelector(".wo-head");
  const top0 = scroller.getBoundingClientRect().top;
  const top = card.getBoundingClientRect().top - top0 + scroller.scrollTop + shift;
  const headH = head ? head.getBoundingClientRect().bottom - top0 : 120;
  scroller.scrollTo({
    top: Math.max(0, top - headH - 8),
    behavior: settings.motion === "full" ? "smooth" : "auto",
  });
}

/** Scrolls so the selected set is not hidden behind the rest dock. */
function revealAboveDock(settings: Settings, draft: Draft) {
  const dock = document.querySelector<HTMLElement>(".rest-dock:not(.leaving)");
  const sel = draft.selected;
  const scroller = column();
  if (!dock || !sel || !scroller) return;
  const q = `[data-ei="${sel.entry}"][data-si="${sel.set}"]`;
  const nodes = [
    ...document.querySelectorAll<HTMLElement>(`.set-row${q}, [data-act="setDone"]${q}`),
  ].filter((n) => n.offsetParent && !n.closest(".modal"));
  if (!nodes.length) return;
  const dockTop =
    innerHeight - (Number.parseFloat(getComputedStyle(dock).bottom) || 0) - dock.offsetHeight;
  const over = Math.max(...nodes.map((n) => n.getBoundingClientRect().bottom)) - (dockTop - 12);
  if (over > 0)
    scroller.scrollTo({
      top: scroller.scrollTop + over,
      behavior: settings.motion === "full" ? "smooth" : "auto",
    });
}

const problemText = {
  duration: "wo.needDuration",
  weight: "wo.needWeight",
  reps: "wo.needReps",
  seconds: "wo.needSeconds",
} as const;

function completeAt(model: Model, ei: number, si: number) {
  const draft = workoutDraft.get();
  const en = draft?.entries[ei];
  if (!draft || !en) return;
  const { settings } = model;
  const result = completeSet(draft, contextOf(model), ei, si);
  if (result.problem) {
    save(result.draft);
    toast(t(problemText[result.problem]), "warn");
    const field = result.problem === "weight" ? "setW" : "setB";
    document
      .querySelector<HTMLElement>(`[data-in="${field}"][data-ei="${ei}"][data-si="${si}"]`)
      ?.focus();
    return;
  }
  const wasDone = draft.entries[ei]?.sets[si]?.done;
  const counters = () =>
    document.querySelectorAll(`#ex-${en.uid} .exs-count .roll, .wo-stats .roll`);
  const pctBefore = liveStats(draft);
  withCards(settings, () => save(result.draft));
  if (wasDone) {
    replay(document.querySelector(`${rowSelector(ei, si)} .set-check`), "fx-bump");
    replay(counters(), "fx-roll-down");
    return;
  }
  vibrate(settings, 25);
  if (result.allDone) toast(t("wo.allDone"), "success", { cat: "workout" });
  else if (result.exerciseDone)
    toast(t("wo.exerciseDone", { name: en.exerciseName }), "success", { cat: "workout" });
  replay(document.querySelector(rowSelector(ei, si)), "fx-done");
  replay(counters(), "fx-roll-up");
  replay(document.querySelector(`#ex-${en.uid} .exs-count.ok svg`), "fx-pop");
  if (result.exerciseDone) replay(cardOf(en), "fx-complete");
  const after = liveStats(result.draft);
  if (after.total && after.done === after.total && pctBefore.done < pctBefore.total)
    replay(document.querySelector(".wo-progress i"), "fx-glow");
  if (!settings.autoScroll) return;
  const next = result.draft.entries[openIndex(result.draft)];
  requestAnimationFrame(() => {
    if (result.allDone)
      document
        .getElementById("woFinishEnd")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    else if (result.exerciseDone && next && next !== result.draft.entries[ei])
      scrollToExercise(settings, next);
    else if (!result.exerciseDone) revealAboveDock(settings, result.draft);
  });
}

function fillAt(model: Model, ei: number, si?: number) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const { draft: next, filled } = fillFromLast(draft, contextOf(model), ei, si);
  if (!filled) return;
  vibrate(model.settings, 8);
  save(next);
  const at = si === undefined ? `[data-ei="${ei}"]` : `[data-ei="${ei}"][data-si="${si}"]`;
  replay(document.querySelectorAll(`.set-in${at}, .fc-in${at}`), "fx-fill");
  if (si === undefined) toast(t("wo.filled", { count: filled }), "success", { cat: "workout" });
}

function addSetAt(model: Model, ei: number) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const next = addSet(draft, contextOf(model), ei);
  withCards(model.settings, () => save(next));
  const si = (next.entries[ei]?.sets.length ?? 1) - 1;
  replay(document.querySelector(rowSelector(ei, si)), "fx-up");
}

function openCard(model: Model, ei: number) {
  const draft = workoutDraft.get();
  if (!draft?.entries[ei]) return;
  withCards(model.settings, () => save(openEntry(draft, ei)));
  requestAnimationFrame(() => scrollToExercise(model.settings, draft.entries[ei]));
}

async function addExercisesTo(model: Model) {
  const ids = await pickExercises({ multi: true, title: t("wo.addExercises") });
  const draft = workoutDraft.get();
  if (!ids?.length || !draft) return;
  const exercises = ids.flatMap((id) => model.exerciseById.get(id) ?? []);
  const next = addExercises(draft, contextOf(model), exercises);
  save(next);
  const added = next.entries.slice(-exercises.length);
  for (const en of added) replay(cardOf(en), "fx-up");
  const first = added[0];
  if (first)
    setTimeout(() => cardOf(first)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
}

async function editPinNote(model: Model, id: string) {
  const exercise = model.exerciseById.get(id);
  if (!exercise) return;
  const value = await promptDialog({
    title: t("wo.pinTitle"),
    label: t("wo.pinLabel", { name: exercise.name }),
    value: exercise.myNote ?? "",
    placeholder: t("wo.pinPlaceholder"),
  });
  if (value === null) return;
  void store.put(
    { ...rawDoc("exercises", id), myNote: value.trim(), updatedAt: Date.now() },
    keyOf("exercises", id),
  );
  toast(t(value.trim() ? "wo.pinSaved" : "wo.pinRemoved"), "success");
}

async function rename() {
  const draft = workoutDraft.get();
  if (!draft) return;
  const value = await promptDialog({
    title: t("wo.renameTitle"),
    label: t("wo.name"),
    value: draft.name,
  });
  const current = workoutDraft.get();
  if (value?.trim() && current) save({ ...current, name: value.trim() });
}

const patchDraft = (patch: Partial<Draft>) => {
  const current = workoutDraft.get();
  if (current) workoutDraft.set({ ...current, ...patch });
};

function Details({ dialog, settings }: { dialog: Dialog<null>; settings: Settings }) {
  const draft = workoutDraft.get();
  return (
    <Modal dialog={dialog.id} title={t("wo.detailsTitle")} size="sm">
      <div className="form-grid">
        <label className="field">
          <span>{t("wo.bodyWeight", { unit: settings.unit })}</span>
          <input
            className="input"
            inputMode="decimal"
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

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

async function saveAsTemplate(model: Model, draft: Draft) {
  const value = await promptDialog({
    title: t("wo.saveTemplate"),
    label: t("wo.name"),
    value: draft.name || t("wo.templateDefault"),
    okLabel: t("wo.save"),
  });
  const name = value?.trim();
  if (!name) return;
  const same = model.templates.find((x) => norm(x.name) === norm(name));
  const now = Date.now();
  const exercises = draft.entries.map((en) => ({
    exerciseId: en.exerciseId,
    sets: Math.max(1, workSets(en).length || 3),
    reps: en.target.reps || String(en.sets.find((s) => s.reps)?.reps ?? "8-12"),
    restSec: en.target.restSec || model.settings.defaultRestSec,
    notes: "",
    uni: en.uni,
  }));
  void store.put(
    { name, exercises, createdAt: same ? same.createdAt : now, updatedAt: now },
    keyOf("templates", same ? same.id : newId()),
  );
  toast(t("wo.templateSaved", { name }), "success");
}

function cancel() {
  const draft = workoutDraft.get();
  if (!draft) return;
  save(null);
  toast(t(draft.editing ? "wo.discarded" : "wo.cancelled"), "info", {
    duration: 9000,
    action: {
      label: t("undo"),
      fn: () => {
        if (workoutDraft.get()) return toast(t("wo.otherRunning"), "warn");
        save(draft);
        goTab("training");
        toast(t("wo.restored"), "success");
      },
    },
  });
}

async function moreMenu(model: Model) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const key = await actionMenu(draft.name, [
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
  if (key === "rename") void rename();
  else if (key === "notes")
    void openDialog<null>((dialog) => <Details dialog={dialog} settings={model.settings} />);
  else if (key === "tpl") void saveAsTemplate(model, draft);
  else if (key === "cancel") cancel();
}

const kgOf = (settings: Settings, text: string) => {
  const v = parseNumber(text);
  return v === null ? null : Math.max(0, fromUnit(v, settings.unit));
};
const countOf = (text: string) => {
  const v = parseNumber(text);
  return v === null ? null : Math.max(0, Math.round(v));
};
const countText = (n: number | null) => (n === null ? "" : String(n));
const cleanCount = (text: string) => countText(countOf(text));

/** A number field that keeps what is typed ("62,") while the draft holds the parsed value. */
function NumberInput({
  value,
  canonical,
  onText,
  ...props
}: {
  value: string;
  canonical: (text: string) => string;
  onText: (text: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (canonical(text) !== value) setText(value);
  }
  return (
    <input
      {...props}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onText(event.target.value);
      }}
    />
  );
}

export function ActiveWorkout({ model, draft, f }: { model: Model; draft: Draft; f: Format }) {
  const { settings } = model;
  const stats = liveStats(draft);
  const open = openIndex(draft);
  const [lit, setLit] = useState<string | null>(null);
  const opened = useRef<string | null>(null);
  const openUid = draft.entries[open]?.uid ?? null;

  useLayoutEffect(() => {
    if (openUid && opened.current && openUid !== opened.current && motionFull(settings))
      replay(document.getElementById(`ex-${openUid}`), "fx-open");
    opened.current = openUid;
  }, [openUid, settings]);

  return (
    <>
      <div className="wo-head wo-simple">
        <div className="wo-main">
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="wo-title ellipsis">{draft.name}</div>
            <div className="wo-stats small dim">
              {draft.editing ? (
                <span>
                  {t("wo.editingOn", {
                    date: f.day(draft.date, { day: "2-digit", month: "2-digit", year: "2-digit" }),
                  })}
                </span>
              ) : (
                <span className="wo-timer" data-tick="wo">
                  <Elapsed since={draft.startedAt} />
                </span>
              )}
              <span>
                <i className="roll">{stats.done}</i>
                {`/${stats.total} ${t("wo.sets")}`}
              </span>
            </div>
          </div>
          <button
            className="btn-icon"
            data-act="woMore"
            aria-label={t("wo.more")}
            onClick={() => void moreMenu(model)}
          >
            <Icon name="dots" />
          </button>
          <button className="btn btn-primary" data-act="woFinish">
            <Icon name="check" />
            {` ${t(draft.editing ? "wo.save" : "wo.done")}`}
          </button>
        </div>
        <div className="wo-progress" style={{ width: "100%" }}>
          <i style={{ width: `${stats.total ? (stats.done / stats.total) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="wo-body">
        {draft.entries.length ? (
          draft.entries.map((en, ei) =>
            settings.collapse && ei !== open ? (
              <CollapsedCard key={en.uid} model={model} entry={en} index={ei} f={f} />
            ) : (
              <SimpleCard
                key={en.uid}
                model={model}
                draft={draft}
                index={ei}
                current={ei === open}
                f={f}
                lit={lit}
                onLight={setLit}
              />
            ),
          )
        ) : (
          <div className="card mb-12">
            <EmptyState icon="dumbbell" title={t("wo.emptyTitle")} text={t("wo.emptyText")} />
          </div>
        )}
        {stats.total && stats.done === stats.total ? (
          <button
            className="btn btn-primary btn-block btn-lg mb-12"
            id="woFinishEnd"
            data-act="woFinish"
          >
            <Icon name="check" />
            {` ${t(draft.editing ? "wo.saveChanges" : "wo.finish")}`}
          </button>
        ) : null}
        <div className="row mt-4" style={{ gap: 8 }}>
          <button
            className="btn btn-secondary btn-lg grow"
            data-act="woAddEx"
            onClick={() => void addExercisesTo(model)}
          >
            <Icon name="plus" />
            {` ${t("wo.addExercise")}`}
          </button>
          <button
            className="btn btn-secondary btn-lg"
            data-act="startCardio"
            aria-label={t("wo.addCardio")}
          >
            <Icon name="heart" />
            {` ${t("wo.cardio")}`}
          </button>
        </div>
      </div>
    </>
  );
}

function Elapsed({ since }: { since: number }) {
  return <>{formatClock((useClock() - since) / 1000)}</>;
}

function CollapsedCard({
  model,
  entry: en,
  index: ei,
  f,
}: {
  model: Model;
  entry: DraftEntry;
  index: number;
  f: Format;
}) {
  const kind = kindIn(model, en.exerciseId);
  const ws = workSets(en);
  const done = ws.filter((s) => s.done);
  const complete = en.sets.length > 0 && en.sets.every((s) => s.done);
  const weight = goalWeight(en);
  const sub = done.length
    ? done
        .map((s) =>
          kind === "sec"
            ? secText(s)
            : s.weightKg
              ? `${f.number(toUnit(s.weightKg, model.settings.unit))}×${repsText(s)}`
              : repsText(s),
        )
        .join(" · ")
    : `${ws.length} × ${goalReps(en, kind)}${kind === "sec" ? " s" : ""}${en.uni ? t("wo.perSide") : ""}${weight ? ` · ${f.weight(weight)}` : ""}`;
  return (
    <div className={`ex-card exc ${complete ? "complete" : ""}`} id={`ex-${en.uid}`}>
      <button
        className="exc-head"
        data-act="exOpen"
        data-ei={ei}
        aria-expanded="false"
        aria-label={t("wo.openExercise", { name: en.exerciseName })}
        onClick={() => openCard(model, ei)}
      >
        <span className="exc-idx">{complete ? <Icon name="check" /> : ei + 1}</span>
        <span className="grow" style={{ minWidth: 0 }}>
          <span className="exc-name">{en.exerciseName}</span>
          <span className="exc-sub">{sub}</span>
        </span>
        {complete ? null : <span className="exc-cnt">{`${done.length}/${ws.length}`}</span>}
        <Icon name="chevD" />
      </button>
    </div>
  );
}

function EntryNotes({
  model,
  entry: en,
  className,
}: {
  model: Model;
  entry: DraftEntry;
  className: string;
}) {
  const pinned = model.exerciseById.get(en.exerciseId)?.myNote;
  return (
    <>
      {pinned ? (
        <div className={className}>
          <button
            className="pin-note"
            data-act="pinNoteEdit"
            data-id={en.exerciseId}
            aria-label={t("wo.editNote")}
            onClick={() => void editPinNote(model, en.exerciseId)}
          >
            <Icon name="note" {...noteIcon} />
            {` ${pinned}`}
          </button>
        </div>
      ) : null}
      {[
        ["plan", en.target.notes],
        ["today", en.note],
      ].map(([key, note]) =>
        note ? (
          <div key={key} className={className}>
            <Icon name="note" {...noteIcon} />
            {` ${note}`}
          </div>
        ) : null,
      )}
    </>
  );
}

function SimpleCard({
  model,
  draft,
  index: ei,
  current,
  f,
  lit,
  onLight,
}: {
  model: Model;
  draft: Draft;
  index: number;
  current: boolean;
  f: Format;
  lit: string | null;
  onLight: (key: string | null) => void;
}) {
  const { settings } = model;
  const en = draft.entries[ei];
  if (!en) return null;
  const ctx = contextOf(model);
  const kind = kindIn(model, en.exerciseId);
  const last = settings.showLast ? lastSession(draft, ctx, en.exerciseId) : undefined;
  const ws = workSets(en);
  const doneN = ws.filter((s) => s.done).length;
  const complete = en.sets.length > 0 && en.sets.every((s) => s.done);
  const rpe = settings.rpeColumn;
  const uni = en.uni;
  const generic = t(kind === "sec" ? "wo.secShort" : "wo.repsShort");
  const unitHead = kind === "kg" ? settings.unit : `+${settings.unit}`;
  const fill = Boolean(last);
  const canFill = fill ? fillable(draft, ctx, ei) : [];
  const nextSet = current ? en.sets.findIndex((s) => !s.done) : -1;
  const fixed = en.sets.flatMap((s, i) =>
    s.fix && !s.warmup ? [en.sets.slice(0, i + 1).filter((x) => !x.warmup).length] : [],
  );
  const countKey = (right: boolean) =>
    kind === "sec" ? (right ? "durationSecR" : "durationSec") : right ? "repsR" : "reps";
  const change = (si: number, field: "weightKg" | "count" | "countR", text: string) => {
    const live = workoutDraft.get();
    if (!live) return;
    workoutDraft.set(
      field === "weightKg"
        ? setValue(live, ei, si, "weightKg", kgOf(settings, text))
        : setValue(live, ei, si, countKey(field === "countR"), countOf(text)),
    );
  };
  const weightText = (text: string) => inputWeight(settings, kgOf(settings, text));
  const numbers = setNumbers(en.sets);
  return (
    <div
      className={`ex-card ex-open${current ? " ex-cur" : ""} exs ${complete ? "complete" : ""}`}
      id={`ex-${en.uid}`}
    >
      <div className="exs-head">
        <div className="grow" style={{ minWidth: 0 }}>
          <button
            className="ex-name"
            data-act="openExercise"
            data-id={en.exerciseId}
            onClick={() => void openExerciseDetail(en.exerciseId)}
          >
            {en.exerciseName}
          </button>
          <button
            className="exs-goal"
            data-act="goalEdit"
            data-ei={ei}
            aria-label={t("wo.editGoal")}
          >
            {goalText(en, kind, f, true)}
          </button>
        </div>
        <span className={`exs-count ${complete ? "ok" : ""}`}>
          {complete ? (
            <Icon name="check" />
          ) : (
            <>
              <i className="roll">{doneN}</i>
              {`/${ws.length}`}
            </>
          )}
        </span>
        <button
          className="btn-icon"
          data-act="exMenu"
          data-ei={ei}
          aria-label={t("wo.exerciseOptions")}
        >
          <Icon name="dots" />
        </button>
      </div>
      {en.formFix ? (
        <div className="exs-last fix-line">
          <Icon name="refresh" size={13} style={smallIcon} />
          {` ${en.formFix.note ? t("wo.formFixNote", { note: en.formFix.note }) : t("wo.formFix")}`}
        </div>
      ) : null}
      {fixed.length ? (
        <div className="exs-last fix-line">
          <Icon name="refresh" size={13} style={smallIcon} />
          {` ${t("wo.fixSets", { list: fixed.join(", ") })}`}
        </div>
      ) : null}
      <EntryNotes model={model} entry={en} className="exs-last" />
      <div className={`exs-sets ${rpe ? "rpe" : ""} ${uni ? "uni" : ""} ${fill ? "fill" : ""}`}>
        <div className="set-head">
          <span />
          <span>{unitHead}</span>
          {uni ? (
            <>
              <span>{t("wo.left")}</span>
              <span>{t("wo.right")}</span>
            </>
          ) : (
            <span>{generic}</span>
          )}
          {rpe ? <span>RPE</span> : null}
          {fill ? <span /> : null}
          <span />
        </div>
        {en.sets.map((s, si) => {
          const num = numbers[si] ?? "W";
          const hints = hintsFor(draft, ctx, ei, si);
          const d = { "data-ei": ei, "data-si": si };
          const key = `${ei}:${si}`;
          const fix = s.fix && !s.warmup;
          const count = kind === "sec" ? s.durationSec : s.reps;
          const countR = kind === "sec" ? s.durationSecR : s.repsR;
          const light = () => {
            if (lit !== key) onLight(key);
            const now = workoutDraft.get();
            if (now && (now.selected?.entry !== ei || now.selected.set !== si))
              workoutDraft.set({ ...now, selected: { entry: ei, set: si } });
          };
          return (
            <div
              key={s.uid}
              className={`set-row ${s.done ? "done" : ""}${si === nextSet ? " set-next" : ""}${lit === key ? " sel" : ""}`}
              {...d}
            >
              <button
                className={`set-num ${s.warmup ? "warm" : fix ? "fix" : (s.kind ?? "")}`}
                data-act="setMenu"
                {...d}
                aria-label={t(fix ? "wo.setOptionsFix" : "wo.setOptions", { n: num })}
              >
                {num}
                {fix ? (
                  <i>
                    <Icon name="refresh" />
                  </i>
                ) : !s.warmup && s.kind ? (
                  <i>{s.kind === "drop" ? "D" : "F"}</i>
                ) : null}
              </button>
              <NumberInput
                className="set-in"
                inputMode="decimal"
                data-in="setW"
                {...d}
                value={inputWeight(settings, s.weightKg)}
                placeholder={hints.weightKg ? inputWeight(settings, hints.weightKg) : unitHead}
                aria-label={t("wo.weight")}
                enterKeyHint="next"
                onFocus={light}
                canonical={weightText}
                onText={(text) => change(si, "weightKg", text)}
              />
              <NumberInput
                className="set-in"
                inputMode="numeric"
                data-in="setB"
                {...d}
                value={countText(count)}
                placeholder={hints.count ? String(hints.count) : generic}
                aria-label={t(
                  kind === "sec"
                    ? uni
                      ? "wo.secondsLeft"
                      : "wo.seconds"
                    : uni
                      ? "wo.repsLeft"
                      : "wo.reps",
                )}
                enterKeyHint={uni ? "next" : "done"}
                onFocus={light}
                canonical={cleanCount}
                onText={(text) => change(si, "count", text)}
              />
              {uni ? (
                <NumberInput
                  className="set-in"
                  inputMode="numeric"
                  data-in="setBR"
                  {...d}
                  value={countText(countR)}
                  placeholder={hints.countR !== null ? String(hints.countR) : generic}
                  aria-label={t(kind === "sec" ? "wo.secondsRight" : "wo.repsRight")}
                  enterKeyHint="done"
                  onFocus={light}
                  canonical={cleanCount}
                  onText={(text) => change(si, "countR", text)}
                />
              ) : null}
              {rpe ? (
                <Dropdown
                  className="set-rpe"
                  value={s.rpe === null ? "" : String(s.rpe)}
                  options={rpeValues}
                  label={(v) => (v ? f.number(Number(v)) : "RPE")}
                  ariaLabel="RPE"
                  onChange={(v) => {
                    const now = workoutDraft.get();
                    if (now) workoutDraft.set(setValue(now, ei, si, "rpe", v ? Number(v) : null));
                  }}
                />
              ) : null}
              {fill ? (
                canFill[si] ? (
                  <button
                    className="set-fill"
                    data-act="setFill"
                    {...d}
                    aria-label={t("wo.fill")}
                    title={t("wo.fillTitle")}
                    onClick={() => fillAt(model, ei, si)}
                  >
                    <Icon name="fillIn" />
                  </button>
                ) : (
                  <span />
                )
              ) : null}
              <button
                className="set-check"
                data-act="setDone"
                {...d}
                aria-label={t(s.done ? "wo.setUndo" : "wo.setDone")}
                onClick={() => {
                  onLight(null);
                  completeAt(model, ei, si);
                }}
              >
                <Icon name="check" />
              </button>
            </div>
          );
        })}
      </div>
      <button
        className="exs-add"
        data-act="setAdd"
        data-ei={ei}
        onClick={() => {
          onLight(null);
          addSetAt(model, ei);
        }}
      >
        <Icon name="plus" />
        {` ${t("wo.set")}`}
      </button>
    </div>
  );
}

/** Set labels: "W" for warm-ups, work sets counted from 1. */
const setNumbers = (sets: readonly DraftSet[]) => {
  let n = 0;
  return sets.map((s) => (s.warmup ? "W" : ++n));
};

const ringLength = 2 * Math.PI * 17;
const bigRingLength = 2 * Math.PI * 120;

function restLabel(draft: Draft) {
  const sel = draft.selected;
  const en = sel ? draft.entries[sel.entry] : undefined;
  return sel && en ? t("rest.next", { name: en.exerciseName, n: sel.set + 1 }) : "";
}

const restText = (left: number) => (left > 0 ? formatClock(Math.ceil(left)) : t("rest.go"));
const restFraction = (draft: Draft, left: number) =>
  Math.min(1, Math.max(0, left / (draft.rest?.total ?? 1)));

function adjust(delta: number) {
  const draft = workoutDraft.get();
  if (draft) workoutDraft.set(adjustRest(draft, delta, Date.now()));
}
function skip() {
  const draft = workoutDraft.get();
  if (draft) workoutDraft.set(stopRest(draft));
}

function RestBig({ dialog }: { dialog: Dialog<null> }) {
  const now = useClock();
  const live = workoutDraft.get();
  const [last, setLast] = useState(live);
  if (live?.rest && live !== last) setLast(live);
  const draft = live?.rest ? live : last;
  const resting = Boolean(live?.rest);
  const { close } = dialog;
  useEffect(() => {
    if (!resting) close();
  }, [resting, close]);
  if (!draft) return null;
  const left = restLeft(draft, now) ?? 0;
  const ending = left > 0 && left <= 3.05;
  return (
    <Modal dialog={dialog.id} title={t("rest.label")} size="sm">
      <div className={`rest-big${ending ? " ending" : ""}`}>
        <div className="rest-ring">
          <svg viewBox="0 0 280 280">
            <circle className="ring-bg" cx="140" cy="140" r="120" fill="none" strokeWidth="14" />
            <circle
              id="restRing"
              className="ring-fg"
              cx="140"
              cy="140"
              r="120"
              fill="none"
              strokeWidth="14"
              strokeDasharray={bigRingLength}
              data-len={bigRingLength}
              style={{ strokeDashoffset: String(bigRingLength * (1 - restFraction(draft, left))) }}
            />
          </svg>
          <div className="ring-txt">
            <b id="restBigTxt">{restText(left)}</b>
            <span className="dim small">{restLabel(draft)}</span>
          </div>
        </div>
        <div className="row" style={{ width: "100%" }}>
          <button
            className="btn btn-secondary grow"
            data-act="restAdj"
            data-d="-15"
            onClick={() => adjust(-15)}
          >
            {t("rest.less")}
          </button>
          <button
            className="btn btn-secondary grow"
            data-act="restAdj"
            data-d="15"
            onClick={() => adjust(15)}
          >
            {t("rest.more")}
          </button>
          <button
            className="btn btn-secondary grow"
            data-act="restAdj"
            data-d="60"
            onClick={() => adjust(60)}
          >
            {t("rest.minute")}
          </button>
        </div>
        <button className="btn btn-primary btn-block btn-lg" data-act="restSkip" onClick={skip}>
          <Icon name="skip" />
          {` ${t("rest.skip")}`}
        </button>
      </div>
    </Modal>
  );
}

const openBig = () => void openDialog<null>((dialog) => <RestBig dialog={dialog} />);

function DockBox({ draft, left, leaving }: { draft: Draft; left: number; leaving: boolean }) {
  const ending = left > 0 && left <= 3.05;
  return (
    <div
      className={`rest-dock${left <= 0 ? " done" : ""}${ending ? " ending" : ""}${leaving ? " leaving" : ""}`}
      id={leaving ? undefined : "restBox"}
      role="group"
      aria-label={t("rest.label")}
    >
      <div className="rest-row">
        <button
          className="rest-mini"
          data-act="restBig"
          aria-label={t("rest.big")}
          onClick={openBig}
        >
          <svg viewBox="0 0 40 40">
            <circle className="ring-bg" cx="20" cy="20" r="17" fill="none" strokeWidth="4" />
            <circle
              id="restMini"
              className="ring-fg"
              cx="20"
              cy="20"
              r="17"
              fill="none"
              strokeWidth="4"
              strokeDasharray={ringLength}
              data-len={ringLength}
              style={{ strokeDashoffset: String(ringLength * (1 - restFraction(draft, left))) }}
            />
          </svg>
        </button>
        <button
          className="rest-time"
          data-act="restBig"
          id="restTime"
          aria-label={t("rest.big")}
          onClick={openBig}
        >
          {restText(left)}
        </button>
        <div className="rest-label">
          <span id="restLbl">{restLabel(draft)}</span>
        </div>
        <button
          className="btn btn-sm btn-secondary"
          data-act="restAdj"
          data-d="-15"
          onClick={() => adjust(-15)}
        >
          −15
        </button>
        <button
          className="btn btn-sm btn-secondary"
          data-act="restAdj"
          data-d="15"
          onClick={() => adjust(15)}
        >
          +15
        </button>
        <button className="btn-icon" data-act="restSkip" aria-label={t("rest.skip")} onClick={skip}>
          <Icon name="x" />
        </button>
      </div>
    </div>
  );
}

/** The rest bar above the navigation: counts down, warns, rings at zero and slides away when stopped. */
export function RestDock({ draft, settings }: { draft: Draft | null; settings: Settings }) {
  const now = useClock();
  const left = draft ? restLeft(draft, now) : null;
  const [leaving, setLeaving] = useState<Draft | null>(null);
  const [shown, setShown] = useState<Draft | null>(null);
  const fired = useRef({ warn: 0, done: 0 });
  const box = useRef<HTMLDivElement>(null);
  const active = draft?.rest ? draft : null;
  if (active !== shown) {
    if (!active && shown && motionFull(settings)) setLeaving(shown);
    setShown(active);
  }

  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => setLeaving(null), 300);
    return () => clearTimeout(timer);
  }, [leaving]);

  const endsAt = draft?.rest?.endsAt ?? 0;
  const resting = endsAt > 0;
  useEffect(() => {
    document.body.classList.toggle("has-rest", resting);
    if (resting) replay(box.current?.querySelector("#restBox") ?? null, "fx-rest-in");
  }, [resting]);

  useEffect(() => {
    if (!draft?.rest || left === null) return;
    const warn = settings.restWarnSec;
    if (
      warn &&
      left > 0 &&
      left <= warn &&
      draft.rest.total > warn + 1 &&
      fired.current.warn !== endsAt
    ) {
      fired.current.warn = endsAt;
      playSound(settings, "warn");
      vibrate(settings, 80);
    }
    if (left <= 0 && fired.current.done !== endsAt) {
      fired.current.done = endsAt;
      replay(document.getElementById("restBox"), "fx-nudge");
      vibrate(settings, [220, 120, 220, 120, 400]);
      playSound(settings, settings.restSound);
      const sel = draft.selected;
      const en = sel ? draft.entries[sel.entry] : undefined;
      const next =
        sel && en ? t("rest.nextSet", { name: en.exerciseName, n: sel.set + 1 }) : t("rest.onward");
      toast(t("rest.over", { next }), "success", { cat: "workout" });
    }
    if (left < -60) skip();
  }, [draft, left, endsAt, settings]);

  return (
    <div id="restDock" ref={box}>
      {active && left !== null ? <DockBox draft={active} left={left} leaving={false} /> : null}
      {leaving ? <DockBox draft={leaving} left={restLeft(leaving, now) ?? 0} leaving /> : null}
    </div>
  );
}
