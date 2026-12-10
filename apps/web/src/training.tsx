import { formatClock } from "@trainio/core/dates";
import type { Draft } from "@trainio/core/draft";
import type { Format } from "@trainio/core/format";
import { keyOf, type Fields } from "@trainio/core/docs";
import { isUnilateral, kindOf, muscles, type Muscle } from "@trainio/core/exercises";
import { categoryLabel, muscleLabel, type Key } from "@trainio/core/i18n";
import type { Model } from "@trainio/core/model";
import {
  analyzePlan,
  majorMuscles,
  maxDayMinutes,
  maxDaySets,
  type Balance,
} from "@trainio/core/plans";
import { newId } from "@trainio/core/store";
import {
  mondayIndex,
  templateMinutes,
  templateSets,
  type Plan,
  type Template,
} from "@trainio/core/templates";
import { useRef, useState, type ReactNode } from "react";
import { nf } from "./charts.tsx";
import { actionMenu, Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { pickExercises } from "./picker.tsx";
import { rawDoc, saveSettings, store, uiState, useModel, type UiState } from "./store.ts";
import { toast, withUndo } from "./toast.tsx";
import { Dropdown, EmptyState, InfoBtn, smallIcon, t } from "./ui.tsx";
import { History } from "./history.tsx";
import { ActiveWorkout } from "./workout.tsx";
import { startWorkout } from "./workout-actions.tsx";

const days = [0, 1, 2, 3, 4, 5, 6] as const;
const weekdayKeys = [
  "weekday.0",
  "weekday.1",
  "weekday.2",
  "weekday.3",
  "weekday.4",
  "weekday.5",
  "weekday.6",
] as const satisfies readonly Key[];
/** Short weekday names, Monday first (the stored `wd.*` keys start on Sunday). */
const shortKeys = [
  "wd.1",
  "wd.2",
  "wd.3",
  "wd.4",
  "wd.5",
  "wd.6",
  "wd.0",
] as const satisfies readonly Key[];
const weekday = (i: number) => t(weekdayKeys[i] ?? "weekday.0");
const wd = (i: number) => t(shortKeys[i] ?? "wd.1");
const muscleName = (name: string) => {
  const muscle = muscles.find((m) => m === name);
  return muscle ? muscleLabel(t, muscle) : name;
};

const isCardioIn = (model: Model) => (id: string) =>
  kindOf(model.exerciseById.get(id)) === "cardio";
const minutesOf = (model: Model, template: Template) =>
  templateMinutes(template, isCardioIn(model), model.settings.defaultRestSec);
const plannedTemplate = (model: Model, id: string | null) =>
  id ? (model.templateById.get(id) ?? null) : null;

/** A copy of a stored document's fields, for duplicating it under a new id. */
const copyFields = (fields: Fields | undefined): Fields => (fields ? structuredClone(fields) : {});

export function Tabs<K extends string>({
  items,
  current,
  panel,
  label,
  className = "seg",
  onPick,
}: {
  items: readonly (readonly [K, string])[];
  current: K;
  panel: string;
  label: string;
  className?: string;
  onPick: (key: K) => void;
}) {
  return (
    <div className={className} role="tablist" aria-label={label}>
      {items.map(([k, l]) => {
        const on = k === current;
        return (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${panel}-${k}`}
            aria-selected={on}
            aria-controls={panel}
            tabIndex={on ? 0 : -1}
            className={on ? "active" : ""}
            data-v={k}
            onClick={() => onPick(k)}
            onKeyDown={(event) => {
              const keys = items.map(([key]) => key);
              const i = keys.indexOf(k);
              const next =
                event.key === "ArrowRight"
                  ? keys[(i + 1) % keys.length]
                  : event.key === "ArrowLeft"
                    ? keys[(i - 1 + keys.length) % keys.length]
                    : event.key === "Home"
                      ? keys[0]
                      : event.key === "End"
                        ? keys.at(-1)
                        : undefined;
              if (next === undefined) return;
              event.preventDefault();
              onPick(next);
              requestAnimationFrame(() => document.getElementById(`tab-${panel}-${next}`)?.focus());
            }}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function Training({
  model,
  ui,
  today,
  draft,
  f,
  now,
}: {
  model: Model;
  ui: UiState;
  today: number;
  draft: Draft | null;
  f: Format;
  now: number;
}) {
  const sub = ui.trainSub;
  if (draft) return <ActiveWorkout model={model} draft={draft} f={f} />;
  return (
    <>
      <Tabs
        items={[
          ["plans", t("train.plans")],
          ["history", t("train.history")],
        ]}
        current={sub}
        panel="trainBody"
        label={t("train.label")}
        className="seg mb-12"
        onPick={(trainSub) => uiState.set({ ...ui, trainSub })}
      />
      <div id="trainBody" role="tabpanel" aria-labelledby={`tab-trainBody-${sub}`}>
        {sub === "plans" ? (
          <Plans model={model} today={today} />
        ) : (
          <History model={model} ui={ui} f={f} now={now} />
        )}
      </div>
    </>
  );
}

function Plans({ model, today }: { model: Model; today: number }) {
  const templates = model.templates;
  const plan = model.activePlan;
  const others = model.plans.filter((x) => !plan || x.id !== plan.id);
  const td = mondayIndex(today);
  return (
    <>
      <div className="section-head" style={{ marginTop: 4 }}>
        <h2>{t("plan.title")}</h2>
        {plan ? (
          <span className="row" style={{ gap: 14 }}>
            <button
              className="link-btn"
              data-act="planAnalyze"
              onClick={() => openPlanAnalysis(plan)}
            >
              {t("plan.analyze")}
            </button>
            <button
              className="link-btn"
              data-act="planEdit"
              onClick={() => void openScheduleEditor(plan)}
            >
              {t("plan.edit")}
            </button>
          </span>
        ) : null}
      </div>
      {plan ? (
        <div className="card">
          <b className="ellipsis" style={{ display: "block" }}>
            {plan.name}
          </b>
          <div className="week-plan mt-12">
            {days.map((i) => {
              const tpl = plannedTemplate(model, plan.schedule[i] ?? null);
              return (
                <button
                  key={i}
                  className={`wp-day ${i === td ? "today" : ""} ${tpl ? "has" : ""}`}
                  data-act={tpl ? "tplMenu" : "planEdit"}
                  aria-label={`${weekday(i)}: ${tpl ? tpl.name : t("plan.restDay")}`}
                  onClick={() =>
                    tpl ? void templateMenu(model, tpl) : void openScheduleEditor(plan)
                  }
                >
                  <span>{wd(i)}</span>
                  <b>{tpl ? tpl.name : "–"}</b>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="card">
          {templates.length ? (
            <EmptyState icon="calendar" title={t("plan.noneTitle")} text={t("plan.noneText")}>
              <button className="btn btn-primary" data-act="planNew" onClick={() => newPlan(model)}>
                <Icon name="calendar" />
                {` ${t("plan.create")}`}
              </button>
            </EmptyState>
          ) : (
            <EmptyState icon="calendar" title={t("plan.noneTitle")} text={t("plan.noneTextFirst")}>
              <button
                className="btn btn-primary"
                data-act="tplNew"
                onClick={() => void openTemplateEditor(null)}
              >
                <Icon name="plus" />
                {` ${t("tpl.createFirst")}`}
              </button>
            </EmptyState>
          )}
        </div>
      )}
      {others.length ? (
        <div className="list mt-12">
          {others.map((o) => (
            <div key={o.id} className="list-item">
              <span className="li-main">
                <span className="li-title">{o.name}</span>
                <div className="li-sub">
                  {days
                    .flatMap((i) => (plannedTemplate(model, o.schedule[i] ?? null) ? [wd(i)] : []))
                    .join(" · ") || t("plan.noDays")}
                </div>
              </span>
              <button
                className="btn btn-secondary btn-sm"
                data-act="planActivate"
                onClick={() => activatePlan(o.id)}
              >
                {t("plan.activate")}
              </button>
              <button
                className="btn-icon"
                data-act="planMenu"
                aria-label={t("plan.menu")}
                onClick={() => void planMenu(model, o)}
              >
                <Icon name="dots" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {plan ? (
        <div className="row mt-8">
          <button
            className="btn btn-ghost btn-sm"
            data-act="planNew"
            onClick={() => newPlan(model)}
          >
            <Icon name="plus" />
            {` ${t("plan.another")}`}
          </button>
          <span className="grow" />
          <button
            className="btn btn-ghost btn-sm"
            data-act="planMenu"
            onClick={() => void planMenu(model, plan)}
          >
            <Icon name="dots" />
            {` ${t("plan.options")}`}
          </button>
        </div>
      ) : null}

      <div className="section-head">
        <h2>{t("tpl.mine")}</h2>
        {templates.length ? (
          <button
            className="link-btn"
            data-act="tplNew"
            onClick={() => void openTemplateEditor(null)}
          >
            <Icon name="plus" size={15} style={smallIcon} />
            {` ${t("tpl.new")}`}
          </button>
        ) : null}
      </div>
      {templates.length ? (
        <div className="col" style={{ gap: 10 }}>
          {templates.map((tpl) => (
            <TemplateCard key={tpl.id} model={model} template={tpl} plan={plan} />
          ))}
        </div>
      ) : (
        <div className="card">
          <EmptyState icon="dumbbell" title={t("tpl.noneTitle")} text={t("tpl.noneText")}>
            <button
              className="btn btn-primary"
              data-act="tplNew"
              onClick={() => void openTemplateEditor(null)}
            >
              <Icon name="plus" />
              {` ${t("tpl.create")}`}
            </button>
          </EmptyState>
        </div>
      )}
    </>
  );
}

function TemplateCard({
  model,
  template,
  plan,
}: {
  model: Model;
  template: Template;
  plan: Plan | null;
}) {
  const planned = plan ? days.filter((i) => plan.schedule[i] === template.id).map(wd) : [];
  const minutes = t("tpl.minutes", { minutes: minutesOf(model, template) });
  return (
    <div className="card tpl-card">
      <div className="row top">
        <div className="grow" style={{ minWidth: 0 }}>
          <h3 className="ellipsis">{template.name}</h3>
          <p className="small dim mt-8">
            {planned.length ? (
              <>
                {`${minutes} · `}
                <span className="accent bold">{planned.join(", ")}</span>
              </>
            ) : (
              minutes
            )}
          </p>
        </div>
        <button
          className="btn-icon"
          data-act="tplMenu"
          aria-label={t("tpl.options")}
          onClick={() => void templateMenu(model, template)}
        >
          <Icon name="dots" />
        </button>
      </div>
    </div>
  );
}

const activatePlan = (id: string) => {
  void saveSettings({ activePlanId: id });
  toast(t("plan.activated"), "success");
};

function newPlan(model: Model) {
  if (!model.templates.length) {
    toast(t("plan.workoutFirst"), "info", { cat: "always" });
    void openTemplateEditor(null);
    return;
  }
  void openScheduleEditor(null);
}

function duplicate(collection: "templates" | "plans", id: string, name: string) {
  const now = Date.now();
  void store.put(
    {
      ...copyFields(rawDoc(collection, id)),
      name: t("copyOf", { name }),
      createdAt: now,
      updatedAt: now,
    },
    keyOf(collection, newId()),
  );
  toast(t(collection === "templates" ? "tpl.duplicated" : "plan.duplicated"), "success");
}

async function templateMenu(model: Model, template: Template) {
  const key = await actionMenu(template.name, [
    { key: "start", label: t("menu.start"), icon: "play" },
    { key: "edit", label: t("menu.edit"), icon: "edit" },
    { key: "dup", label: t("menu.duplicate"), icon: "copy" },
    { key: "del", label: t("menu.delete"), icon: "trash", danger: true },
  ]);
  if (key === "start") startWorkout(model, { template });
  else if (key === "edit") void openTemplateEditor(template);
  else if (key === "dup") duplicate("templates", template.id, template.name);
  else if (key === "del") {
    const inPlans = model.plans.filter((p) => p.schedule.includes(template.id));
    withUndo(
      t("tpl.deleted", { name: template.name }),
      [keyOf("templates", template.id), ...inPlans.map((p) => keyOf("plans", p.id))],
      () => {
        for (const p of inPlans)
          void store.put(
            {
              ...rawDoc("plans", p.id),
              schedule: p.schedule.map((id) => (id === template.id ? null : id)),
              updatedAt: Date.now(),
            },
            keyOf("plans", p.id),
          );
        void store.remove({ id: keyOf("templates", template.id) });
      },
    );
  }
}

async function planMenu(model: Model, plan: Plan) {
  const key = await actionMenu(plan.name, [
    plan.id !== model.settings.activePlanId && {
      key: "active",
      label: t("plan.setActive"),
      icon: "flag",
    },
    { key: "analyze", label: t("plan.analyzeFull"), icon: "chart" },
    { key: "edit", label: t("menu.edit"), icon: "edit" },
    { key: "dup", label: t("menu.duplicate"), icon: "copy" },
    { key: "del", label: t("menu.delete"), icon: "trash", danger: true },
  ]);
  if (key === "active") activatePlan(plan.id);
  else if (key === "analyze") openPlanAnalysis(plan);
  else if (key === "edit") void openScheduleEditor(plan);
  else if (key === "dup") duplicate("plans", plan.id, plan.name);
  else if (key === "del")
    withUndo(
      t("plan.deleted", { name: plan.name }),
      [keyOf("plans", plan.id), keyOf("meta", "settings")],
      () => {
        void store.remove({ id: keyOf("plans", plan.id) });
        if (model.settings.activePlanId === plan.id)
          void saveSettings({ activePlanId: model.plans.find((p) => p.id !== plan.id)?.id ?? "" });
      },
    );
}

/* ---------- Workout editor ---------- */

type DraftExercise = {
  uid: string;
  exerciseId: string;
  sets: number;
  reps: string;
  restSec: number;
  notes: string;
  uni: boolean | null;
};
type TemplateDraft = { name: string; exercises: DraftExercise[] };

const draftOf = (template: Template | null): TemplateDraft => ({
  name: template?.name ?? "",
  exercises: (template?.exercises ?? []).map((x) => ({
    uid: newId(),
    exerciseId: x.exerciseId,
    sets: x.sets,
    reps: x.reps,
    restSec: x.restSec,
    notes: x.notes,
    uni: x.uni,
  })),
});
const restChoices = [30, 45, 60, 90, 120, 150, 180, 240, 300];

function TemplateEditor({
  dialog,
  template,
}: {
  dialog: Dialog<string>;
  template: Template | null;
}) {
  const model = useModel();
  const [draft, setDraft] = useState(() => draftOf(template));
  const nameInput = useRef<HTMLInputElement>(null);
  const exercise = (id: string) => model.exerciseById.get(id);
  const isCardio = isCardioIn(model);
  const uniOf = (x: DraftExercise) => {
    const e = exercise(x.exerciseId);
    return x.uni ?? (e ? isUnilateral(e) : false);
  };
  const xs = draft.exercises;
  const asTemplate: Template = { id: "", name: draft.name, createdAt: 0, exercises: xs };
  const update = (index: number, patch: Partial<DraftExercise>) =>
    setDraft((d) => ({
      ...d,
      exercises: d.exercises.map((x, i) => (i === index ? { ...x, ...patch } : x)),
    }));
  const move = (index: number) =>
    setDraft((d) => {
      const next = [...d.exercises];
      const [x] = next.splice(index, 1);
      if (x) next.splice(index - 1, 0, x);
      return { ...d, exercises: next };
    });
  const add = async () => {
    const ids = await pickExercises({ multi: true, title: t("tpl.addExercises") });
    if (!ids?.length) return;
    const { defSets, defReps, defaultRestSec } = model.settings;
    setDraft((d) => ({
      ...d,
      exercises: [
        ...d.exercises,
        ...ids.map((id): DraftExercise => {
          const e = exercise(id);
          return isCardio(id)
            ? { uid: newId(), exerciseId: id, sets: 1, reps: "", restSec: 0, notes: "", uni: null }
            : {
                uid: newId(),
                exerciseId: id,
                sets: defSets,
                reps: kindOf(e) === "sec" ? "60" : defReps,
                restSec: defaultRestSec,
                notes: "",
                uni: e ? isUnilateral(e) : false,
              };
        }),
      ],
    }));
  };
  const save = () => {
    const name = draft.name.trim();
    if (!name) {
      toast(t("tpl.nameMissing"), "warn");
      nameInput.current?.focus();
      return;
    }
    if (!xs.length) return toast(t("tpl.noExercises"), "warn");
    const id = template?.id ?? newId();
    const now = Date.now();
    const { defaultRestSec } = model.settings;
    void store.put(
      {
        name,
        exercises: xs.map((x) => ({
          exerciseId: x.exerciseId,
          sets: Math.max(1, x.sets || 1),
          reps: x.reps,
          restSec: x.restSec || defaultRestSec,
          notes: x.notes,
          uni: uniOf(x),
        })),
        createdAt: template ? template.createdAt || now : now,
        updatedAt: now,
      },
      keyOf("templates", id),
    );
    dialog.close(id);
    toast(t("tpl.saved", { name }), "success");
  };

  return (
    <Modal
      dialog={dialog.id}
      title={t(template ? "tpl.editTitle" : "tpl.newTitle")}
      size="full"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="save" onClick={save}>
            <Icon name="check" />
            {` ${t("dialog.save")}`}
          </button>
        </>
      }
    >
      <label className="field">
        <span>{t("tpl.name")}</span>
        <input
          ref={nameInput}
          className="input"
          data-pe="name"
          value={draft.name}
          placeholder={t("tpl.namePlaceholder")}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
      </label>
      <div className="pe-daysum mt-12">
        {xs.length
          ? t("tpl.summary", {
              exercises: xs.length,
              sets: templateSets(asTemplate, isCardio),
              minutes: minutesOf(model, asTemplate),
            })
          : t("tpl.empty")}
      </div>
      <div className="col mt-12" style={{ gap: 8 }}>
        {xs.map((x, xi) => {
          const cardio = isCardio(x.exerciseId);
          const uni = uniOf(x);
          const rest = x.restSec || model.settings.defaultRestSec;
          const restOptions = [...new Set([...restChoices, rest])]
            .sort((p, q) => p - q)
            .map(String);
          return (
            <div key={x.uid} className="pe-row">
              <div className="row">
                <b className="grow ellipsis">{exercise(x.exerciseId)?.name ?? x.exerciseId}</b>
                {cardio ? (
                  <span className="badge">
                    <Icon name="heart" size={13} />
                    {` ${categoryLabel(t, "Cardio")}`}
                  </span>
                ) : (
                  <button
                    className={`uni-chip ${uni ? "on" : ""}`}
                    data-pa="uni"
                    aria-pressed={uni}
                    title={t("tpl.uniTitle")}
                    onClick={() => update(xi, { uni: !uni })}
                  >
                    <Icon name="swap" />
                    {" L/R"}
                  </button>
                )}
                <button
                  className="btn-icon"
                  data-pa="exUp"
                  aria-label={t("tpl.up")}
                  disabled={xi === 0}
                  style={xi === 0 ? { opacity: 0.3 } : undefined}
                  onClick={() => move(xi)}
                >
                  <Icon name="chevU" />
                </button>
                <button
                  className="btn-icon"
                  data-pa="exDel"
                  aria-label={t("tpl.remove")}
                  onClick={() => setDraft({ ...draft, exercises: xs.filter((_, i) => i !== xi) })}
                >
                  <Icon name="x" />
                </button>
              </div>
              {cardio ? (
                <div className="pe-fields" style={{ gridTemplateColumns: "1fr" }}>
                  <label>
                    <div className="mini-label">{t("tpl.targetMinutes")}</div>
                    <input
                      className="input"
                      inputMode="numeric"
                      data-pe="reps"
                      value={x.reps}
                      placeholder={t("tpl.targetPlaceholder")}
                      onChange={(event) => update(xi, { reps: event.target.value })}
                    />
                  </label>
                </div>
              ) : (
                <div className="pe-fields">
                  <div>
                    <div className="mini-label">{t("tpl.sets")}</div>
                    <div className="pe-step">
                      <button
                        data-pa="setsDec"
                        aria-label={t("tpl.fewer")}
                        onClick={() => update(xi, { sets: Math.min(20, Math.max(1, x.sets - 1)) })}
                      >
                        <Icon name="minus" />
                      </button>
                      <input
                        className="input"
                        inputMode="numeric"
                        data-pe="sets"
                        value={x.sets}
                        aria-label={t("tpl.sets")}
                        onChange={(event) =>
                          update(xi, { sets: Number.parseInt(event.target.value, 10) || 0 })
                        }
                      />
                      <button
                        data-pa="setsInc"
                        aria-label={t("tpl.more")}
                        onClick={() => update(xi, { sets: Math.min(20, Math.max(1, x.sets + 1)) })}
                      >
                        <Icon name="plus" />
                      </button>
                    </div>
                  </div>
                  <label>
                    <div className="mini-label">
                      {`${t(kindOf(exercise(x.exerciseId)) === "sec" ? "tpl.seconds" : "tpl.reps")}${uni ? t("tpl.perSide") : ""}`}
                    </div>
                    <input
                      className="input"
                      data-pe="reps"
                      value={x.reps}
                      placeholder="8-12"
                      onChange={(event) => update(xi, { reps: event.target.value })}
                    />
                  </label>
                  <label>
                    <div className="mini-label">{t("tpl.rest")}</div>
                    <Dropdown
                      className="select"
                      value={
                        restOptions.includes(String(x.restSec))
                          ? String(x.restSec)
                          : (restOptions[0] ?? "")
                      }
                      options={restOptions}
                      label={(v) => formatClock(Number(v))}
                      onChange={(v) => update(xi, { restSec: Number(v) })}
                    />
                  </label>
                </div>
              )}
              <input
                className="input"
                data-pe="notes"
                value={x.notes}
                placeholder={t("tpl.notes")}
                style={{ minHeight: 40 }}
                onChange={(event) => update(xi, { notes: event.target.value })}
              />
            </div>
          );
        })}
      </div>
      <button
        className="btn btn-secondary btn-block mt-12"
        data-pa="exAdd"
        onClick={() => void add()}
      >
        <Icon name="plus" />
        {` ${t("tpl.addExercises")}`}
      </button>
    </Modal>
  );
}

/** Opens the workout editor; resolves with the saved workout's id. */
export const openTemplateEditor = (template: Template | null) =>
  openDialog<string>((dialog) => <TemplateEditor dialog={dialog} template={template} />);

/* ---------- Schedule editor ---------- */

function ScheduleEditor({ dialog, plan }: { dialog: Dialog<string>; plan: Plan | null }) {
  const model = useModel();
  const [name, setName] = useState(plan?.name ?? t("plan.defaultName"));
  const [schedule, setSchedule] = useState<(string | null)[]>(() =>
    plan ? [...plan.schedule] : days.map(() => null),
  );
  const exists = (id: string | null) => plannedTemplate(model, id) !== null;
  const dayOptions = ["", ...model.templates.map((tpl) => tpl.id)];
  const assign = (day: number, id: string | null) =>
    setSchedule((s) => s.map((x, i) => (i === day ? id : x)));
  const save = () => {
    if (!name.trim()) return toast(t("tpl.nameMissing"), "warn");
    if (!schedule.some(exists)) return toast(t("plan.noWorkoutDay"), "warn");
    const id = plan?.id ?? newId();
    const now = Date.now();
    void store.put(
      {
        name: name.trim(),
        schedule: schedule.map((x) => (exists(x) ? x : null)),
        isCustom: true,
        createdAt: plan ? plan.createdAt || now : now,
        updatedAt: now,
      },
      keyOf("plans", id),
    );
    if (!plan || !model.activePlan) void saveSettings({ activePlanId: id });
    dialog.close(id);
    toast(t("plan.saved"), "success");
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t(plan ? "plan.editTitle" : "plan.newTitle")}
      size="lg"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="save" onClick={save}>
            <Icon name="check" />
            {` ${t("dialog.save")}`}
          </button>
        </>
      }
    >
      <label className="field">
        <span>{t("plan.name")}</span>
        <input
          className="input"
          id="spName"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <div className="list mt-12">
        {days.map((i) => (
          <div key={i} className="set-line sched-row">
            <div className="sl-main">
              <div className="sl-title">{weekday(i)}</div>
            </div>
            <Dropdown
              className="select"
              ariaLabel={weekday(i)}
              value={dayOptions.includes(schedule[i] ?? "") ? (schedule[i] ?? "") : ""}
              options={dayOptions}
              label={(id) => plannedTemplate(model, id)?.name ?? t("plan.restDay")}
              onChange={(id) => assign(i, id || null)}
            />
            <button
              className="btn-icon"
              data-new={i}
              aria-label={t("plan.newWorkoutFor", { day: weekday(i) })}
              title={t("plan.newWorkout")}
              onClick={() =>
                void openTemplateEditor(null).then((id) => {
                  if (id) assign(i, id);
                })
              }
            >
              <Icon name="plus" />
            </button>
          </div>
        ))}
      </div>
      <PlanSummary model={model} schedule={schedule} name={name} />
    </Modal>
  );
}

/** Opens the weekly plan editor; resolves with the saved plan's id. */
export const openScheduleEditor = (plan: Plan | null) =>
  openDialog<string>((dialog) => <ScheduleEditor dialog={dialog} plan={plan} />);

/* ---------- Plan analysis ---------- */

const analysisOf = (model: Model, schedule: readonly (string | null)[]) =>
  analyzePlan(schedule, model.templateById, model.meta, model.settings.defaultRestSec);
type Analysis = ReturnType<typeof analysisOf>;
type CheckKey = "pushPull" | "legsUpper" | "frequency" | "recovery" | "volume";
const checkKeys: readonly CheckKey[] = ["pushPull", "legsUpper", "frequency", "recovery", "volume"];

const okOf = (a: Analysis, k: CheckKey) =>
  k === "pushPull"
    ? a.pushPull.ok
    : k === "legsUpper"
      ? a.legsUpper.ok
      : k === "frequency"
        ? a.frequencyOk
        : k === "recovery"
          ? a.recoveryOk
          : a.volumeOk;
const valueOf = (a: Analysis, k: CheckKey) =>
  k === "pushPull" ? a.pushPull.value : k === "legsUpper" ? a.legsUpper.value : null;

const listOf = (items: readonly string[]) =>
  items.length > 1
    ? `${items.slice(0, -1).join(", ")}${t("pa.and")}${items.at(-1)}`
    : items.join("");

const setsLabel: Record<"pull" | "push" | "legs" | "upper", Key> = {
  pull: "pa.pullSets",
  push: "pa.pushSets",
  legs: "pa.legSets",
  upper: "pa.upperSets",
};
function balanceTip<Side extends "pull" | "push" | "legs" | "upper">(
  b: Balance<Side>,
  keys: { none: Key; missing: Key; more: Record<Side, Key> },
) {
  if (b.missing === "both") return { text: t(keys.none), tip: false };
  if (b.missing === "base") return { text: t(keys.missing), tip: true };
  if (!b.more) return null;
  return {
    text: t(keys.more[b.more.side], { sets: t(setsLabel[b.more.side], { count: b.more.sets }) }),
    tip: true,
  };
}

function tipOf(a: Analysis, k: CheckKey) {
  if (k === "pushPull")
    return balanceTip(a.pushPull, {
      none: "pa.pushPullNone",
      missing: "pa.pushMissing",
      more: { pull: "pa.morePull", push: "pa.morePush" },
    });
  if (k === "legsUpper")
    return balanceTip(a.legsUpper, {
      none: "pa.legsUpperNone",
      missing: "pa.upperMissing",
      more: { legs: "pa.moreLegs", upper: "pa.moreUpper" },
    });
  const names = (list: readonly Muscle[]) => listOf(list.map((m) => muscleLabel(t, m)));
  const parts =
    k === "frequency"
      ? [
          a.once.length ? t("pa.once", { count: a.once.length, list: names(a.once) }) : "",
          a.never.length ? t("pa.never", { count: a.never.length, list: names(a.never) }) : "",
        ]
      : k === "recovery"
        ? [a.overlaps.length ? t("pa.recoveryTip") : ""]
        : [
            a.noRestDay ? t("pa.noRestDay") : "",
            a.long.length
              ? t("pa.long", {
                  count: a.long.length,
                  list: listOf(a.long.map((d) => `${d.template.name} (${wd(d.day)})`)),
                  sets: maxDaySets,
                  minutes: maxDayMinutes,
                })
              : "",
          ];
  const text = parts.filter(Boolean).join(" ");
  return text ? { text, tip: true } : null;
}

function Mark({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="pa-mark na">–</span>;
  return (
    <span className={`pa-mark ${ok ? "ok" : "warn"}`}>
      <Icon name={ok ? "check" : "warn"} />
    </span>
  );
}

const checkLabel = (k: CheckKey) => t(`pa.${k}`);
const perWeek = (a: Analysis) => t("pa.perWeek", { sets: a.sets, hours: nf(a.minutes / 60, 1) });

function PlanSummary({
  model,
  schedule,
  name,
}: {
  model: Model;
  schedule: readonly (string | null)[];
  name: string;
}) {
  const a = analysisOf(model, schedule);
  if (!a.days.length)
    return (
      <div className="card plan-sum mt-12">
        <p className="small dim">{t("pa.assign")}</p>
      </div>
    );
  return (
    <div className="card plan-sum mt-12">
      <div className="row between">
        <b>{t("pa.title")}</b>
        <span className="small dim">{perWeek(a)}</span>
      </div>
      <div className="pa-pills mt-8">
        {checkKeys.map((k) => {
          const ok = okOf(a, k);
          const value = valueOf(a, k);
          return (
            <span key={k} className={`pa-pill ${ok === null ? "" : ok ? "ok" : "warn"}`}>
              <Mark ok={ok} />
              {`${checkLabel(k)}${value === null ? "" : " "}`}
              {value === null ? null : <b>{nf(value, 2)}</b>}
            </span>
          );
        })}
      </div>
      <button
        className="btn btn-secondary btn-sm btn-block mt-12"
        data-x="analyze"
        onClick={() => openPlanAnalysis({ name, schedule })}
      >
        <Icon name="chart" />
        {` ${t("pa.full")} `}
        <Icon name="chevR" />
      </button>
    </div>
  );
}

function Gauge({
  value,
  lo,
  hi,
  max,
  ok,
}: {
  value: number;
  lo: number;
  hi: number;
  max: number;
  ok: boolean | null;
}) {
  const pc = (x: number) => Math.max(0, Math.min(100, (x / max) * 100));
  return (
    <>
      <div className={`pa-gauge ${ok ? "" : "warn"}`}>
        <i style={{ left: `${pc(lo)}%`, width: `${pc(hi) - pc(lo)}%` }} />
        <b style={{ left: `${pc(value)}%` }} />
      </div>
      <div className="pa-ticks tiny faint">
        <span style={{ left: 0 }}>0</span>
        <span style={{ left: `${pc(lo)}%` }}>{nf(lo, 1)}</span>
        <span style={{ left: `${pc(hi)}%` }}>{nf(hi, 1)}</span>
        <span style={{ left: "100%" }}>{nf(max, 1)}</span>
      </div>
    </>
  );
}

const paValue = (v: number | null) =>
  v === null ? null : <span className="pa-val">{nf(v, 2)}</span>;
const isLong = (d: Analysis["loads"][number]) => d.sets > maxDaySets || d.minutes > maxDayMinutes;

function PlanAnalysis({
  dialog,
  name,
  schedule,
}: {
  dialog: Dialog<never>;
  name: string;
  schedule: readonly (string | null)[];
}) {
  const model = useModel();
  const a = analysisOf(model, schedule);
  const head = (k: CheckKey, extra: ReactNode = null, info = "") => (
    <div className="row between">
      <b>
        {checkLabel(k)}
        {info ? <InfoBtn text={info} /> : null}
      </b>
      <span className="row" style={{ gap: 8 }}>
        {extra}
        <Mark ok={okOf(a, k)} />
      </span>
    </div>
  );
  const tip = (k: CheckKey) => {
    const x = tipOf(a, k);
    if (!x) return null;
    return x.tip ? (
      <p className="small pa-tip mt-8">
        <Icon name="info" />
        {` ${x.text}`}
      </p>
    ) : (
      <p className="small dim mt-8">{x.text}</p>
    );
  };
  const frequent = muscles
    .filter((m) => (a.frequency.get(m) ?? 0) > 0 || (majorMuscles as readonly string[]).includes(m))
    .sort((x, y) => (a.frequency.get(y) ?? 0) - (a.frequency.get(x) ?? 0));
  const average = (pick: (d: Analysis["loads"][number]) => number) =>
    a.loads.reduce((sum, d) => sum + pick(d), 0) / a.loads.length;

  return (
    <Modal
      dialog={dialog.id}
      title={t("pa.sheetTitle", { name: name || t("plan.title") })}
      size="lg"
      info={t("pa.info")}
    >
      {!a.days.length ? (
        <EmptyState icon="calendar" title={t("pa.noDaysTitle")} text={t("pa.noDaysText")} />
      ) : (
        <>
          <div className="week-plan">
            {days.map((i) => {
              const tpl = plannedTemplate(model, schedule[i] ?? null);
              return (
                <div key={i} className={`wp-day ${tpl ? "has" : ""}`}>
                  <span>{wd(i)}</span>
                  <b>{tpl ? tpl.name : "–"}</b>
                </div>
              );
            })}
          </div>
          <p className="small dim mt-12">{perWeek(a)}</p>

          <div className="section-head">
            <h4>{t("pa.balance")}</h4>
          </div>
          <div className="card">
            {head("pushPull", paValue(a.pushPull.value), t("pa.pushPullInfo"))}
            <div className="small dim">{t("pa.pushPullSets", { pull: a.pull, push: a.push })}</div>
            {a.pushPull.value === null ? null : (
              <Gauge value={a.pushPull.value} lo={0.8} hi={1.2} max={2} ok={a.pushPull.ok} />
            )}
            {tip("pushPull")}
          </div>
          <div className="card mt-12">
            {head("legsUpper", paValue(a.legsUpper.value), t("pa.legsUpperInfo"))}
            <div className="small dim">
              {t("pa.legsUpperSets", { legs: a.legs, upper: a.push + a.pull })}
            </div>
            {a.legsUpper.value === null ? null : (
              <Gauge value={a.legsUpper.value} lo={0.4} hi={0.8} max={1.5} ok={a.legsUpper.ok} />
            )}
            {tip("legsUpper")}
          </div>

          <div className="section-head">
            <h4>{t("pa.frequencyRecovery")}</h4>
          </div>
          <div className="card">
            {head("frequency", null, t("pa.frequencyInfo"))}
            <div className="pa-chips mt-8">
              {frequent.map((m) => {
                const n = a.frequency.get(m) ?? 0;
                return (
                  <span key={m} className={`pa-chip ${n >= 2 ? "ok" : n ? "low" : "none"}`}>
                    {`${muscleLabel(t, m)} `}
                    <b>{`${n}×`}</b>
                  </span>
                );
              })}
            </div>
            {tip("frequency")}
          </div>
          <div className="card mt-12">
            {head("recovery")}
            {a.overlaps.length ? (
              <div className="col mt-8" style={{ gap: 4 }}>
                {a.overlaps.map((r) => (
                  <div key={`${r.muscle}-${r.from}`} className="small">
                    <b>{muscleName(r.muscle)}</b>{" "}
                    <span className="dim">
                      {t("pa.overlap", {
                        from: wd(r.from),
                        to: wd(r.to),
                        a: r.sets[0],
                        b: r.sets[1],
                      })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="small dim">{t("pa.recoveryOk")}</div>
            )}
            {tip("recovery")}
          </div>

          <div className="section-head">
            <h4>{t("pa.volumeDuration")}</h4>
          </div>
          <div className="card">
            {head("volume")}
            <table className="tbl mt-8">
              <thead>
                <tr>
                  <th>{t("pa.day")}</th>
                  <th>{t("pa.workout")}</th>
                  <th className="r">{t("pa.exercises")}</th>
                  <th className="r">{t("pa.sets")}</th>
                  <th className="r">{t("pa.minutes")}</th>
                </tr>
              </thead>
              <tbody>
                {a.loads.map((d) => (
                  <tr key={d.day} className={isLong(d) ? "pa-long" : ""}>
                    <td>{wd(d.day)}</td>
                    <td>{d.template.name}</td>
                    <td className="r">{d.exercises}</td>
                    <td className="r">{d.sets}</td>
                    <td className="r">{d.minutes}</td>
                  </tr>
                ))}
                <tr className="pa-sum">
                  <td colSpan={2}>{t("pa.average")}</td>
                  <td className="r">
                    {nf(
                      average((d) => d.exercises),
                      1,
                    )}
                  </td>
                  <td className="r">
                    {nf(
                      average((d) => d.sets),
                      1,
                    )}
                  </td>
                  <td className="r">{Math.round(average((d) => d.minutes))}</td>
                </tr>
              </tbody>
            </table>
            {tip("volume")}
          </div>
        </>
      )}
    </Modal>
  );
}

function openPlanAnalysis(plan: { name: string; schedule: readonly (string | null)[] }) {
  void openDialog<never>((dialog) => (
    <PlanAnalysis dialog={dialog} name={plan.name} schedule={plan.schedule} />
  ));
}
