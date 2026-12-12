import { hasScore, streak, weekVolume, workoutScore, type Row } from "@trainio/core/analytics";
import { dayNumber, isoDate, weekday, weekStartOf } from "@trainio/core/dates";
import type { Draft } from "@trainio/core/draft";
import type { Format } from "@trainio/core/format";
import { goalState, goalsOf, type Goal } from "@trainio/core/goals";
import type { Model } from "@trainio/core/model";
import { kindOf } from "@trainio/core/exercises";
import { feature } from "@trainio/core/settings";
import { goalLabel } from "@trainio/core/summary";
import { nextPlanDay, plannedDays, templateMinutes } from "@trainio/core/templates";
import { toUnit } from "@trainio/core/units";
import type { CSSProperties, ReactNode } from "react";
import { actionMenu } from "./dialogs.tsx";
import { HeartCard, HeartTile } from "./heart.tsx";
import { MiniWorkout, openWorkoutDetail } from "./history.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { editGoal, goalMenu } from "./goals.tsx";
import { pickExercises } from "./picker.tsx";
import { uiState, workoutDraft } from "./store.ts";
import {
  Clock,
  Delta,
  EmptyState,
  goTab,
  InfoBtn,
  language,
  relDays,
  smallIcon,
  t,
} from "./ui.tsx";
import { loadWorkout, startCardio, startWorkout } from "./workout-actions.tsx";
import { openArrowImport } from "./imports.tsx";
import { SkyStartLine } from "./sky.tsx";

const weekdays = [
  "weekday.0",
  "weekday.1",
  "weekday.2",
  "weekday.3",
  "weekday.4",
  "weekday.5",
  "weekday.6",
] as const;
const weekdaysShort = ["wd.0", "wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6"] as const;
/** The start page tiles in legacy's order, with the feature each needs. */
export const homeTiles = [
  ["streak", ""],
  ["volume", ""],
  ["workouts", ""],
  ["next", ""],
  ["score", "f_score"],
  ["sets", ""],
  ["time", ""],
  ["month", ""],
  ["last", ""],
  ["consistency", ""],
  ["prs", "f_prs"],
  ["lift", ""],
  ["bw", "f_body"],
  ["cardio", ""],
  ["rhr", "f_heart"],
  ["vo2", "f_heart"],
  ["heart", "f_heart"],
] as const;
/** Is the tile there at all (its feature on)? */
export const tileAvailable = (fields: Model["settingsFields"], k: string) => {
  const tile = homeTiles.find(([key]) => key === k);
  return tile !== undefined && (!tile[1] || feature(fields, tile[1]));
};
const whenLabel = (n: { inDays: number; dow: number }) =>
  n.inDays === 0
    ? t("start.today")
    : n.inDays === 1
      ? t("start.tomorrow")
      : t(weekdays[n.dow] ?? "weekday.0");
/** The next planned workout of the active plan; today's counts until trained today. */
const nextOf = (model: Model, today: number) =>
  model.activePlan
    ? nextPlanDay(
        model.activePlan,
        model.templateById,
        today,
        model.index.rows.some((r) => r.day === today),
      )
    : null;

function startNext(model: Model, today: number) {
  const next = nextOf(model, today);
  if (next && !workoutDraft.get()) startWorkout(model, { template: next.template });
  else {
    if (!next && !workoutDraft.get()) uiState.set({ ...uiState.get(), trainSub: "plans" });
    goTab("training");
  }
}

