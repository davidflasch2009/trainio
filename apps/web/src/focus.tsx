import { entryName } from "@trainio/core/i18n";
import { formatClock } from "@trainio/core/dates";
import {
  focusIndex,
  focusOn,
  hintsFor,
  lastSession,
  setValue,
  stepValue,
  type Draft,
  type DraftEntry,
  type DraftSet,
} from "@trainio/core/draft";
import type { ExerciseKind } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { feature, type Settings } from "@trainio/core/settings";
import { toUnit } from "@trainio/core/units";
import { useLayoutEffect, useRef, type ReactNode, type TouchEvent } from "react";
import { nf } from "./charts.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { vibrate } from "./feedback.ts";
import { Icon, type IconName } from "./icons.tsx";
import { padMode } from "./keypad.ts";
import { openPlates } from "./plates.tsx";
import { workoutDraft } from "./store.ts";
import { motionFull, replay, smallIcon, t } from "./ui.tsx";
import {
  addSetAt,
  column,
  completeAt,
  goalText,
  inputWeight,
  kindIn,
  repsText,
  save,
  workSets,
} from "./workout-actions.tsx";
import { contextOf } from "./workout-context.ts";
import { exerciseMenu, openGoalEditor, setMenu } from "./workout-menus.tsx";
import {
  CardioCard,
  cleanCount,
  countOf,
  EntryNotes,
  kgOf,
  NumberInput,
  PinNote,
  setNumbers,
} from "./workout.tsx";
import { finishWorkout } from "./summary.tsx";

function go(delta: number) {
  const draft = workoutDraft.get();
  if (!draft?.entries.length) return;
  const ei = Math.min(draft.entries.length - 1, Math.max(0, focusIndex(draft) + delta));
  save(focusOn(draft, ei));
  column()?.scrollTo({ top: 0, behavior: "smooth" });
}

const shortName = (name: string) =>
  name.length > 18
    ? `${name
        .replaceAll(/\s*\(.*?\)\s*/g, " ")
        .trim()
        .slice(0, 18)}…`
    : name;

const swipeSkip = "input, .stepper, .fc-sets, .rpe-chips";

function Nav({ draft, ei }: { draft: Draft; ei: number }) {
  const previous = draft.entries[ei - 1];
  const next = draft.entries[ei + 1];
  return (
    <div className="fc-nav">
      <button
        className="btn btn-secondary"
        data-act="focusNav"
        data-d="-1"
        disabled={!previous}
        onClick={() => go(-1)}
      >
        <Icon name="chevL" />
        <span>{previous ? shortName(entryName(t, previous)) : t("fc.start")}</span>
      </button>
      <button
        className="btn btn-secondary"
        data-act="focusNav"
        data-d="1"
        disabled={!next}
        onClick={() => go(1)}
      >
        <span>{next ? shortName(entryName(t, next)) : t("fc.end")}</span>
        <Icon name="chevR" />
      </button>
    </div>
  );
}

function Head({ model, draft, ei }: { model: Model; draft: Draft; ei: number }) {
  const en = draft.entries[ei];
  if (!en) return null;
  const first = ei === 0;
  return (
    <div className="fc-head">
      <button
        className="btn-icon"
        data-act="focusNav"
        data-d="-1"
        aria-label={t("fc.prev")}
        disabled={first}
        style={first ? { opacity: 0.3 } : undefined}
        onClick={() => go(-1)}
      >
        <Icon name="chevL" />
      </button>
      <div className="fc-title">
        <div className="fc-of">{t("fc.of", { n: ei + 1, total: draft.entries.length })}</div>
        <button
          className="fc-name"
          data-act="openExercise"
          data-id={en.exerciseId}
          onClick={() => void openExerciseDetail(en.exerciseId)}
        >
          {entryName(t, en)}
        </button>
      </div>
      <button
        className="btn-icon"
        data-act="exMenu"
        data-ei={ei}
        aria-label={t("fc.menu")}
        onClick={() => void exerciseMenu(model, ei)}
      >
        <Icon name="dots" />
      </button>
    </div>
  );
}

