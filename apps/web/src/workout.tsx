import { formatClock, parseDuration } from "@trainio/core/dates";
import {
  cardioTotals,
  fillable,
  hintsFor,
  lastSession,
  liveStats,
  openIndex,
  restLeft,
  adjustRest,
  setValue,
  setEffort,
  setHeartRate,
  stopRest,
  type Draft,
  type DraftEntry,
  type DraftSet,
  goalWeight,
} from "@trainio/core/draft";
import { cardioOf, type Cardio } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import { efforts, maxHeartRate, restingAt, zoneBounds, zoneOf } from "@trainio/core/heart";
import type { Model } from "@trainio/core/model";
import { feature, type Settings } from "@trainio/core/settings";
import { fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { nf } from "./charts.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { playSound, vibrate } from "./feedback.ts";
import { Icon } from "./icons.tsx";
import { workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import {
  Dropdown,
  EmptyState,
  InfoBtn,
  motionFull,
  replay,
  smallIcon,
  t,
  useClock,
} from "./ui.tsx";
import {
  addExercisesTo,
  cardioGoal,
  cardioSum,
  cardioText,
  minutesText,
  startCardio,
  addSetAt,
  completeAt,
  editPinNote,
  focusShown,
  fillAt,
  goalReps,
  goalText,
  inputWeight,
  kindIn,
  openCard,
  repsText,
  secText,
  workSets,
} from "./workout-actions.tsx";
import { contextOf } from "./workout-context.ts";
import { keypad, padMode, syncKeypad } from "./keypad.ts";
import { swipeSets } from "./set-swipe.ts";
import { FocusView } from "./focus.tsx";
import { HiitPill, setupHiit } from "./hiit.tsx";
import { finishWorkout } from "./summary.tsx";
import { exerciseMenu, moreMenu, openGoalEditor, setMenu } from "./workout-menus.tsx";

const rpeValues: readonly string[] = ["", "6", "6.5", "7", "7.5", "8", "8.5", "9", "9.5", "10"];
const noteIcon = { size: 13, style: { ...smallIcon, flexShrink: 0 } };

export const kgOf = (settings: Settings, text: string) => {
  const v = parseNumber(text);
  return v === null ? null : Math.max(0, fromUnit(v, settings.unit));
};
export const countOf = (text: string) => {
  const v = parseNumber(text);
  return v === null ? null : Math.max(0, Math.round(v));
};
const countText = (n: number | null) => (n === null ? "" : String(n));
export const cleanCount = (text: string) => countText(countOf(text));

/** A number field that keeps what is typed ("62,") while the draft holds the parsed value. */
export function NumberInput({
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
  const focus = focusShown(model, draft);
  const [lit, setLit] = useState<string | null>(null);
  const opened = useRef<string | null>(null);
  const openUid = draft.entries[open]?.uid ?? null;

  useEffect(swipeSets, []);
  useEffect(keypad, []);
  useLayoutEffect(syncKeypad);

  useLayoutEffect(() => {
    if (!focus && openUid && opened.current && openUid !== opened.current && motionFull(settings))
      replay(document.getElementById(`ex-${openUid}`), "fx-open");
    opened.current = openUid;
  }, [focus, openUid, settings]);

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
            onClick={() => void moreMenu(model, f)}
          >
            <Icon name="dots" />
          </button>
          <button
            className="btn btn-primary"
            data-act="woFinish"
            onClick={() => void finishWorkout(model)}
          >
            <Icon name="check" />
            {` ${t(draft.editing ? "wo.save" : "wo.done")}`}
          </button>
        </div>
        <div className="wo-progress" style={{ width: "100%" }}>
          <i style={{ width: `${stats.total ? (stats.done / stats.total) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="wo-body">
        {focus ? (
          <FocusView model={model} draft={draft} f={f} />
        ) : draft.entries.length ? (
          draft.entries.map((en, ei) =>
            settings.collapse && ei !== open ? (
              <CollapsedCard key={en.uid} model={model} entry={en} index={ei} f={f} />
            ) : kindIn(model, en.exerciseId) === "cardio" ? (
              <CardioCard
                key={en.uid}
                model={model}
                draft={draft}
                index={ei}
                current={ei === open}
                focus={false}
                f={f}
                lit={lit}
                onLight={setLit}
              />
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
        {!focus && stats.total && stats.done === stats.total ? (
          <button
            className="btn btn-primary btn-block btn-lg mb-12"
            id="woFinishEnd"
            data-act="woFinish"
            onClick={() => void finishWorkout(model)}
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
            onClick={() => void startCardio(model)}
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
  const cardio = kind === "cardio";
  const exercise = model.exerciseById.get(en.exerciseId);
  const sub = cardio
    ? done.length && exercise
      ? cardioText(f, cardioTotals(done), cardioOf(exercise))
      : cardioGoal(en)
    : done.length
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

export function PinNote({
  model,
  exerciseId,
  className,
}: {
  model: Model;
  exerciseId: string;
  className: string;
}) {
  const pinned = model.exerciseById.get(exerciseId)?.myNote;
  return pinned ? (
    <div className={className}>
      <button
        className="pin-note"
        data-act="pinNoteEdit"
        data-id={exerciseId}
        aria-label={t("wo.editNote")}
        onClick={() => void editPinNote(model, exerciseId)}
      >
        <Icon name="note" {...noteIcon} />
        {` ${pinned}`}
      </button>
    </div>
  ) : null;
}

export function EntryNotes({ entry: en, className }: { entry: DraftEntry; className: string }) {
  return [
    ["plan", en.target.notes],
    ["today", en.note],
  ].map(([key, note]) =>
    note ? (
      <div key={key} className={className}>
        <Icon name="note" {...noteIcon} />
        {` ${note}`}
      </div>
    ) : null,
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
            onClick={() => void openGoalEditor(model, ei)}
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
          onClick={() => void exerciseMenu(model, ei)}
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
      <PinNote model={model} exerciseId={en.exerciseId} className="exs-last" />
      <EntryNotes entry={en} className="exs-last" />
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
            const live = workoutDraft.get();
            if (!live || (live.selected?.entry === ei && live.selected.set === si)) return;
            onLight(key);
            workoutDraft.set({ ...live, selected: { entry: ei, set: si } });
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
                onClick={() => void setMenu(model, ei, si, f)}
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
                inputMode={padMode(settings, "decimal")}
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
                inputMode={padMode(settings, "numeric")}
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
                  inputMode={padMode(settings, "numeric")}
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

const levelHead = (level: Cardio["level"]) =>
  level === "incline"
    ? t("cd.inclineHead")
    : level === "weight"
      ? "kg"
      : level
        ? t(`level.${level}`)
        : "";

export function CardioCard({
  model,
  draft,
  index: ei,
  current,
  focus,
  f,
  lit,
  onLight,
}: {
  model: Model;
  draft: Draft;
  index: number;
  current: boolean;
  focus: boolean;
  f: Format;
  lit: string | null;
  onLight: (key: string | null) => void;
}) {
  const { settings } = model;
  const en = draft.entries[ei];
  const exercise = en && model.exerciseById.get(en.exerciseId);
  const now = useClock();
  if (!en || !exercise) return null;
  const ctx = contextOf(model);
  const info = cardioOf(exercise);
  const lastAny = lastSession(draft, ctx, en.exerciseId);
  const last = settings.showLast && lastAny?.kind === "cardio" ? lastAny : undefined;
  const complete = en.sets.length > 0 && en.sets.every((s) => s.done);
  const doneN = en.sets.filter((s) => s.done).length;
  const dist = info.mode === "dist";
  const level = info.level;
  const fill = Boolean(last);
  const canFill = fillable(draft, ctx, ei);
  const columns = `30px repeat(${1 + (dist ? 1 : 0) + (level ? 1 : 0)}, minmax(0, 1fr))${fill ? " 36px" : ""} 48px`;
  const nextSet = current ? en.sets.findIndex((s) => !s.done) : -1;
  const sum = cardioSum(f, en, info);
  const goal = cardioGoal(en);
  const heart = feature(model.settingsFields, "f_heart");
  const max = maxHeartRate(model.settingsFields, new Date(now).getFullYear());
  const resting = model.restingRates.at(-1);
  const zone =
    max && en.hr
      ? zoneOf(
          en.hr,
          zoneBounds(max.bpm, resting ? restingAt(model.restingRates, resting.day) : null),
        )
      : null;
  const change = (si: number, field: "durationSec" | "distKm" | "level", text: string) => {
    const live = workoutDraft.get();
    if (live) workoutDraft.set(setValue(live, ei, si, field, cardioValue(field, text)));
  };
  return (
    <div
      className={`ex-card ${focus ? "exs fc-cardio" : `ex-open${current ? " ex-cur" : ""} exs`} cd-card ${complete ? "complete" : ""}`}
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
          {goal ? (
            <div className="exs-goal" style={{ textDecoration: "none" }}>
              {goal}
            </div>
          ) : null}
        </div>
        <span className={`exs-count ${complete ? "ok" : ""}`}>
          {complete ? (
            <Icon name="check" />
          ) : en.sets.length > 1 ? (
            <>
              <i className="roll">{doneN}</i>
              {`/${en.sets.length}`}
            </>
          ) : null}
        </span>
        <button
          className="btn-icon"
          data-act="exMenu"
          data-ei={ei}
          aria-label={t("wo.exerciseOptions")}
          onClick={() => void exerciseMenu(model, ei)}
        >
          <Icon name="dots" />
        </button>
      </div>
      {last ? (
        <div className="exs-last">
          <span className="grow">
            {t("cd.last", {
              date: f.day(last.date, { day: "2-digit", month: "2-digit" }),
              text: cardioText(
                f,
                { seconds: last.seconds, km: last.km, level: last.level || null },
                info,
              ),
            })}
          </span>
          {canFill.some(Boolean) ? (
            <button
              className="link-btn"
              data-act="exFill"
              data-ei={ei}
              onClick={() => fillAt(model, ei)}
            >
              <Icon name="fillIn" />
              {` ${t("cd.take")}`}
            </button>
          ) : null}
        </div>
      ) : null}
      <PinNote model={model} exerciseId={en.exerciseId} className="exs-last" />
      <EntryNotes entry={en} className="exs-last" />
      <div className="exs-sets cd-sets" style={{ "--cd-cols": columns }}>
        <div className="set-head">
          <span />
          <span>{t("cd.minutes")}</span>
          {dist ? <span>km</span> : null}
          {level ? <span>{levelHead(level)}</span> : null}
          {fill ? <span /> : null}
          <span />
        </div>
        {en.sets.map((s, si) => {
          const hints = hintsFor(draft, ctx, ei, si);
          const d = { "data-ei": ei, "data-si": si };
          const key = `${ei}:${si}`;
          const light = () => {
            const live = workoutDraft.get();
            if (!live || (live.selected?.entry === ei && live.selected.set === si)) return;
            onLight(key);
            workoutDraft.set({ ...live, selected: { entry: ei, set: si } });
          };
          return (
            <div
              key={s.uid}
              className={`set-row ${s.done ? "done" : ""}${si === nextSet ? " set-next" : ""}${lit === key ? " sel" : ""}`}
              {...d}
            >
              <button
                className="set-num"
                data-act="setMenu"
                {...d}
                aria-label={t("cd.sectionOptions", { n: si + 1 })}
                onClick={() => void setMenu(model, ei, si, f)}
              >
                {si + 1}
              </button>
              <NumberInput
                className="set-in"
                inputMode={padMode(settings, "decimal")}
                data-in="cdDur"
                {...d}
                value={minutesText(s.durationSec)}
                placeholder={hints.durationSec ? minutesText(hints.durationSec) : "min"}
                aria-label={t("cd.duration")}
                enterKeyHint="next"
                onFocus={light}
                canonical={(text) => cardioCanonical("durationSec", text)}
                onText={(text) => change(si, "durationSec", text)}
              />
              {dist ? (
                <NumberInput
                  className="set-in"
                  inputMode={padMode(settings, "decimal")}
                  data-in="cdKm"
                  {...d}
                  value={s.distKm === null ? "" : nf(s.distKm, 3)}
                  placeholder={hints.distKm ? nf(hints.distKm, 2) : "km"}
                  aria-label={t("cd.distance")}
                  enterKeyHint={level ? "next" : "done"}
                  onFocus={light}
                  canonical={(text) => cardioCanonical("distKm", text)}
                  onText={(text) => change(si, "distKm", text)}
                />
              ) : null}
              {level ? (
                <NumberInput
                  className="set-in"
                  inputMode={padMode(settings, "decimal")}
                  data-in="cdLvl"
                  {...d}
                  value={s.level === null ? "" : nf(s.level, 1)}
                  placeholder={hints.level !== null ? nf(hints.level, 1) : "–"}
                  aria-label={t(`level.${level}`)}
                  enterKeyHint="done"
                  onFocus={light}
                  canonical={(text) => cardioCanonical("level", text)}
                  onText={(text) => change(si, "level", text)}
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
                aria-label={t(s.done ? "cd.sectionUndo" : "cd.sectionDone")}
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
      <div className="cd-sum" data-cdsum={ei} hidden={!sum}>
        {sum}
      </div>
      {heart ? (
        <>
          {draft.hiit?.uid === en.uid ? <HiitPill run={draft.hiit} /> : null}
          <div className="cd-eff">
            <span className="cd-eff-l">
              {`${t("cd.effort")} `}
              <InfoBtn text={t("cd.effortInfo")} />
            </span>
            <label className="cd-hr">
              <small data-hz={ei}>{zone ? t("cd.zone", { n: zone }) : ""}</small>
              <NumberInput
                className="input"
                inputMode="numeric"
                data-in="cdHr"
                data-ei={ei}
                value={en.hr ? String(en.hr) : ""}
                placeholder={t("cd.pulse")}
                autoComplete="off"
                aria-label={t("cd.pulseAria")}
                canonical={pulseText}
                onText={(text) => {
                  const live = workoutDraft.get();
                  if (live)
                    workoutDraft.set(setHeartRate(live, ei, Number.parseInt(text, 10) || null));
                }}
              />
            </label>
            <div className="seg sm cd-eff-seg" role="group" aria-label={t("cd.effort")}>
              {efforts.map((k) => (
                <button
                  key={k}
                  className={en.effort === k ? "active" : ""}
                  data-act="cdEffort"
                  data-ei={ei}
                  data-v={k}
                  aria-pressed={en.effort === k}
                  onClick={() => {
                    const live = workoutDraft.get();
                    if (!live) return;
                    vibrate(settings, 8);
                    workoutDraft.set(setEffort(live, ei, k));
                  }}
                >
                  {t(`effort.${k}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="cd-foot">
            <button
              className="exs-add"
              data-act="setAdd"
              data-ei={ei}
              onClick={() => addSetAt(model, ei)}
            >
              <Icon name="plus" />
              {` ${t("cd.section")}`}
            </button>
            <button
              className="exs-add"
              data-act="hiitSetup"
              data-ei={ei}
              onClick={() => void setupHiit(ei)}
            >
              <Icon name="timer" />
              {` ${t("cd.intervals")}`}
            </button>
          </div>
        </>
      ) : (
        <button
          className="exs-add"
          data-act="setAdd"
          data-ei={ei}
          onClick={() => addSetAt(model, ei)}
        >
          <Icon name="plus" />
          {` ${t("cd.section")}`}
        </button>
      )}
    </div>
  );
}

const cardioValue = (field: "durationSec" | "distKm" | "level", text: string) => {
  if (field === "durationSec") return parseDuration(text);
  const v = parseNumber(text);
  return v === null || (field === "distKm" && v < 0) ? null : v;
};
const cardioCanonical = (field: "durationSec" | "distKm" | "level", text: string) => {
  const v = cardioValue(field, text);
  return field === "durationSec"
    ? minutesText(v)
    : v === null
      ? ""
      : nf(v, field === "distKm" ? 3 : 1);
};
const pulseText = (text: string) => {
  const v = Number.parseInt(text, 10);
  return v >= 40 && v <= 230 ? String(v) : "";
};

/** Set labels: "W" for warm-ups, work sets counted from 1. */
export const setNumbers = (sets: readonly DraftSet[]) => {
  let n = 0;
  return sets.map((s) => (s.warmup ? "W" : ++n));
};

const ringLength = 2 * Math.PI * 17;
const bigRingLength = 2 * Math.PI * 120;

function restLabel(draft: Draft) {
  const next = draft.rest?.next;
  return next ? t("rest.next", { name: next.name, n: next.set }) : "";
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