async function startSheet(model: Model, today: number) {
  if (workoutDraft.get()) return goTab("training");
  const next = nextOf(model, today);
  const key = await actionMenu(t("start.workout"), [
    next && {
      key: "next",
      label: next.template.name,
      kicker: whenLabel(next),
      icon: "play",
      featured: true,
    },
    model.templates.length > 0 && { key: "pick", label: t("sheet.mine"), icon: "layers" },
    { key: "compose", label: t("sheet.compose"), icon: "list" },
    { key: "cardio", label: t("sheet.cardio"), icon: "heart", featured: "plain" },
    { key: "free", label: t("sheet.empty"), icon: "plus" },
    model.workouts.length > 0 && { key: "repeat", label: t("sheet.repeat"), icon: "repeat" },
  ]);
  if (key === "next" && next) startWorkout(model, { template: next.template });
  else if (key === "pick") {
    const isCardio = (id: string) => kindOf(model.exerciseById.get(id)) === "cardio";
    const id = await actionMenu(
      t("sheet.which"),
      model.templates.map((x) => ({
        key: x.id,
        label: x.name,
        sub: t("sheet.templateSub", {
          count: x.exercises.length,
          minutes: templateMinutes(x, isCardio, model.settings.defaultRestSec),
        }),
        icon: "dumbbell",
      })),
    );
    const template = id ? model.templateById.get(id) : undefined;
    if (template) startWorkout(model, { template });
  } else if (key === "free") startWorkout(model, { name: t("wo.free") });
  else if (key === "cardio") void startCardio(model);
  else if (key === "compose") {
    const ids = await pickExercises({ multi: true, title: t("sheet.pickTitle") });
    if (ids?.length)
      startWorkout(model, {
        name: t("wo.custom"),
        exercises: ids.flatMap((id) => model.exerciseById.get(id) ?? []),
      });
  } else if (key === "repeat") {
    const last = model.workouts.toSorted(
      (a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt,
    )[0];
    if (last) loadWorkout(model, last.id, "repeat");
  }
}

const clickable = {
  textAlign: "left",
  color: "inherit",
  font: "inherit",
  cursor: "pointer",
} as const;

function Stat({
  icon,
  label,
  value,
  sub,
  onClick,
  valueStyle,
}: {
  icon: IconName;
  label: string;
  value: ReactNode;
  sub: ReactNode;
  onClick?: () => void;
  valueStyle?: CSSProperties;
}) {
  const body = (
    <>
      <div className="stat-label">
        <Icon name={icon} />
        {` ${label}`}
      </div>
      <div className="stat-value" style={valueStyle}>
        {value}
      </div>
      <div className="stat-sub ellipsis">{sub}</div>
    </>
  );
  return onClick ? (
    <button className="stat clickable" style={clickable} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="stat">{body}</div>
  );
}

function Goals({ model, f }: { model: Model; f: Format }) {
  const goals = goalsOf(model.settingsFields);
  const name = (g: Goal) => model.exerciseById.get(g.exerciseId)?.name ?? t("exercise.unknown");
  const w = (kg: number) => f.weight(kg, 1);
  return (
    <>
      <div className="section-head">
        <h2>{t("goals.title")}</h2>
        <button
          className="link-btn"
          data-act="kgoalEdit"
          onClick={() => void editGoal(model, null)}
        >
          <Icon name="plus" size={15} style={smallIcon} />
          {` ${t("goals.add")}`}
        </button>
      </div>
      {goals.length ? (
        <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
          {goals.map((g) => {
            const { current, best, progress, reached } = goalState(g, model.index, model.workouts);
            const wr = g.type === "wr";
            const bestText = best
              ? t("goals.bestSet", { set: `${w(best.weight)} × ${best.reps}` })
              : "";
            const right = wr
              ? `${current ? w(current) : "–"} / ${w(g.kg)} · ${t("goals.reps", { reps: g.reps })}`
              : `${current ? w(current) : "–"} / ${w(g.kg)} 1RM`;
            const sub = reached
              ? [
                  t("goals.reached") +
                    (g.reachedAt
                      ? ` ${t("goals.on", { date: f.day(isoDate(new Date(g.reachedAt)), { day: "2-digit", month: "2-digit", year: "2-digit" }) })}`
                      : ""),
                  bestText,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : current
                ? `${t("goals.left", { weight: w(g.kg - current) })}${wr ? ` ${t("goals.atReps", { reps: g.reps })}` : ""} · ${bestText} · ${f.number(progress * 100, 0)} %`
                : wr && (model.index.sessions.get(g.exerciseId) ?? []).length
                  ? t("goals.noSet", { reps: g.reps })
                  : t("goals.noSets");
            return (
              <button
                key={g.id}
                className={`goal-item ${reached ? "reached" : ""}`}
                data-act="kgoalMenu"
                data-id={g.id}
                onClick={() => void goalMenu(model, g, `${name(g)} · ${goalLabel(f, g)}`)}
              >
                <div className="goal-top">
                  <b>
                    {reached ? (
                      <>
                        <Icon
                          name="trophy"
                          size={14}
                          style={{ ...smallIcon, color: "var(--accent-text)" }}
                        />
                        {` ${name(g)}`}
                      </>
                    ) : (
                      name(g)
                    )}
                  </b>
                  <span>{right}</span>
                </div>
                <div className="goal-bar" style={{ "--p": `${Math.round(progress * 100)}%` }}>
                  <i />
                </div>
                <div className="goal-sub">{sub}</div>
              </button>
            );
          })}
        </div>
      ) : (
        <button
          className="card clickable"
          data-act="kgoalEdit"
          style={{ width: "100%", textAlign: "left", color: "inherit", font: "inherit" }}
          onClick={() => void editGoal(model, null)}
        >
          <div className="bold">
            <Icon name="target" size={18} style={{ verticalAlign: "-3px", marginRight: 6 }} />
            {t("goals.set")}
          </div>
        </button>
      )}
    </>
  );
}

type TileProps = {
  kind: string;
  model: Model;
  today: number;
  now: number;
  f: Format;
  onTab: (tab: "training" | "progress") => void;
};

const plainStat = (label: string, value: ReactNode) => (
  <div className="stat">
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
  </div>
);

function Tile({ kind, model, today, now, f, onTab }: TileProps) {
  const { index, settings, settingsFields } = model;
  const rows = index.rows;
  const week = weekStartOf(today, settings.weekStart);
  const run = streak(rows, today, settings.weekStart);
  const { volume, before } = weekVolume(rows, today, settings.weekStart);
  const trainedToday = rows.some((r) => r.day === today);
  const next = nextOf(model, today);
  const unit = settings.unit;
  const inRange = (a: number, b: number) => rows.filter((r) => r.day >= a && r.day <= b);
  const end = trainedToday ? today : today - 1;
  const pair = (key: "sets" | "durationSec" | "cardioSec") => {
    const sum = (list: Row[]) => list.reduce((s, r) => s + r[key], 0);
    return [sum(inRange(week, today)), sum(inRange(week - 7, week - 7 + (end - week)))] as const;
  };
  const openProgress = (progSub: string) => {
    uiState.set({ ...uiState.get(), progSub });
    onTab("progress");
  };
  const in4w = (current: number, old: number, digits = 1) => {
    const x = toUnit(current - old, unit);
    return t("tile.in4w", { delta: `${x > 0 ? "+" : ""}${f.number(x, digits)}`, unit });
  };

  // Schlicht: the figures as plain text lines, without icons and extras.
  if (settings.design === "schlicht" && kind !== "score") {
    if (kind === "streak")
      return plainStat(
        t("tile.streak"),
        `${run.current} ${t("unit.weeks", { count: run.current })}`,
      );
    if (kind === "volume") return plainStat(t("tile.volumeWeek"), f.volume(volume));
    if (kind === "workouts") return plainStat(t("tile.workouts"), rows.length);
    if (kind === "next")
      return (
        <button
          className="stat clickable"
          data-act="startNext"
          onClick={() => startNext(model, today)}
        >
          <div className="stat-label">
            <Icon name="calendar" />
            {` ${t("tile.next")}`}
          </div>
          <div className="stat-value">
            {next
              ? next.template.name
              : model.activePlan
                ? t("tile.noDays")
                : t("tile.makePlanPlain")}
          </div>
        </button>
      );
  }

  switch (kind) {
    case "streak":
      return (
        <div className="stat">
          <div className="stat-label">
            <Icon name="flame" />
            {` ${t("tile.streak")} `}
            <InfoBtn text={t("tile.streakInfo")} />
          </div>
          <div className="stat-value">
            {run.current}
            <small>{t("unit.weeks", { count: run.current })}</small>
          </div>
          <div className="week-dots">
            {Array.from({ length: 7 }, (_, i) => (
              <i
                key={weekdaysShort[weekday(week + i)]}
                className={`${run.days.has(week + i) ? "on" : ""} ${week + i === today ? "today" : ""}`}
                title={t(weekdaysShort[weekday(week + i)] ?? "wd.0")}
              />
            ))}
          </div>
        </div>
      );
    case "volume":
      return (
        <div className="stat">
          <div className="stat-label">
            <Icon name="bolt" />
            {` ${t("tile.volume")} `}
            <InfoBtn text={t("tile.volumeInfo")} />
          </div>
          <div className="stat-value">{f.volume(volume)}</div>
          <div className="stat-sub">
            {`${t("tile.thisWeek")} `}
            <Delta current={volume} previous={before} f={f} />
          </div>
        </div>
      );
    case "workouts":
      return (
        <div className="stat">
          <div className="stat-label">
            <Icon name="trophy" />
            {` ${t("tile.workouts")}`}
          </div>
          <div className="stat-value">{rows.length}</div>
          {rows.length ? null : <div className="stat-sub">{t("tile.letsGo")}</div>}
        </div>
      );
    case "next":
      return (
        <button
          className="stat clickable"
          data-act="startNext"
          style={clickable}
          onClick={() => startNext(model, today)}
        >
          <div className="stat-label">
            <Icon name="calendar" />
            {` ${next ? whenLabel(next) : t("tile.next")}`}
          </div>
          <div className="stat-value" style={{ fontSize: 19 }}>
            {next ? next.template.name : "–"}
          </div>
          {next ? null : (
            <div className="stat-sub ellipsis">
              {model.activePlan ? t("tile.noDays") : t("tile.makePlan")}
            </div>
          )}
        </button>
      );
    case "score": {
      const scored = rows.filter(hasScore);
      const recentScores = scored
        .filter((r) => r.day > today - 28)
        .flatMap((r) => workoutScore(index, r.id)?.score ?? []);
      const last = scored.at(-1);
      return (
        <div className="stat">
          <div className="stat-label">
            <Icon name="target" />
            {` ${t("tile.score")} `}
            <InfoBtn text={t("tile.scoreInfo")} />
          </div>
          <div className="stat-value">
            {recentScores.length
              ? f.number(recentScores.reduce((a, b) => a + b, 0) / recentScores.length, 0)
              : "–"}
          </div>
          <div className="stat-sub">
            {last
              ? t("tile.lastScore", { score: workoutScore(index, last.id)?.score ?? 0 })
              : t("tile.noScore")}
          </div>
        </div>
      );
    }
    case "sets": {
      const [a, b] = pair("sets");
      return (
        <Stat
          icon="layers"
          label={t("tile.sets")}
          value={a}
          sub={
            <>
              {`${t("tile.thisWeek")} `}
              <Delta current={a} previous={b} f={f} />
            </>
          }
        />
      );
    }
    case "time": {
      const [a, b] = pair("durationSec");
      return (
        <Stat
          icon="timer"
          label={t("tile.time")}
          value={a ? f.duration(a) : "0 min"}
          sub={
            <>
              {`${t("tile.thisWeek")} `}
              <Delta current={a} previous={b} f={f} />
            </>
          }
        />
      );
    }
    case "cardio": {
      const [a, b] = pair("cardioSec");
      const link =
        feature(settingsFields, "f_progress") &&
        (feature(settingsFields, "f_cardio") || feature(settingsFields, "f_heart"));
      return (
        <Stat
          icon="heart"
          label={t("tile.cardio")}
          value={a ? f.duration(a) : "0 min"}
          sub={
            <>
              {`${t("tile.thisWeek")} `}
              <Delta current={a} previous={b} f={f} />
            </>
          }
          {...(link ? { onClick: () => openProgress("cardio") } : {})}
        />
      );
    }
    case "month": {
      const d = new Date(now);
      const m0 = dayNumber(isoDate(new Date(d.getFullYear(), d.getMonth(), 1)));
      const p0 = dayNumber(isoDate(new Date(d.getFullYear(), d.getMonth() - 1, 1)));
      return (
        <Stat
          icon="calendar"
          label={t("tile.month")}
          value={inRange(m0, today).length}
          sub={t("tile.lastMonth", { count: inRange(p0, m0 - 1).length })}
        />
      );
    }
    case "last": {
      const r = rows.at(-1);
      return (
        <Stat
          icon="history"
          label={t("tile.last")}
          value={r ? r.name : "–"}
          valueStyle={{ fontSize: 19 }}
          sub={r ? `${relDays(r.day, today)} · ${f.duration(r.durationSec)}` : t("tile.noneYet")}
          {...(r ? { onClick: () => {} } : {})}
        />
      );
    }
    case "consistency": {
      const goal =
        (model.activePlan ? plannedDays(model.activePlan, model.templateById) : 0) ||
        settings.weeklyGoal ||
        4;
      let hit = 0;
      for (let i = 1; i <= 8; i++) {
        const w = week - 7 * i;
        if (
          new Set(
            inRange(w, w + 6)
              .filter((r) => !r.cardioOnly)
              .map((r) => r.day),
          ).size >= goal
        )
          hit++;
      }
      return (
        <Stat
          icon="target"
          label={t("tile.consistency")}
          value={
            <>
              {hit}
              <small>{t("tile.of8")}</small>
            </>
          }
          sub={t("tile.goalHit", { goal })}
        />
      );
    }
    case "prs": {
      const events = index.prEvents.filter((p) => p.day > today - 30);
      const last = events.at(-1);
      return (
        <Stat
          icon="trophy"
          label={t("tile.prs")}
          value={
            <>
              {events.length}
              <small>{t("tile.in30")}</small>
            </>
          }
          sub={
            last
              ? `${model.exerciseById.get(last.exerciseId)?.name ?? ""} · ${relDays(last.day, today)}`
              : t("tile.noneYetPl")
          }
          {...(feature(settingsFields, "f_progress") && feature(settingsFields, "f_strength")
            ? { onClick: () => onTab("progress") }
            : {})}
        />
      );
    }
    case "lift": {
      const ex = model.exerciseById.get(settings.homeLiftEx);
      if (!ex)
        return (
          <Stat
            icon="trendUp"
            label={t("tile.lift")}
            value="–"
            sub={t("tile.pickExercise")}
            onClick={() => {}}
          />
        );
      const ss = (index.sessions.get(ex.id) ?? []).flatMap((s) =>
        s.kind === "strength" && s.best > 0 ? [s] : [],
      );
      const l = ss.at(-1);
      const old = l ? ss.findLast((x) => x.day <= l.day - 28) : undefined;
      return (
        <Stat
          icon="trendUp"
          label={ex.name}
          value={
            l ? (
              <>
                {f.number(toUnit(l.best, unit), 1)}
                <small>{unit}</small>
              </>
            ) : (
              "–"
            )
          }
          sub={
            l
              ? old
                ? in4w(l.best, old.best)
                : t("tile.estimated", { when: relDays(l.day, today) })
              : t("tile.notTrained")
          }
          onClick={() => {}}
        />
      );
    }
    case "rhr":
    case "vo2":
    case "heart":
      return <HeartTile kind={kind} model={model} today={today} onTab={() => onTab("progress")} />;
    case "bw": {
      const s = model.bodyWeights;
      const l = s.at(-1);
      const old = l ? s.findLast((x) => x.day <= l.day - 28) : undefined;
      return (
        <Stat
          icon="scale"
          label={t("tile.bodyWeight")}
          value={
            l ? (
              <>
                {f.number(toUnit(l.kg, unit), 1)}
                <small>{unit}</small>
              </>
            ) : (
              "–"
            )
          }
          sub={l ? (old ? in4w(l.kg, old.kg) : relDays(l.day, today)) : t("tile.notEntered")}
          {...(feature(settingsFields, "f_progress")
            ? { onClick: () => openProgress("body") }
            : {})}
        />
      );
    }
  }
  return null;
}

export function Start({
  model,
  today,
  now,
  f,
  running,
  onTab,
}: {
  model: Model;
  today: number;
  now: number;
  f: Format;
  running: Draft | null;
  onTab: (tab: "training" | "progress") => void;
}) {
  const { index, settings, settingsFields } = model;
  const rows = index.rows;
  const recentCount = settings.homeRecent;
  const recent = recentCount ? rows.slice(-recentCount).reverse() : [];
  const shownTiles = settings.homeTiles.filter((k) => tileAvailable(settingsFields, k));

  return (
    <>
      <div className="start-date">
        {new Date(now).toLocaleDateString(language, {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      </div>
      {model.settings.design === "sky" ? <SkyStartLine /> : null}
      {running ? (
        <button
          className="card clickable mt-16"
          data-act="go"
          data-tab="training"
          style={{ width: "100%", textAlign: "left", borderColor: "var(--accent-dim)" }}
          onClick={() => onTab("training")}
        >
          <div className="row">
            <span className="badge accent">
              <span
                className="pulse"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "currentColor",
                  animation: "pulse 1.4s infinite",
                }}
              />
              {" Live"}
            </span>
            <span className="grow" />
            <span className="wo-timer" data-tick="wo">
              <Clock since={running.startedAt} />
            </span>
          </div>
          <h3 className="mt-8">{running.name}</h3>
        </button>
      ) : null}
      {settings.homeStats ? (
        <div className="stat-grid mt-16">
          {shownTiles.map((k) => (
            <Tile key={k} kind={k} model={model} today={today} now={now} f={f} onTab={onTab} />
          ))}
        </div>
      ) : null}
      <div className="mt-16">
        {running ? (
          <button
            className="btn btn-hero"
            data-act="go"
            data-tab="training"
            onClick={() => onTab("training")}
          >
            <Icon name="play" />
            {` ${t("start.continue")}`}
          </button>
        ) : (
          <button
            className="btn btn-hero"
            data-act="startSheet"
            onClick={() => void startSheet(model, today)}
          >
            <Icon name="play" />
            {` ${t("start.workout")}`}
          </button>
        )}
      </div>
      <HeartCard model={model} today={today} />
      <Goals model={model} f={f} />
      {recentCount ? (
        <>
          <div className="section-head">
            <h2>{t("start.recent")}</h2>
            {rows.length ? (
              <button
                className="link-btn"
                data-act="showHistory"
                onClick={() => {
                  uiState.set({ ...uiState.get(), trainSub: "history" });
                  onTab("training");
                }}
              >
                {t("start.showAll")}
              </button>
            ) : null}
          </div>
          {recent.length ? (
            <div className="col">
              {recent.map((r) =>
                settings.design === "schlicht" ? (
                  <button
                    key={r.id}
                    className="home-workout"
                    data-act="openWorkout"
                    data-id={r.id}
                    onClick={() => openWorkoutDetail(r.id)}
                  >
                    <span>{r.name}</span>
                    <time dateTime={r.date}>
                      {f.day(r.date, { day: "2-digit", month: "short" })}
                    </time>
                  </button>
                ) : (
                  <MiniWorkout key={r.id} row={r} f={f} />
                ),
              )}
            </div>
          ) : (
            <div className="card">
              <EmptyState icon="dumbbell" title={t("start.emptyTitle")} text={t("start.emptyText")}>
                {feature(settingsFields, "f_arrow") ? (
                  <button
                    className="btn btn-secondary"
                    data-act="openArrow"
                    onClick={openArrowImport}
                  >
                    <Icon name="upload" />
                    {` ${t("start.arrow")}`}
                  </button>
                ) : null}
              </EmptyState>
            </div>
          )}
        </>
      ) : null}
    </>
  );
}