const setVolume = (s: DraftSet) => ((s.reps ?? 0) + (s.repsR ?? 0)) * (s.weightKg ?? 0);
const strength = (s: DraftSet) =>
  s.repsR === null ? (s.reps ?? 0) : Math.min(s.reps ?? 0, s.repsR);

function Summary({
  model,
  draft,
  en,
  kind,
  f,
}: {
  model: Model;
  draft: Draft;
  en: DraftEntry;
  kind: ExerciseKind;
  f: Format;
}) {
  const ws = workSets(en);
  const done = ws.filter((s) => s.done);
  const [first] = done;
  if (!first) return null;
  let text: ReactNode;
  if (kind === "sec")
    text = t("fc.total", {
      time: formatClock(
        done.reduce((sum, s) => sum + (s.durationSec ?? 0) + (s.durationSecR ?? 0), 0),
      ),
    });
  else {
    const volume = done.reduce((sum, s) => sum + setVolume(s), 0);
    const top = done.reduce((best, s) => {
      const a = s.weightKg ?? 0;
      const b = best.weightKg ?? 0;
      return a > b || (a === b && strength(s) > strength(best)) ? s : best;
    }, first);
    const last = lastSession(draft, contextOf(model), en.exerciseId);
    const lastVolume =
      last?.kind === "strength"
        ? last.list
            .slice(0, done.length)
            .reduce((sum, p) => sum + p.weight * (p.sides ? p.sides[0] + p.sides[1] : p.reps), 0)
        : 0;
    const change = lastVolume && volume ? (volume - lastVolume) / lastVolume : null;
    const weight = top.weightKg ? `${f.number(toUnit(top.weightKg, model.settings.unit))}×` : "";
    text = (
      <>
        <b>
          {volume
            ? f.volume(volume)
            : t("fc.reps", {
                count: done.reduce((sum, s) => sum + (s.reps ?? 0) + (s.repsR ?? 0), 0),
              })}
        </b>
        {` · ${t("fc.top", { set: `${weight}${repsText(top)}` })}`}
        {change !== null && Math.abs(change) >= 0.005 ? (
          <>
            {" "}
            <span className={change > 0 ? "up" : "down"}>
              {`${change > 0 ? "↑" : "↓"} ${nf(Math.abs(change) * 100, 0)} %`}
            </span>
          </>
        ) : null}
      </>
    );
  }
  return (
    <div className="ex-sum">
      <span className="dots">
        {ws.map((s) => (
          <i key={s.uid} className={s.done ? "on" : ""} />
        ))}
      </span>
      <span>{text}</span>
    </div>
  );
}

const pillValue = (settings: Settings, f: Format, s: DraftSet, kind: ExerciseKind) =>
  kind === "sec"
    ? s.durationSec
      ? `${s.durationSec}${s.durationSecR === null ? "" : `/${s.durationSecR}`} s`
      : "–"
    : s.reps !== null || s.weightKg !== null
      ? `${s.weightKg ? f.number(toUnit(s.weightKg, settings.unit)) : "0"}×${s.reps ?? "?"}${s.repsR === null ? "" : `/${s.repsR}`}`
      : "–";

function step(
  model: Model,
  ei: number,
  si: number,
  field: "weightKg" | "count" | "countR",
  d: 1 | -1,
) {
  const draft = workoutDraft.get();
  if (!draft) return;
  save(stepValue(draft, contextOf(model), ei, si, field, d));
  vibrate(model.settings, 8);
  const name = field === "weightKg" ? "setW" : field === "count" ? "setB" : "setBR";
  replay(
    document.querySelector(`.fc-cur [data-in="${name}"][data-ei="${ei}"][data-si="${si}"]`),
    d > 0 ? "fx-roll-up" : "fx-roll-down",
  );
}

