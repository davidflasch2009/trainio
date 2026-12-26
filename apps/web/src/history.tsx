import { entryName, exerciseName } from "@trainio/core/i18n";
import { e1rm, kmhValid, workoutScore, type Row } from "@trainio/core/analytics";
import {
  entryChanges,
  previousRun,
  type Change,
  type EntryChanges,
  type SetField,
} from "@trainio/core/compare";
import { formatClock, isoDate } from "@trainio/core/dates";
import { keyOf, write } from "@trainio/core/docs";
import { cardioOf, kindOf } from "@trainio/core/exercises";
import { formatter, type Format } from "@trainio/core/format";
import { intervalLength } from "@trainio/core/heart";
import { historyPage } from "@trainio/core/history";
import { modelOf, type Model } from "@trainio/core/model";
import { cardioTotals } from "@trainio/core/records";
import { workoutRemoval } from "@trainio/core/save";
import { bodyWeightMax, bodyWeightMin } from "@trainio/core/body";
import { workoutMetaFields, workoutMetaForm } from "@trainio/core/workout-meta";
import { feature } from "@trainio/core/settings";
import { toUnit } from "@trainio/core/units";
import {
  repsText,
  secText,
  workNumbers,
  strengthReps,
  volumeReps,
  workoutOf,
  type WorkoutEntry,
  type WorkoutSet,
} from "@trainio/core/workouts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { nf } from "./charts.tsx";
import { actionMenu, Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { Icon } from "./icons.tsx";
import { rawDoc, store, uiState, useModel, type UiState } from "./store.ts";
import { Breakdown, ScoreRing } from "./summary.tsx";
import { shareWorkout } from "./share.tsx";
import { toast, withUndo } from "./toast.tsx";
import {
  Delta,
  Dropdown,
  EmptyState,
  language,
  motionFull,
  smallIcon,
  t,
  useMinute,
} from "./ui.tsx";
import { cardioText, loadWorkout } from "./workout-actions.tsx";

const shortMonths = [
  "month.0",
  "month.1",
  "month.2",
  "month.3",
  "month.4",
  "month.5",
  "month.6",
  "month.7",
  "month.8",
  "month.9",
  "month.10",
  "month.11",
] as const;
const weekdayHeads = ["wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6", "wd.0"] as const;
const pad = (n: number) => String(n).padStart(2, "0");
const longMonth = (month: number) =>
  new Date(2000, month, 1).toLocaleDateString(language, { month: "long" });
const longDate = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
const clockTime = (ms: number) =>
  t("hist.time", {
    time: new Date(ms).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }),
  });
const minutesOnly = (seconds: number) => (seconds ? `${Math.round(seconds / 60)} min` : "–");

export function MiniWorkout({ row, f }: { row: Row; f: Format }) {
  const [, month = 1, day = 1] = row.date.split("-").map(Number);
  return (
    <button
      className="card clickable tight mini-wo"
      data-act="openWorkout"
      data-id={row.id}
      style={{ width: "100%", textAlign: "left", color: "inherit", font: "inherit" }}
      onClick={() => openWorkoutDetail(row.id)}
    >
      <div className="date-box">
        <b>{day}</b>
        <span>{t(shortMonths[month - 1] ?? "month.0")}</span>
      </div>
      <div className="grow">
        <div className="bold ellipsis">{row.name}</div>
        <div className="mw-stats">
          <span>
            <Icon name="timer" size={13} style={smallIcon} />
            {` ${f.duration(row.durationSec)}`}
          </span>
          {row.sets || !row.cardioSec ? <span>{f.volume(row.volume)}</span> : null}
          {row.cardioSec || row.cardioKm ? (
            <span>
              <Icon name="heart" size={13} style={smallIcon} />
              {` ${f.duration(row.cardioSec)}`}
              {row.cardioKm ? ` · ${f.number(row.cardioKm, row.cardioKm < 100 ? 2 : 1)} km` : ""}
            </span>
          ) : null}
        </div>
      </div>
      <Icon name="chevR" className="li-chev" />
    </button>
  );
}

