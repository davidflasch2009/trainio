import { dayNumber, formatClock, isoDate } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import {
  addExercises,
  addSet,
  autoSelect,
  cardioTotals,
  completeSet,
  entryFor,
  draftFromWorkout,
  fillFromLast,
  goalWeight,
  liveStats,
  openEntry,
  openIndex,
  startDraft,
  type Draft,
  type DraftEntry,
  type DraftSet,
} from "@trainio/core/draft";
import { kmhValid } from "@trainio/core/analytics";
import {
  cardioOf,
  kindOf,
  type Cardio,
  type Exercise,
  type ExerciseKind,
} from "@trainio/core/exercises";
import { formatter } from "@trainio/core/format";
import type { Format } from "@trainio/core/format";
import { recentBodyWeight, type Model } from "@trainio/core/model";
import { feature, type Settings } from "@trainio/core/settings";
import { newId } from "@trainio/core/store";
import type { Template } from "@trainio/core/templates";
import { fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import { flushSync } from "react-dom";
import { nf } from "./charts.tsx";
import { actionMenu, Modal, promptDialog, type Dialog } from "./dialogs.tsx";
import { vibrate } from "./feedback.ts";
import { pickExercises } from "./picker.tsx";
import { rawDoc, store, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { goTab, language, motionFull, relDays, replay, t } from "./ui.tsx";
import { contextOf } from "./workout-context.ts";

export const save = (next: Draft | null) => flushSync(() => workoutDraft.set(next));

/** Whether the running workout shows one exercise at a time. */
export const focusShown = (model: Model, draft: Draft) =>
  model.settings.focusView && feature(model.settingsFields, "f_focus") && draft.entries.length > 0;
export const kindIn = (model: Model, id: string) => kindOf(model.exerciseById.get(id));
export const workSets = (en: DraftEntry) => en.sets.filter((s) => !s.warmup);
export const column = () => document.querySelector<HTMLElement>(".main-col");
export const cardOf = (en: DraftEntry) => document.getElementById(`ex-${en.uid}`);
export const rowSelector = (ei: number, si: number) => `.set-row[data-ei="${ei}"][data-si="${si}"]`;

/** A weight for an input field: in the user's unit, with a decimal comma. */
export const inputWeight = (settings: Settings, kg: number | null) =>
  kg === null
    ? ""
    : String(
        Math.round(toUnit(kg, settings.unit) * (settings.unit === "lb" ? 10 : 100)) /
          (settings.unit === "lb" ? 10 : 100),
      ).replace(".", ",");
export const repsText = (s: DraftSet) =>
  s.repsR !== null ? `${s.reps ?? 0}/${s.repsR}` : `${s.reps ?? "–"}`;
export const secText = (s: DraftSet) =>
  s.durationSecR !== null
    ? `${formatClock(s.durationSec ?? 0)}/${formatClock(s.durationSecR)}`
    : formatClock(s.durationSec ?? 0);

export function goalReps(en: DraftEntry, kind: ExerciseKind) {
  if (en.target.reps) return en.target.reps.replace("-", "–");
  const s = workSets(en).find((x) => (kind === "sec" ? x.durationSec : x.reps) !== null);
  return s ? String(kind === "sec" ? s.durationSec : s.reps) : "–";
}
/** "2 × 4–8 per side · 82.5 kg ↑" – the arrow marks a suggested increase. */
/** Short text of cardio: "30 min · 3,20 km · 6,4 km/h · Stufe 8". */
export function cardioText(
  f: Format,
  x: { seconds: number; km: number; level: number | null },
  info: Cardio,
) {
  const parts: string[] = [];
  if (x.seconds)
    parts.push(x.seconds % 60 ? `${formatClock(x.seconds)} min` : f.duration(x.seconds));
  if (x.km) parts.push(`${nf(x.km, x.km < 100 ? 2 : 1)} km`);
  if (x.km && x.seconds && kmhValid(x.km, x.seconds))
    parts.push(`${nf(x.km / (x.seconds / 3600), 1)} km/h`);
  if (x.level !== null && info.level)
    parts.push(
      `${t(`level.${info.level}`)} ${nf(x.level, 1)}${info.level === "incline" ? " %" : info.level === "weight" ? " kg" : ""}`,
    );
  return parts.join(" · ") || "–";
}

export const cardioGoal = (en: DraftEntry) => {
  const minutes = parseNumber(en.target.reps);
  return minutes ? t("cd.goal", { n: nf(minutes, 0) }) : "";
};

/** The running total under a cardio card; one section only when it yields a speed. */
export function cardioSum(f: Format, en: DraftEntry, info: Cardio) {
  const total = cardioTotals(en.sets.map((s) => ({ ...s, done: true })));
  if (!total.seconds && !total.km) return "";
  if (en.sets.length < 2 && !(info.mode === "dist" && total.kmh)) return "";
  const text = cardioText(
    f,
    { seconds: total.seconds, km: info.mode === "dist" ? total.km : 0, level: null },
    info,
  );
  return en.sets.length > 1 ? t("cd.sum", { text }) : text;
}

/** A duration for the minutes field: whole minutes as "30", else "30:15". */
export const minutesText = (seconds: number | null) =>
  seconds === null ? "" : seconds % 60 ? formatClock(seconds) : String(Math.round(seconds / 60));

export async function startCardio(model: Model) {
  const uses = new Map<string, { count: number; day: number }>();
  for (const row of model.index.rows)
    for (const id of Object.keys(row.cardioBy))
      uses.set(id, { count: (uses.get(id)?.count ?? 0) + 1, day: row.day });
  const use = (id: string) => uses.get(id) ?? { count: 0, day: 0 };
  const recent = model.exercises
    .filter((e) => kindOf(e) === "cardio" && uses.has(e.id))
    .sort((a, b) => use(b.id).day - use(a.id).day || use(b.id).count - use(a.id).count)
    .slice(0, 5);
  const f = formatter(language, model.settings.unit);
  const today = dayNumber(isoDate());
  const running = workoutDraft.get();
  const key = await actionMenu(t(running ? "wo.addCardio" : "cd.start"), [
    ...recent.map((e) => {
      const last = model.index.sessions.get(e.id)?.at(-1);
      return {
        key: e.id,
        label: e.name,
        sub:
          last?.kind === "cardio"
            ? t("cd.lastUsed", {
                when: relDays(last.day, today),
                text: cardioText(
                  f,
                  { seconds: last.seconds, km: last.km, level: null },
                  cardioOf(e),
                ),
              })
            : "",
        icon: "heart" as const,
      };
    }),
    { key: "__all", label: t(recent.length ? "cd.other" : "cd.choose"), icon: "list" },
  ]);
  if (!key) return;
  const id =
    key === "__all"
      ? (await pickExercises({ multi: false, title: t("cd.pickTitle"), category: "cardio" }))?.[0]
      : key;
  const exercise = id ? model.exerciseById.get(id) : undefined;
  if (!exercise) return;
  const draft = workoutDraft.get();
  if (!draft) return startWorkout(model, { name: exercise.name, exercises: [exercise] });
  const entry = entryFor(exercise, {}, contextOf(model));
  save(autoSelect({ ...draft, entries: [...draft.entries, entry], open: draft.entries.length }));
  goTab("training");
  setTimeout(() => cardOf(entry)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
}

export function goalText(en: DraftEntry, kind: ExerciseKind, f: Format, arrow: boolean) {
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

/** Repeats a saved workout as a new one, or reopens it for editing its sets. */
export function loadWorkout(model: Model, id: string, mode: "edit" | "repeat") {
  const fields = model.workoutFields.get(id);
  if (!fields) return;
  if (workoutDraft.get()) return toast(t("wo.finishFirst"), "warn");
  save(draftFromWorkout(id, fields, mode, contextOf(model)));
  goTab("training", "fx-zoom-in");
}

/** Lets cards that grow or shrink glide to their new height instead of jumping. */
export const cardDelta = new Map<string, number>();
export const cards = () => [...document.querySelectorAll<HTMLElement>(".wo-body .ex-card")];
export function withCards(settings: Settings, run: () => void) {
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

export function scrollToExercise(settings: Settings, en: DraftEntry | undefined) {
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
export function revealAboveDock(settings: Settings, draft: Draft) {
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

export const problemText = {
  duration: "wo.needDuration",
  weight: "wo.needWeight",
  reps: "wo.needReps",
  seconds: "wo.needSeconds",
} as const;

export function completeAt(model: Model, ei: number, si: number) {
  const draft = workoutDraft.get();
  const en = draft?.entries[ei];
  if (!draft || !en) return;
  const { settings } = model;
  const result = completeSet(draft, contextOf(model), ei, si);
  if (result.problem) {
    save(result.draft);
    toast(t(problemText[result.problem]), "warn");
    const field =
      result.problem === "weight" ? "setW" : result.problem === "duration" ? "cdDur" : "setB";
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
  if (focusShown(model, result.draft)) {
    if (result.draft.focus !== ei) column()?.scrollTo({ top: 0, behavior: "smooth" });
    else if (!result.exerciseDone && settings.autoScroll)
      requestAnimationFrame(() => revealAboveDock(settings, result.draft));
    return;
  }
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

export function fillAt(model: Model, ei: number, si?: number) {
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

export function addSetAt(model: Model, ei: number) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const next = addSet(draft, contextOf(model), ei);
  withCards(model.settings, () => save(next));
  const si = (next.entries[ei]?.sets.length ?? 1) - 1;
  replay(
    document.querySelector(`${rowSelector(ei, si)}, .fc-pill[data-ei="${ei}"][data-si="${si}"]`),
    "fx-up",
  );
}

export function openCard(model: Model, ei: number) {
  const draft = workoutDraft.get();
  if (!draft?.entries[ei]) return;
  withCards(model.settings, () => save(openEntry(draft, ei)));
  requestAnimationFrame(() => scrollToExercise(model.settings, draft.entries[ei]));
}

export async function addExercisesTo(model: Model) {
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

export async function editPinNote(model: Model, id: string) {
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

export async function rename() {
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

export const patchDraft = (patch: Partial<Draft>) => {
  const current = workoutDraft.get();
  if (current) workoutDraft.set({ ...current, ...patch });
};

export function Details({ dialog, settings }: { dialog: Dialog<null>; settings: Settings }) {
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

export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export async function saveAsTemplate(model: Model, draft: Draft) {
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

export function cancel() {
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