function Stepper({
  label,
  less,
  more,
  onStep,
  children,
}: {
  label: string;
  less: string;
  more: string;
  onStep: (d: 1 | -1) => void;
  children: ReactNode;
}) {
  const button = (d: 1 | -1, icon: IconName, aria: string) => (
    <button data-act="step" aria-label={aria} onClick={() => onStep(d)}>
      <Icon name={icon} />
    </button>
  );
  return (
    <div className="fc-big">
      <div className="stepper-label">{label}</div>
      <div className="stepper">
        {button(-1, "minus", less)}
        {children}
        {button(1, "plus", more)}
      </div>
    </div>
  );
}

function Current({
  model,
  draft,
  ei,
  si,
  kind,
  f,
}: {
  model: Model;
  draft: Draft;
  ei: number;
  si: number;
  kind: ExerciseKind;
  f: Format;
}) {
  const { settings } = model;
  const en = draft.entries[ei];
  const s = en?.sets[si];
  if (!en || !s) return null;
  const ws = workSets(en);
  const no = en.sets.slice(0, si + 1).filter((x) => !x.warmup).length;
  const hints = hintsFor(draft, contextOf(model), ei, si);
  const sec = kind === "sec";
  const uni = en.uni;
  const d = { "data-ei": ei, "data-si": si };
  const count = sec ? s.durationSec : s.reps;
  const countR = sec ? s.durationSecR : s.repsR;
  const change = (field: "weightKg" | "count" | "countR", text: string) => {
    const live = workoutDraft.get();
    if (!live) return;
    const key = field === "count" ? (sec ? "durationSec" : "reps") : sec ? "durationSecR" : "repsR";
    workoutDraft.set(
      field === "weightKg"
        ? setValue(live, ei, si, "weightKg", kgOf(settings, text))
        : setValue(live, ei, si, key, countOf(text)),
    );
  };
  const rpe = (v: number) => {
    const live = workoutDraft.get();
    if (live) save(setValue(live, ei, si, "rpe", s.rpe === v ? null : v));
  };
  return (
    <div className="fc-cur">
      <div className="fc-label">
        <b>
          {`${s.warmup ? t("fc.warmup") : t("fc.set", { n: no, total: ws.length })}${s.done ? " " : ""}`}
          {s.done ? <span className="badge accent">{t("fc.doneBadge")}</span> : null}
        </b>
      </div>
      <div className={`fc-steppers ${uni ? "uni" : ""}`}>
        <Stepper
          label={t(kind === "kg" ? "fc.weight" : "fc.extraWeight", { unit: settings.unit })}
          less={t("fc.lessWeight")}
          more={t("fc.moreWeight")}
          onStep={(dir) => step(model, ei, si, "weightKg", dir)}
        >
          <NumberInput
            className="fc-in"
            inputMode={padMode(settings, "decimal")}
            data-in="setW"
            {...d}
            value={inputWeight(settings, s.weightKg)}
            placeholder={hints.weightKg ? inputWeight(settings, hints.weightKg) : ""}
            aria-label={t("wo.weight")}
            canonical={(text) => inputWeight(settings, kgOf(settings, text))}
            onText={(text) => change("weightKg", text)}
          />
        </Stepper>
        <Stepper
          label={uni ? t(sec ? "fc.secLeft" : "fc.repsLeft") : t(sec ? "wo.seconds" : "wo.reps")}
          less={t("fc.less")}
          more={t("fc.more")}
          onStep={(dir) => step(model, ei, si, "count", dir)}
        >
          <NumberInput
            className="fc-in"
            inputMode={padMode(settings, "numeric")}
            data-in="setB"
            {...d}
            value={count === null ? "" : String(count)}
            placeholder={hints.count ? String(hints.count) : ""}
            aria-label={t(
              sec ? (uni ? "wo.secondsLeft" : "wo.seconds") : uni ? "wo.repsLeft" : "wo.reps",
            )}
            canonical={cleanCount}
            onText={(text) => change("count", text)}
          />
        </Stepper>
        {uni ? (
          <Stepper
            label={t(sec ? "fc.secRight" : "fc.repsRight")}
            less={t("fc.lessRight")}
            more={t("fc.moreRight")}
            onStep={(dir) => step(model, ei, si, "countR", dir)}
          >
            <NumberInput
              className="fc-in"
              inputMode={padMode(settings, "numeric")}
              data-in="setBR"
              {...d}
              value={countR === null ? "" : String(countR)}
              placeholder={hints.countR === null ? "" : String(hints.countR)}
              aria-label={t(sec ? "wo.secondsRight" : "wo.repsRight")}
              enterKeyHint="done"
              canonical={cleanCount}
              onText={(text) => change("countR", text)}
            />
          </Stepper>
        ) : null}
      </div>
      {settings.rpeColumn ? (
        <div className="rpe-chips">
          <span className="tiny dim bold" style={{ width: 30 }}>
            RPE
          </span>
          {[6, 7, 8, 9, 10].map((v) => (
            <button
              key={v}
              data-act="rpePick"
              data-v={v}
              {...d}
              className={s.rpe === v ? "active" : ""}
              onClick={() => rpe(v)}
            >
              {v}
            </button>
          ))}
        </div>
      ) : null}
      <button
        className={`btn ${s.done ? "btn-secondary" : "btn-primary"} btn-lg btn-block`}
        data-act="setDone"
        {...d}
        onClick={() => completeAt(model, ei, si)}
      >
        <Icon name={s.done ? "undo" : "check"} />
        {` ${t(s.done ? "fc.undo" : "wo.setDone")}`}
      </button>
      <div className="row">
        {kind === "kg" && feature(model.settingsFields, "f_plates") ? (
          <button
            className="btn btn-ghost btn-sm"
            data-act="plates"
            {...d}
            onClick={() => void openPlates(null, { entry: ei, set: si })}
          >
            <Icon name="plate" />
            {` ${t("fc.plates")}`}
          </button>
        ) : null}
        <span className="grow" />
        <button
          className="btn btn-ghost btn-sm"
          data-act="setMenu"
          {...d}
          onClick={() => void setMenu(model, ei, si, f)}
        >
          <Icon name="dots" />
          {` ${t("fc.setOptions")}`}
        </button>
      </div>
    </div>
  );
}