async function pickOfDay(model: Model, date: string) {
  const rows = model.index.rows.filter((r) => r.date === date);
  const f = formatter(language, model.settings.unit);
  const id = await actionMenu(
    longDate(date),
    rows.map((r) => ({
      key: r.id,
      label: r.name,
      sub: `${r.startedAt ? `${clockTime(r.startedAt)} · ` : ""}${f.duration(r.durationSec)}${r.cardioOnly ? ` · ${t("sum.cardio")}` : ` · ${t("sets.count", { count: r.sets })}`}`,
      icon: r.cardioOnly ? ("heart" as const) : ("dumbbell" as const),
    })),
  );
  if (id) openWorkoutDetail(id);
}

const setMonth = (y: number, m: number) => {
  const d = new Date(y, m, 1);
  uiState.set({ ...uiState.get(), calMonth: `${d.getFullYear()}-${d.getMonth()}` });
};

export function History({
  model,
  ui,
  f,
  now: time,
}: {
  model: Model;
  ui: UiState;
  f: Format;
  now: number;
}) {
  const now = new Date(time);
  const [cy = now.getFullYear(), cm = now.getMonth()] = ui.calMonth
    ? ui.calMonth.split("-").map(Number)
    : [];
  const rows = model.index.rows;
  const sunday = model.settings.weekStart === "sunday";
  const first = new Date(cy, cm, 1);
  const offset = sunday ? first.getDay() : (first.getDay() + 6) % 7;
  const daysInMonth = new Date(cy, cm + 1, 0).getDate();
  const byDate = new Map<string, Row[]>();
  for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  const heads = sunday ? [weekdayHeads[6], ...weekdayHeads.slice(0, 6)] : weekdayHeads;
  const firstYear = rows[0] ? Number(rows[0].date.slice(0, 4)) : now.getFullYear();
  const from = Math.min(cy, firstYear);
  const to = Math.max(cy, now.getFullYear());
  const years = Array.from({ length: to - from + 1 }, (_, i) => String(to - i));
  const today = isoDate(now);

  return (
    <>
      <div className="card">
        <div className="row between mb-8 cal-head">
          <button
            className="btn-icon"
            data-act="calNav"
            data-d="-1"
            aria-label={t("hist.prevMonth")}
            onClick={() => setMonth(cy, cm - 1)}
          >
            <Icon name="chevL" />
          </button>
          <div className="center">
            <div className="cal-pick">
              <Dropdown
                className="select cal-sel"
                value={String(cm)}
                options={shortMonths.map((_, i) => String(i))}
                label={(m) => longMonth(Number(m))}
                ariaLabel={t("hist.month")}
                onChange={(m) => setMonth(cy, Number(m))}
              />
              <Dropdown
                className="select cal-sel"
                value={String(cy)}
                options={years}
                label={(y) => y}
                ariaLabel={t("hist.year")}
                onChange={(y) => setMonth(Number(y), cm)}
              />
            </div>
          </div>
          <button
            className="btn-icon"
            data-act="calNav"
            data-d="1"
            aria-label={t("hist.nextMonth")}
            onClick={() => setMonth(cy, cm + 1)}
          >
            <Icon name="chevR" />
          </button>
        </div>
        <div className="cal">
          {heads.map((h) => (
            <span key={h} className="cal-h">
              {t(h)}
            </span>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <span key={`gap${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const d = i + 1;
            const iso = `${cy}-${pad(cm + 1)}-${pad(d)}`;
            const has = byDate.get(iso);
            return (
              <button
                key={iso}
                className={`${has ? "has" : ""} ${iso === today ? "today" : ""}`}
                disabled={!has}
                {...(has
                  ? has.length === 1
                    ? { "data-act": "openWorkout", "data-id": has[0]?.id }
                    : { "data-act": "calDay", "data-date": iso }
                  : {})}
                aria-label={t("hist.day", {
                  day: d,
                  names: has ? has.map((x) => x.name).join(", ") : t("hist.noTraining"),
                })}
                onClick={() => {
                  if (!has) return;
                  const [only] = has;
                  if (has.length === 1 && only) openWorkoutDetail(only.id);
                  else void pickOfDay(model, iso);
                }}
              >
                {d}
                {has ? (
                  <span className="cal-dots">
                    {has.slice(0, 3).map((x) => (
                      <i key={x.id} />
                    ))}
                    {has.length > 3 ? <b>+</b> : null}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      <MonthPages
        id="workoutHistory"
        rows={[...rows].reverse()}
        now={now}
        full={motionFull(model.settings)}
        count={(n) => t("hist.count", { count: n })}
        emptyMonth={t("hist.emptyMonth")}
        listClass="col"
        listAttr="data-history-month"
        act="histMore"
        empty={
          <div className="card mt-16">
            <EmptyState icon="history" title={t("hist.emptyTitle")} text={t("hist.emptyText")} />
          </div>
        }
        renderItem={(r) => <MiniWorkout key={r.id} row={r} f={f} />}
      />
    </>
  );
}

/* ---------- Workout detail ---------- */

/** "3 × 45 s" when all timed sets match, else the total seconds. */
function timedSummary(sets: readonly WorkoutSet[], uni: boolean) {
  const times = sets
    .filter((s) => s.done && !s.warmup && ((s.durationSec ?? 0) > 0 || (s.durationSecR ?? 0) > 0))
    .map((s) => {
      const left = s.durationSec ?? 0;
      const right = s.durationSecR ?? left;
      return uni || s.durationSecR !== undefined
        ? { label: `${left}/${right} s`, total: left + right }
        : { label: `${left} s`, total: left };
    });
  const [first] = times;
  if (!first) return "";
  if (times.every((x) => x.label === first.label)) return `${times.length} × ${first.label}`;
  return t("wd.secTotal", { n: times.reduce((sum, x) => sum + x.total, 0) });
}

const effortText = (en: WorkoutEntry) =>
  [
    en.effort ? t(`effort.${en.effort}`) : "",
    en.hr ? t("wd.pulse", { hr: en.hr }) : "",
    en.hiit ? t("wd.hiit", { rounds: en.hiit.rounds, length: intervalLength(en.hiit.work) }) : "",
  ]
    .filter(Boolean)
    .join(" · ");

const faded = (s: WorkoutSet) => (s.done ? undefined : { opacity: 0.45 });
const nameButton = { padding: 0, minHeight: 32, color: "var(--text)" };

const Chg = ({ change }: { change: Change }) => (
  <span className={`delta ${change.tone}`}>
    {change.diff ? <Icon name={change.diff > 0 ? "arrowUp" : "arrowDown"} /> : null}
    {change.text}
  </span>
);

/** A value's cells: the number, and next to it what changed, in a column of its own so the numbers
 * stay aligned. The column is there once a set of the exercise needs it. */
const cellsOf = (changes: EntryChanges | null) => {
  const has = (field: SetField) => changes?.sets.some((s) => s[field]);
  return {
    head: (field: SetField, label: string) => (
      <>
        <th className="r">{label}</th>
        {has(field) ? <th className="chg-col" /> : null}
      </>
    ),
    cell: (field: SetField, i: number, value: ReactNode, className = "r") => {
      const change = changes?.sets[i]?.[field];
      return (
        <>
          <td className={className}>{value}</td>
          {has(field) ? (
            <td className="chg-col">{change ? <Chg change={change} /> : null}</td>
          ) : null}
        </>
      );
    },
  };
};

function EntryTable({
  model,
  entry: en,
  changes,
  hasRpe,
  f,
}: {
  model: Model;
  entry: WorkoutEntry;
  changes: EntryChanges | null;
  hasRpe: boolean;
  f: Format;
}) {
  const { settings } = model;
  const exercise = model.exerciseById.get(en.exerciseId);
  const name = exerciseName(t, exercise) || entryName(t, en) || t("exercise.unknown");
  const kind = kindOf(exercise);
  const w = (kg: number) => f.number(toUnit(kg, settings.unit), 1);
  const { head: th, cell } = cellsOf(changes);
  const head = (
    <button
      className="link-btn"
      style={nameButton}
      data-act="openExercise"
      data-id={en.exerciseId}
      onClick={() => void openExerciseDetail(en.exerciseId)}
    >
      <b>{name}</b>
      {kind !== "cardio" && en.uni ? (
        <>
          {" "}
          <span className="badge">L/R</span>
        </>
      ) : null}
      {kind !== "cardio" && en.formFix ? (
        <>
          {" "}
          <span className="badge warn">{t("wd.formFix")}</span>
        </>
      ) : null}
    </button>
  );
  if (kind === "cardio" && exercise) {
    const info = cardioOf(exercise);
    const sections = en.sets.flatMap((s, at) => (s.durationSec || s.distKm ? [{ s, at }] : []));
    const total = cardioTotals(en.sets);
    const effort = effortText(en);
    const dist = info.mode === "dist";
    return (
      <div className="mt-16">
        <div className="row between">
          {head}
          <span className="tiny dim">{cardioText(f, total, info)}</span>
        </div>
        {effort ? <div className="tiny dim">{effort}</div> : null}
        {sections.length > 1 || info.mode !== "time" || changes?.sets.some((s) => s.seconds) ? (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  {sections.length > 1 ? <th>{t("wd.section")}</th> : null}
                  {th("seconds", t("wd.duration"))}
                  {dist ? (
                    <>
                      {th("km", "km")}
                      {th("kmh", "km/h")}
                    </>
                  ) : null}
                  {info.level ? (
                    <th className="r" colSpan={changes?.sets.some((s) => s.level) ? 2 : 1}>
                      {t(`level.${info.level}`)}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {sections.map(({ s, at }, i) => (
                  // Sections have no identity beyond their order.
                  // oxlint-disable-next-line react/no-array-index-key
                  <tr key={i} style={faded(s)}>
                    {sections.length > 1 ? <td>{i + 1}</td> : null}
                    {cell("seconds", at, s.durationSec ? formatClock(s.durationSec) : "–")}
                    {dist ? (
                      <>
                        {cell("km", at, s.distKm ? nf(s.distKm, 2) : "–")}
                        {cell(
                          "kmh",
                          at,
                          s.distKm && kmhValid(s.distKm, s.durationSec ?? 0)
                            ? nf(s.distKm / ((s.durationSec ?? 0) / 3600), 1)
                            : "–",
                        )}
                      </>
                    ) : null}
                    {info.level
                      ? cell(
                          "level",
                          at,
                          s.level !== undefined
                            ? `${nf(s.level, 1)}${info.level === "incline" ? " %" : info.level === "weight" ? " kg" : ""}`
                            : "–",
                        )
                      : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    );
  }
  const sec = kind === "sec";
  const weighted = sec && en.sets.some((s) => s.weightKg > 0);
  const volume = en.sets
    .filter((s) => s.done && !s.warmup)
    .reduce((sum, s) => sum + volumeReps(s) * s.weightKg, 0);
  const numbers = workNumbers(en.sets);
  return (
    <div className="mt-16">
      <div className="row between">
        {head}
        <span className="row" style={{ gap: 6 }}>
          <span className="tiny dim">{sec ? timedSummary(en.sets, en.uni) : f.volume(volume)}</span>
          {changes?.volume ? <Chg change={changes.volume} /> : null}
        </span>
      </div>
      {en.formFix?.note ? <div className="tiny dim">{en.formFix.note}</div> : null}
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>{t("wd.set")}</th>
              {sec
                ? th("seconds", t(en.uni ? "wd.timeLR" : "wd.time"))
                : th("weight", settings.unit)}
              {sec && !weighted
                ? null
                : weighted
                  ? th("weight", settings.unit)
                  : th("reps", t(en.uni ? "wd.repsLR" : "wd.reps"))}
              {hasRpe ? <th className="r">RPE</th> : null}
              {sec ? null : th("e1rm", "e1RM")}
            </tr>
          </thead>
          <tbody>
            {en.sets.map((s, i) => {
              const best = e1rm(s.weightKg, strengthReps(s), settings.e1rmFormula);
              return (
                // Sets have no identity beyond their order.
                // oxlint-disable-next-line react/no-array-index-key
                <tr key={i} style={faded(s)}>
                  <td>
                    {`${numbers[i] ?? ""}${!s.warmup && s.kind ? " " : ""}`}
                    {!s.warmup && s.kind ? (
                      <span
                        className={`badge ${s.kind === "fail" ? "danger" : "info"}`}
                        style={{ height: 18 }}
                      >
                        {s.kind === "drop" ? "D" : "F"}
                      </span>
                    ) : null}
                    {s.done ? null : (
                      <>
                        {" "}
                        <span className="tiny">{t("wd.open")}</span>
                      </>
                    )}
                    {s.fix && !s.warmup ? (
                      <>
                        {" "}
                        <span className="badge warn" style={{ padding: "1px 5px" }}>
                          {t("wd.formFix")}
                        </span>
                      </>
                    ) : null}
                  </td>
                  {sec ? cell("seconds", i, secText(s)) : cell("weight", i, w(s.weightKg))}
                  {sec && !weighted
                    ? null
                    : weighted
                      ? cell("weight", i, s.weightKg ? w(s.weightKg) : "–")
                      : cell("reps", i, repsText(s))}
                  {hasRpe ? <td className="r">{s.rpe ?? "–"}</td> : null}
                  {sec ? null : cell("e1rm", i, !s.fix && best ? w(best) : "–", "r dim")}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type Tile = readonly [label: string, value: ReactNode, change?: ReactNode];

function WorkoutDetail({ dialog, id }: { dialog: Dialog<null>; id: string }) {
  const model = useModel();
  const thisYear = new Date(useMinute()).getFullYear();
  const [open, setOpen] = useState(false);
  const fields = model.workoutFields.get(id);
  const workout = fields ? workoutOf(id, fields) : null;
  const { close } = dialog;
  useEffect(() => {
    if (!workout) close();
  }, [workout, close]);
  if (!workout || !fields) return null;
  const f = formatter(language, model.settings.unit);
  const row = model.index.rows.find((r) => r.id === id);
  const records = model.index.prEvents.filter((p) => p.workoutId === id);
  const score = feature(model.settingsFields, "f_score") ? workoutScore(model.index, id) : null;
  const hasRpe = workout.entries.some((en) => en.sets.some((s) => s.rpe !== null));
  const year = Number(workout.date.slice(0, 4));
  const notes = typeof fields.notes === "string" ? fields.notes : "";
  const before = model.settings.showLast ? previousRun(model, workout) : undefined;
  const changes = workout.entries.map((_, i) => entryChanges(model, workout, i, f));
  const compared = changes.some((e) => e?.volume || e?.sets.some((s) => Object.keys(s).length));
  const delta = (current: number, previous: number | undefined, neutral = false) =>
    previous && current !== previous ? (
      <em>
        <Delta current={current} previous={previous} f={f} neutral={neutral} />
      </em>
    ) : null;
  const tiles: Tile[] = [
    ...(row?.cardioOnly
      ? []
      : ([
          [t("sum.volume"), f.volume(row?.volume ?? 0), delta(row?.volume ?? 0, before?.volume)],
          [t("sum.sets"), row?.sets ?? 0, delta(row?.sets ?? 0, before?.sets)],
          ...(row?.avgRpe ? [[t("sum.rpe"), nf(row.avgRpe, 1)] as const] : []),
        ] satisfies Tile[])),
    ...(row && (row.cardioSec || row.cardioKm)
      ? ([
          [
            t("sum.cardio"),
            f.duration(row.cardioSec),
            delta(row.cardioSec, before?.cardioSec, true),
          ],
          ...(row.cardioKm
            ? [
                [
                  t("sum.distance"),
                  `${nf(row.cardioKm, row.cardioKm < 100 ? 2 : 1)} km`,
                  delta(row.cardioKm, before?.cardioKm),
                ] as const,
              ]
            : []),
        ] satisfies Tile[])
      : []),
  ];
  const n = tiles.length + 1;
  const editMenu = async () => {
    const key = await actionMenu(t("wd.editTitle"), [
      { key: "meta", label: t("wd.editMeta"), icon: "calendar" },
      { key: "sets", label: t("wd.editSets"), icon: "dumbbell" },
      { key: "del", label: t("wd.delete"), icon: "trash", danger: true },
    ]);
    if (key === "meta") openWorkoutMeta(id);
    else if (key === "sets") {
      close();
      loadWorkout(model, id, "edit");
    } else if (key === "del") {
      close();
      const name = workout.name || t("sum.untitled");
      withUndo(
        t("wd.deleted", { name, date: f.day(workout.date, { day: "numeric", month: "numeric" }) }),
        [keyOf("workouts", id), ...[...model.records.keys()].map((k) => keyOf("prs", k))],
        () => void write(store, workoutRemoval(model, id)),
      );
    }
  };
  return (
    <Modal
      dialog={dialog.id}
      title={workout.name || t("sum.untitled")}
      size="lg"
      foot={
        <>
          <button
            className="btn btn-secondary"
            data-x="share"
            onClick={() => shareWorkout(model, workout)}
            aria-label={t("sum.share")}
            title={t("sum.share")}
            style={{ flex: "0 0 auto" }}
          >
            <Icon name="share" />
          </button>
          <button
            className="btn btn-secondary"
            data-x="edit"
            style={{ flex: "1 1 auto", padding: "0 12px" }}
            onClick={() => void editMenu()}
          >
            {t("wd.edit")}
          </button>
          <button
            className="btn btn-primary"
            data-x="repeat"
            style={{ flex: "1 1 auto", padding: "0 12px" }}
            onClick={() => {
              close();
              loadWorkout(model, id, "repeat");
            }}
          >
            {t("wd.repeat")}
          </button>
        </>
      }
    >
      <button
        className="wd-when"
        data-x="meta"
        aria-label={t("wd.whenAria")}
        onClick={() => openWorkoutMeta(id)}
      >
        {`${longDate(workout.date)}${year !== thisYear ? ` ${year}` : ""}${workout.startedAt ? ` · ${clockTime(workout.startedAt)}` : ""} `}
        <Icon name="edit" />
      </button>
      {score ? (
        <div className="wd-score mt-12">
          <ScoreRing
            score={score}
            celebrate={false}
            small
            open={open}
            onToggle={() => setOpen(!open)}
          />
          <Breakdown score={score} open={open} onToggle={() => setOpen(!open)} />
        </div>
      ) : null}
      <div className={`pr-grid ${n === 3 ? "n3" : n % 2 ? "odd" : ""} mt-12`}>
        <button
          className="pr-box wd-edit"
          data-x="meta"
          aria-label={t("wd.durationAria")}
          onClick={() => openWorkoutMeta(id)}
        >
          <span>
            {`${t("sum.duration")} `}
            <Icon name="edit" />
          </span>
          <b>{n === 3 ? minutesOnly(workout.durationSec) : f.duration(workout.durationSec)}</b>
        </button>
        {tiles.map(([label, value, change]) => (
          <div key={label} className="pr-box">
            <span>{label}</span>
            <b>{value}</b>
            {change}
          </div>
        ))}
      </div>
      {records.length ? (
        <div className="mt-12 row wrap">
          {records.map((p) => (
            <span key={p.exerciseId} className="badge accent">
              <Icon name="trophy" />
              {` ${exerciseName(t, model.exerciseById.get(p.exerciseId))} ${f.weight(p.weight)} × ${p.reps}`}
            </span>
          ))}
        </div>
      ) : null}
      {notes ? (
        <div className="card tight mt-12" style={{ background: "var(--surface-2)" }}>
          <Icon name="note" size={16} style={{ verticalAlign: "-3px", marginRight: 6 }} />
          {notes}
        </div>
      ) : null}
      {compared ? <div className="tiny dim mt-16">{t("wd.changes")}</div> : null}
      {workout.entries.map((en, i) => (
        <EntryTable
          // An entry can repeat an exercise; its place is its identity.
          // oxlint-disable-next-line react/no-array-index-key
          key={i}
          model={model}
          entry={en}
          changes={changes[i] ?? null}
          hasRpe={hasRpe}
          f={f}
        />
      ))}
    </Modal>
  );
}

export const openWorkoutDetail = (id: string) => {
  if (!modelOf(store.docs()).workoutFields.has(id)) return toast(t("wd.notFound"), "error");
  void openDialog<null>((dialog) => <WorkoutDetail dialog={dialog} id={id} />);
};

/** Edit a saved workout's name, date, start time, duration, body weight and note. */
function WorkoutMeta({ dialog, id }: { dialog: Dialog<null>; id: string }) {
  const model = useModel();
  const { settings } = model;
  const [fields] = useState(() => rawDoc("workouts", id));
  const [form, setForm] = useState(() => workoutMetaForm(fields ?? {}, settings.unit, language));
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm({ ...form, [key]: event.target.value });
  const saveMeta = () => {
    if (!fields) return dialog.close();
    const result = workoutMetaFields(
      fields,
      form,
      settings.unit,
      isoDate(),
      Date.now(),
      t("sum.untitled"),
    );
    if ("error" in result)
      return toast(
        t(result.error, {
          min: nf(toUnit(bodyWeightMin, settings.unit), 0),
          max: nf(toUnit(bodyWeightMax, settings.unit), 0),
          unit: settings.unit,
        }),
        "warn",
      );
    void store.put(result.fields, keyOf("workouts", id));
    dialog.close();
    toast(t("fin.updated"), "success");
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t("wd.editTitle")}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="save" onClick={saveMeta}>
            <Icon name="check" />
            {` ${t("wo.save")}`}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field full">
          <span>{t("wo.name")}</span>
          <input
            className="input"
            id="wmName"
            value={form.name}
            placeholder={t("sum.untitled")}
            onChange={set("name")}
          />
        </label>
        <label className="field">
          <span>{t("wo.date")}</span>
          <input
            className="input"
            type="date"
            id="wmDate"
            value={form.date}
            max={isoDate()}
            onChange={set("date")}
          />
        </label>
        <label className="field">
          <span>{t("wd.startTime")}</span>
          <input
            className="input"
            type="time"
            id="wmTime"
            value={form.time}
            onChange={set("time")}
          />
        </label>
        <div className="field full">
          <span>{t("wd.duration")}</span>
          <div className="row wm-dur">
            <input
              className="input"
              id="wmH"
              inputMode="numeric"
              value={form.hours}
              aria-label={t("wd.hours")}
              onChange={set("hours")}
            />
            <span className="dim">h</span>
            <input
              className="input"
              id="wmM"
              inputMode="numeric"
              value={form.minutes}
              aria-label={t("wd.minutes")}
              onChange={set("minutes")}
            />
            <span className="dim">min</span>
          </div>
        </div>
        <label className="field full">
          <span>{t("wo.bodyWeight", { unit: settings.unit })}</span>
          <input
            className="input"
            id="wmBw"
            inputMode="decimal"
            value={form.weight}
            placeholder={t("wo.optional")}
            onChange={set("weight")}
          />
        </label>
        <label className="field full">
          <span>{t("wd.note")}</span>
          <textarea
            className="textarea"
            id="wmNotes"
            style={{ minHeight: 70 }}
            value={form.notes}
            placeholder={t("wd.notePlaceholder")}
            onChange={set("notes")}
          />
        </label>
      </div>
    </Modal>
  );
}

const openWorkoutMeta = (id: string) =>
  void openDialog<null>((dialog) => <WorkoutMeta dialog={dialog} id={id} />);

/** Entries by month, newest first, one more month per tap with the reveal legacy shows. */
export function MonthPages<T extends { date: string }>({
  id,
  rows,
  now,
  full,
  count,
  emptyMonth,
  listClass,
  listAttr,
  act,
  empty,
  renderItem,
}: {
  id: string;
  rows: readonly T[];
  now: Date;
  full: boolean;
  count: (n: number) => string;
  emptyMonth: string;
  listClass: string;
  listAttr: string;
  act: string;
  empty: ReactNode;
  renderItem: (row: T) => ReactNode;
}) {
  const [months, setMonths] = useState(1);
  const list = useRef<HTMLDivElement>(null);
  const opened = useRef(months);
  const hadFocus = useRef(false);
  const page = historyPage(rows, months, now);
  useEffect(() => {
    if (months === opened.current) return undefined;
    opened.current = months;
    const month = list.current?.querySelector(".history-month:last-of-type");
    const more = list.current?.querySelector<HTMLElement>(".history-more");
    if (hadFocus.current) more?.focus({ preventScroll: true });
    if (!month || !full) return undefined;
    month.classList.add("revealing");
    void (month instanceof HTMLElement && month.offsetHeight);
    month.classList.add("open");
    more?.classList.add("revealing");
    const timer = setTimeout(() => {
      month.classList.remove("revealing", "open");
      more?.classList.remove("revealing");
    }, 300);
    return () => clearTimeout(timer);
  }, [months, full]);
  return (
    <div id={id} ref={list}>
      {rows.length ? (
        <>
          {page.groups.map((g) => (
            <section key={g.month} className="history-month">
              <div className="history-month-content">
                <div className="section-head">
                  <h4>
                    {new Date(`${g.month}-01T00:00`).toLocaleDateString(language, {
                      month: "long",
                      year: "numeric",
                    })}
                  </h4>
                  <span className="tiny dim">{count(g.items.length)}</span>
                </div>
                <div className={listClass} {...{ [listAttr]: g.month }}>
                  {g.items.length ? (
                    g.items.map(renderItem)
                  ) : (
                    <p className="small dim">{emptyMonth}</p>
                  )}
                </div>
              </div>
            </section>
          ))}
          {page.previous ? (
            <button
              key={page.previous}
              type="button"
              className="history-more"
              data-act={act}
              onClick={() => {
                hadFocus.current = Boolean(list.current?.contains(document.activeElement));
                setMonths(months + 1);
              }}
            >
              <span>
                {t("hist.more", { month: longMonth(Number(page.previous.slice(5)) - 1) })}
              </span>
              <Icon name="chevD" />
            </button>
          ) : null}
        </>
      ) : (
        empty
      )}
    </div>
  );
}