function Done({ model, draft, ei }: { model: Model; draft: Draft; ei: number }) {
  const en = draft.entries[ei];
  if (!en) return null;
  const next = draft.entries[ei + 1];
  return (
    <div className="fc-done">
      <div className="big-check">
        <Icon name="check" />
      </div>
      <h3>{t("fc.exerciseDone", { name: entryName(t, en) })}</h3>
      <p className="small dim mt-8">
        {t("fc.setsDone", { count: workSets(en).length })}
        {next ? t("fc.continueWith", { name: entryName(t, next) }) : ""}
      </p>
      <div className="row mt-16" style={{ justifyContent: "center", flexWrap: "wrap" }}>
        <button
          className="btn btn-secondary"
          data-act="setAdd"
          data-ei={ei}
          onClick={() => addSetAt(model, ei)}
        >
          <Icon name="plus" />
          {` ${t("fc.oneMore")}`}
        </button>
        {next ? (
          <button className="btn btn-primary" data-act="focusNav" data-d="1" onClick={() => go(1)}>
            {`${t("fc.next")} `}
            <Icon name="chevR" />
          </button>
        ) : (
          <button
            className="btn btn-primary"
            data-act="woFinish"
            onClick={() => void finishWorkout(model)}
          >
            <Icon name="check" />
            {` ${t("wo.finish")}`}
          </button>
        )}
      </div>
    </div>
  );
}

export function FocusView({ model, draft, f }: { model: Model; draft: Draft; f: Format }) {
  const ei = focusIndex(draft);
  const en = draft.entries[ei];
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const shown = useRef<string | null>(null);
  const uid = en?.uid ?? null;
  useLayoutEffect(() => {
    if (uid && shown.current && uid !== shown.current && motionFull(model.settings))
      replay(document.getElementById(`ex-${uid}`), "fx-up");
    shown.current = uid;
  }, [uid, model.settings]);
  if (!en) return null;
  const kind = kindIn(model, en.exerciseId);
  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    swipe.current =
      touch && !(event.target instanceof Element && event.target.closest(swipeSkip))
        ? { x: touch.clientX, y: touch.clientY }
        : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = swipe.current;
    const touch = event.changedTouches[0];
    swipe.current = null;
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) go(dx < 0 ? 1 : -1);
  };
  const touch = { onTouchStart, onTouchEnd };
  if (kind === "cardio")
    return (
      <>
        <div className="focus" id={`ex-${en.uid}`} {...touch}>
          <Head model={model} draft={draft} ei={ei} />
          <CardioCard
            model={model}
            draft={draft}
            index={ei}
            current={false}
            focus
            f={f}
            lit={null}
            onLight={() => {}}
          />
        </div>
        <Nav draft={draft} ei={ei} />
      </>
    );
  const selected = draft.selected;
  const si =
    selected?.entry === ei && en.sets[selected.set]
      ? selected.set
      : en.sets.findIndex((s) => !s.done);
  const numbers = setNumbers(en.sets);
  const fixed = en.sets.flatMap((s, i) =>
    s.fix && !s.warmup ? [en.sets.slice(0, i + 1).filter((x) => !x.warmup).length] : [],
  );
  const pick = (i: number) => {
    const live = workoutDraft.get();
    if (live) save({ ...live, selected: { entry: ei, set: i }, focus: ei });
  };
  return (
    <>
      <div className="focus" id={`ex-${en.uid}`} {...touch}>
        <Head model={model} draft={draft} ei={ei} />
        <PinNote model={model} exerciseId={en.exerciseId} className="center mt-8" />
        {en.formFix ? (
          <div className="center mt-8">
            <span className="hint-chip fix-line">
              <Icon name="refresh" size={13} style={smallIcon} />
              {` ${en.formFix.note ? t("wo.formFixNote", { note: en.formFix.note }) : t("wo.formFix")}`}
            </span>
          </div>
        ) : null}
        {fixed.length ? (
          <div className="center mt-8">
            <span className="hint-chip fix-line">
              <Icon name="refresh" size={13} style={smallIcon} />
              {` ${t("wo.fixSets", { list: fixed.join(", ") })}`}
            </span>
          </div>
        ) : null}
        <div className="center">
          <button
            className="exs-goal"
            data-act="goalEdit"
            data-ei={ei}
            onClick={() => void openGoalEditor(model, ei)}
          >
            {goalText(en, kind, f, true)}
          </button>
        </div>
        <EntryNotes entry={en} className="center small dim mt-8" />
        <div className="fc-sets">
          {en.sets.map((s, i) => {
            const label = numbers[i] ?? "W";
            return (
              <button
                key={s.uid}
                className={`fc-pill ${s.done ? "done" : ""} ${i === si ? "cur" : ""} ${s.warmup ? "warm" : ""}`}
                data-act="setSel"
                data-ei={ei}
                data-si={i}
                onClick={() => pick(i)}
              >
                <b>
                  {label}
                  {!s.warmup && s.kind ? (s.kind === "drop" ? "D" : "F") : ""}
                </b>
                <small>{pillValue(model.settings, f, s, kind)}</small>
              </button>
            );
          })}
          <button
            className="fc-pill add"
            data-act="setAdd"
            data-ei={ei}
            aria-label={t("fc.addSet")}
            onClick={() => addSetAt(model, ei)}
          >
            <Icon name="plus" />
          </button>
        </div>
        {si >= 0 ? (
          <Current model={model} draft={draft} ei={ei} si={si} kind={kind} f={f} />
        ) : (
          <Done model={model} draft={draft} ei={ei} />
        )}
        <Summary model={model} draft={draft} en={en} kind={kind} f={f} />
      </div>
      <Nav draft={draft} ei={ei} />
    </>
  );
}
