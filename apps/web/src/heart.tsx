import { dayNumber, isoDate, isoWeek, weekStartOf } from "@trainio/core/dates";
import type { Draft } from "@trainio/core/draft";
import { kindOf } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import {
  ageOf,
  bpmOf,
  cardioItems,
  heartPlanOf,
  maxHeartRate,
  planWeek,
  restingAt,
  restingNow,
  vo2Class,
  vo2Estimate,
  zonesOf,
  type HeartPlan,
} from "@trainio/core/heart";
import { keyOf } from "@trainio/core/docs";
import { settingsKey, type Model } from "@trainio/core/model";
import type { Range } from "@trainio/core/progress";
import { feature } from "@trainio/core/settings";
import { parseNumber } from "@trainio/core/units";
import { weeksOf } from "@trainio/core/volume";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  barChart,
  barDS,
  chartColors,
  ChartCard,
  formatDay,
  lineDS,
  nf,
  timeLine,
} from "./charts.tsx";
import { Modal, openDialog, promptDialog, type Dialog } from "./dialogs.tsx";
import { playSound, vibrate } from "./feedback.ts";
import { Icon } from "./icons.tsx";
import { rawDoc, saveSettings, store, uiState, useModel, workoutDraft } from "./store.ts";
import { toast, withUndo } from "./toast.tsx";
import { Delta, EmptyState, InfoBtn, relDays, replay, t } from "./ui.tsx";
import { setupHiitQuick } from "./hiit.tsx";

const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
const vo2Labels = ["vo2.0", "vo2.1", "vo2.2", "vo2.3", "vo2.4", "vo2.5", "vo2.6"] as const;
const zoneKeys = [1, 2, 3, 4, 5] as const;
const rhrTaps = 20;
const short = { day: "2-digit", month: "2-digit" } as const;

/** Everything the heart views derive from the model at a day. */
export function heartOf(model: Model, today: number, draft: Draft | null) {
  const settings = model.settingsFields;
  const year = new Date(today * 864e5).getUTCFullYear();
  const age = ageOf(settings, year);
  const max = maxHeartRate(settings, year);
  const rates = model.restingRates;
  const now = restingNow(rates, today);
  const zones = max ? zonesOf(max.bpm, now ? now.base : null) : null;
  const bounds = zones ? zones.map((z) => z.hi) : null;
  const estimates = max
    ? rates.map((r) => ({ x: r.day, y: vo2Estimate(max.bpm, restingAt(rates, r.day) ?? r.bpm) }))
    : [];
  const measured = model.heartEntries.flatMap((h) =>
    h.vo2 ? [{ x: dayNumber(h.date), y: h.vo2 }] : [],
  );
  const lastEstimate = estimates.at(-1);
  const lastMeasured = measured.at(-1);
  const vo2 =
    lastMeasured && (!lastEstimate || lastMeasured.x >= lastEstimate.x)
      ? { v: lastMeasured.y, day: lastMeasured.x, estimated: false }
      : lastEstimate
        ? { v: lastEstimate.y, day: lastEstimate.x, estimated: true }
        : null;
  const isCardio = (id: string) => kindOf(model.exerciseById.get(id)) === "cardio";
  const sources = [
    ...model.workouts,
    ...(draft && !draft.editing
      ? [
          {
            id: draft.id,
            date: draft.date,
            entries: draft.entries.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })),
          },
        ]
      : []),
  ];
  const items = (from: number, to: number) =>
    cardioItems(sources, from, to, isCardio, bounds, dayNumber);
  const plan = heartPlanOf(settings);
  const week = weekStartOf(today, model.settings.weekStart);
  const thisWeek = items(week, week + 6);
  return {
    age,
    max,
    rates,
    now,
    zones,
    estimates,
    measured,
    vo2,
    vo2Class: vo2 ? vo2Class(vo2.v, age, settings.sex) : null,
    items,
    plan,
    planWeek: plan ? { ...planWeek(thisWeek), plan } : null,
    thisWeek,
  };
}
type Heart = ReturnType<typeof heartOf>;

/* ---------- Dialogs ---------- */

const saveHeart = (date: string, patch: Record<string, number | string>) =>
  store.put({ ...rawDoc("heart", `d${date}`), date, ...patch }, keyOf("heart", `d${date}`));

function Measure({ dialog, model, today }: { dialog: Dialog<null>; model: Model; today: number }) {
  const [mode, setMode] = useState<"tap" | "count">(
    model.settingsFields.rhrMode === "count" ? "count" : "tap",
  );
  const [stage, setStage] = useState<"run" | "counting" | "countInput" | "result" | "manual">(
    "run",
  );
  const [taps, setTaps] = useState<number[]>([]);
  const [hint, setHint] = useState("");
  const [result, setResult] = useState<{ bpm: number; shaky: boolean; how: string } | null>(null);
  const [left, setLeft] = useState(30);
  const [count, setCount] = useState("");
  const [manual, setManual] = useState("");
  const tapButton = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const now = restingNow(model.restingRates, today);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );
  const settings = model.settings;
  const pick = (m: "tap" | "count") => {
    stop();
    setMode(m);
    setStage("run");
    setTaps([]);
    setHint("");
    setLeft(30);
  };
  const done = (bpm: number, how: string) => {
    void saveHeart(isoDate(), { rhr: Math.round(bpm), rhrM: how });
    if (how !== "manual" && how !== model.settingsFields.rhrMode)
      void saveSettings({ rhrMode: how });
    toast(t("hr.saved", { bpm }), "success", { cat: "confirm" });
    dialog.close();
  };
  const show = (r: { bpm: number; shaky: boolean } | null, how: string) => {
    setResult(r ? { ...r, how } : { bpm: 0, shaky: false, how });
    setStage("result");
    const ok = r && r.bpm >= 30 && r.bpm <= 130;
    vibrate(settings, ok ? [30, 60, 30] : 120);
  };
  const tap = (time: number) => {
    const prev = taps.at(-1);
    let next = [...taps, time];
    if (prev !== undefined && time - prev > 2500) {
      next = [time];
      setHint(t("hr.restarted"));
    }
    setTaps(next);
    vibrate(settings, 6);
    replay(tapButton.current, "fx-beat");
    if (next.length >= rhrTaps) show(bpmOf(next), "tap");
  };
  const live = taps.length >= 5 ? bpmOf(taps) : null;
  const countStart = () => {
    const t0 = Date.now();
    playSound(settings, "warn");
    vibrate(settings, 40);
    setStage("counting");
    timer.current = setInterval(() => {
      const rest = 30 - (Date.now() - t0) / 1000;
      setLeft(rest);
      if (rest > 0) return;
      stop();
      playSound(settings, "double");
      vibrate(settings, [200, 80, 200]);
      setStage("countInput");
    }, 100);
  };
  const ring = 2 * Math.PI * 52;
  const counted = Number.parseInt(count, 10) > 0 ? Number.parseInt(count, 10) * 2 : null;
  const ok = result !== null && result.bpm >= 30 && result.bpm <= 130;
  let body: ReactNode;
  if (stage === "manual")
    body = (
      <>
        <label className="field">
          <span>{t("hr.manualLabel")}</span>
          <input
            className="input hr-num"
            id="hrMan"
            inputMode="numeric"
            autoComplete="off"
            placeholder={t("hr.manualPh")}
            value={manual}
            ref={(el) => el?.focus()}
            onChange={(e) => setManual(e.target.value)}
          />
        </label>
        <button
          className="btn btn-primary btn-block mt-12"
          data-x="msave"
          onClick={() => {
            const v = Number.parseInt(manual, 10);
            if (!(v >= 30 && v <= 130)) return toast(t("hr.range"), "warn");
            done(v, "manual");
          }}
        >
          {t("phase.save")}
        </button>
      </>
    );
  else if (stage === "result" && result)
    body = (
      <>
        <div className="hr-live big fx-pop">
          <b>{ok ? result.bpm : "–"}</b>
          <small>{t("hr.perMinute")}</small>
        </div>
        {!ok ? (
          <p className="small center hr-warn">{t("hr.bad")}</p>
        ) : result.shaky ? (
          <p className="small center hr-warn">{t("hr.shaky")}</p>
        ) : null}
        {ok && now ? (
          <p className="small dim center">
            {now.today
              ? t("hr.replaces", { bpm: now.last.bpm })
              : t("hr.avg7", { bpm: nf(now.base, 0) })}
          </p>
        ) : null}
        <div className="row mt-16" style={{ gap: 8 }}>
          <button className="btn btn-secondary grow" data-x="again" onClick={() => pick(mode)}>
            {t("hr.again")}
          </button>
          {ok ? (
            <button
              className="btn btn-primary grow"
              data-x="save"
              onClick={() => done(result.bpm, result.how)}
            >
              {t("phase.save")}
            </button>
          ) : null}
        </div>
      </>
    );
  else if (mode === "tap")
    body = (
      <>
        <button
          className="hr-tap"
          type="button"
          aria-label={t("hr.tapAria")}
          ref={tapButton}
          onPointerDown={(e) => {
            e.preventDefault();
            tap(e.timeStamp || performance.now());
          }}
        >
          <Icon name="heart" />
          <span>{t("hr.tap")}</span>
        </button>
        <div className="hr-live">
          <b id="hrBpm">{live ? live.bpm : "–"}</b>
          <small>/min</small>
        </div>
        <div className="hr-prog" aria-hidden="true">
          <i
            id="hrProg"
            style={{
              width: `${Math.min(100, (Math.max(0, taps.length - 1) / (rhrTaps - 1)) * 100)}%`,
            }}
          />
        </div>
        <p className="tiny dim center mt-8" id="hrHint">
          {hint || t("hr.tapHint", { n: rhrTaps })}
        </p>
      </>
    );
  else if (stage === "countInput")
    body = (
      <>
        <label className="field">
          <span>{t("hr.countLabel")}</span>
          <input
            className="input hr-num"
            id="hrCnt"
            inputMode="numeric"
            autoComplete="off"
            placeholder={t("hr.countPh")}
            value={count}
            ref={(el) => el?.focus()}
            onChange={(e) => setCount(e.target.value)}
          />
        </label>
        <div className="hr-live">
          <b id="hrBpm">{counted ?? "–"}</b>
          <small>/min</small>
        </div>
        <button
          className="btn btn-primary btn-block mt-8"
          data-x="csave"
          disabled={!(counted && counted >= 30 && counted <= 130)}
          onClick={() => counted && done(counted, "count")}
        >
          {t("phase.save")}
        </button>
      </>
    );
  else
    body = (
      <>
        <div className="hr-ring">
          <svg viewBox="0 0 120 120">
            <circle className="ring-bg" cx="60" cy="60" r="52" fill="none" strokeWidth="8" />
            <circle
              id="hrRing"
              className="ring-fg"
              cx="60"
              cy="60"
              r="52"
              fill="none"
              strokeWidth="8"
              strokeDasharray={ring}
              style={{ strokeDashoffset: String(ring * Math.min(1, Math.max(0, 1 - left / 30))) }}
            />
          </svg>
          <b id="hrSec">{Math.max(0, Math.ceil(left))}</b>
        </div>
        <div id="hrCtl">
          {stage === "counting" ? (
            <>
              <p className="center mt-16 bold">{t("hr.counting")}</p>
              <button
                className="btn btn-secondary btn-block mt-8"
                data-x="cstop"
                onClick={() => pick("count")}
              >
                {t("dialog.cancel")}
              </button>
            </>
          ) : (
            <>
              <button
                className="btn btn-primary btn-block btn-lg mt-16"
                data-x="cstart"
                onClick={countStart}
              >
                <Icon name="play" />
                {` ${t("hiit.start")}`}
              </button>
              <p className="tiny dim center mt-8">{t("hr.countHint")}</p>
            </>
          )}
        </div>
      </>
    );
  return (
    <Modal dialog={dialog.id} title={t("hr.measure")} info={t("hr.measureInfo")} size="sm">
      <div className="seg hr-mode" role="group" aria-label={t("hr.modeAria")}>
        <button
          data-mode="tap"
          className={mode === "tap" ? "active" : ""}
          onClick={() => pick("tap")}
        >
          {t("hr.modeTap")}
        </button>
        <button
          data-mode="count"
          className={mode === "count" ? "active" : ""}
          onClick={() => pick("count")}
        >
          {t("hr.modeCount")}
        </button>
      </div>
      <div
        className="hr-stage mt-16"
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.currentTarget
            .querySelector<HTMLButtonElement>('[data-x="csave"]:not([disabled]), [data-x="msave"]')
            ?.click();
        }}
      >
        {body}
      </div>
      <div className="center mt-8">
        <button
          className="link-btn"
          data-x="manual"
          onClick={() => {
            stop();
            setStage("manual");
          }}
        >
          {t("hr.manual")}
        </button>
      </div>
    </Modal>
  );
}

export const measureRhr = (model: Model, today: number) =>
  openDialog<null>((dialog) => <Measure dialog={dialog} model={model} today={today} />);

function Vo2Entry({ dialog }: { dialog: Dialog<null> }) {
  const today = isoDate();
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  return (
    <Modal
      dialog={dialog.id}
      title={t("hr.vo2Title")}
      info={t("hr.vo2Info")}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button
            className="btn btn-primary"
            data-x="ok"
            onClick={() => {
              const v = parseNumber(value);
              if (v === null || !(v >= 10 && v <= 95)) return toast(t("hr.vo2Range"), "warn");
              if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today)
                return toast(t("hr.vo2Date"), "warn");
              void saveHeart(date, { vo2: round(v, 1) });
              dialog.close();
            }}
          >
            {t("phase.save")}
          </button>
        </>
      }
    >
      <div className="row" style={{ gap: 8, alignItems: "flex-end" }}>
        <label className="field grow">
          <span>{t("hr.vo2Label")}</span>
          <input
            className="input"
            id="v2Val"
            inputMode="decimal"
            autoComplete="off"
            placeholder={t("hr.vo2Ph")}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <label className="field grow">
          <span>{t("hr.date")}</span>
          <input
            className="input"
            id="v2Date"
            type="date"
            value={date}
            max={today}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}

const vo2Entry = () => openDialog<null>((dialog) => <Vo2Entry dialog={dialog} />);

const how = (m: string) => (m === "tap" ? t("hr.tapped") : m === "count" ? t("hr.counted") : "");

function History({ dialog, model }: { dialog: Dialog<null>; model: Model }) {
  const list = model.heartEntries.toReversed();
  return (
    <Modal dialog={dialog.id} title={t("hr.historyTitle")} size="sm">
      {list.length ? (
        <div className="list">
          {list.map((h) => (
            <div className="list-item" key={h.id}>
              <span className="li-main">
                <span className="li-title">
                  {formatDay(dayNumber(h.date), {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                    year: "2-digit",
                  })}
                </span>
                <div className="li-sub">
                  {[
                    h.rhr ? `${t("hr.rhrValue", { bpm: h.rhr })}${how(h.how)}` : "",
                    h.vo2 ? t("hr.vo2Value", { v: nf(h.vo2, 1) }) : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </span>
              <button
                className="btn-icon"
                data-del={h.id}
                aria-label={t("hr.deleteEntry")}
                onClick={() =>
                  withUndo(t("hr.deleted"), [keyOf("heart", h.id)], () => {
                    void store.remove({ id: keyOf("heart", h.id) });
                  })
                }
              >
                <Icon name="trash" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState icon="heart" title={t("hr.noValues")} text={t("hr.noValuesText")} />
      )}
    </Modal>
  );
}

/** Reads the live model, so deleting and undo show at once. */
function HistoryLive({ dialog }: { dialog: Dialog<null> }) {
  return <History dialog={dialog} model={useModel()} />;
}
const heartHistory = () => openDialog<null>((dialog) => <HistoryLive dialog={dialog} />);

const limits = { sessions: [1, 14], hard: [0, 7], z2: [0, 900] } as const;

function PlanEdit({ dialog, model }: { dialog: Dialog<null>; model: Model }) {
  const cur = heartPlanOf(model.settingsFields);
  const [p, setP] = useState<HeartPlan>(
    cur ?? { sessions: 3, hard: 1, z2: 90, rhrGoal: null, vo2Goal: null },
  );
  const [rhr, setRhr] = useState(cur?.rhrGoal ? String(cur.rhrGoal) : "");
  const [vo2, setVo2] = useState(cur?.vo2Goal ? nf(cur.vo2Goal, 1) : "");
  const [home, setHome] = useState(feature(model.settingsFields, "homeHeart"));
  const unit = { sessions: "", hard: "×", z2: " min" } as const;
  const step = (k: keyof typeof limits, d: number) => {
    const [lo, hi] = limits[k];
    const next = { ...p, [k]: Math.min(hi, Math.max(lo, p[k] + d)) };
    if (k === "sessions" && next.hard > next.sessions) next.hard = next.sessions;
    if (k === "hard" && next.hard > next.sessions) next.sessions = next.hard;
    setP(next);
    vibrate(model.settings, 8);
  };
  const row = (k: keyof typeof limits, label: string, d: number) => (
    <div className="set-line" key={k}>
      <div className="sl-main">
        <div className="sl-title">{label}</div>
      </div>
      <div className="stepper hp-step">
        <button data-st={k} aria-label={t("hp.less", { label })} onClick={() => step(k, -d)}>
          <Icon name="minus" />
        </button>
        <b data-v={k}>{`${p[k]}${unit[k]}`}</b>
        <button data-st={k} aria-label={t("hp.more", { label })} onClick={() => step(k, d)}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
  return (
    <Modal
      dialog={dialog.id}
      title={t("hp.title")}
      size="sm"
      info={t("hp.info")}
      foot={
        <>
          <button
            className="btn btn-secondary"
            data-x={cur ? "off" : "cancel"}
            onClick={() => {
              dialog.close();
              if (cur)
                withUndo(
                  t("hp.ended"),
                  [settingsKey],
                  () => void saveSettings({ heartPlan: null }),
                );
            }}
          >
            {t(cur ? "hp.end" : "dialog.cancel")}
          </button>
          <button
            className="btn btn-primary"
            data-x="ok"
            onClick={() => {
              const rg = Number.parseInt(rhr, 10);
              const vg = parseNumber(vo2);
              void saveSettings({
                heartPlan: {
                  sessions: p.sessions,
                  hard: p.hard,
                  z2: p.z2,
                  rhrGoal: rg >= 30 && rg <= 120 ? rg : null,
                  vo2Goal: vg !== null && vg >= 10 && vg <= 95 ? round(vg, 1) : null,
                },
                homeHeart: home,
              });
              toast(t(cur ? "hp.saved" : "hp.active"), "success", {
                cat: cur ? "confirm" : "workout",
              });
              dialog.close();
            }}
          >
            {t(cur ? "phase.save" : "hp.activate")}
          </button>
        </>
      }
    >
      <div className="list">
        {row("sessions", t("hp.sessions"), 1)}
        {row("hard", t("hp.hard"), 1)}
        {row("z2", t("hp.easyMin"), 15)}
      </div>
      <h4 className="mt-16 mb-8">{t("hp.goals")}</h4>
      <div className="row" style={{ gap: 8 }}>
        <label className="field grow">
          <span>{t("hp.rhrGoal")}</span>
          <input
            className="input"
            id="hpRhr"
            inputMode="numeric"
            autoComplete="off"
            value={rhr}
            placeholder={t("hp.rhrPh")}
            onChange={(e) => setRhr(e.target.value)}
          />
        </label>
        <label className="field grow">
          <span>{t("hp.vo2Goal")}</span>
          <input
            className="input"
            id="hpVo2"
            inputMode="decimal"
            autoComplete="off"
            value={vo2}
            placeholder={t("hp.vo2Ph")}
            onChange={(e) => setVo2(e.target.value)}
          />
        </label>
      </div>
      <div className="list mt-12">
        <div className="set-line">
          <div className="sl-main">
            <div className="sl-title">{t("hp.onStart")}</div>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              id="hpHome"
              checked={home}
              aria-label={t("hp.onStart")}
              ref={(el) => el?.setAttribute("switch", "")}
              onChange={(e) => setHome(e.target.checked)}
            />
            <span />
          </label>
        </div>
      </div>
    </Modal>
  );
}

export const planEdit = (model: Model) =>
  openDialog<null>((dialog) => <PlanEdit dialog={dialog} model={model} />);

async function editAge(model: Model) {
  const v = await promptDialog({
    title: t("hr.birthYear"),
    label: t("hr.birthYearLabel"),
    value:
      typeof model.settingsFields.birthYear === "string" ||
      typeof model.settingsFields.birthYear === "number"
        ? String(model.settingsFields.birthYear)
        : "",
    placeholder: t("hr.birthYearPh"),
    inputMode: "numeric",
  });
  if (v === null) return;
  const y = Number.parseInt(v, 10);
  if (!(y > 1920 && y <= new Date().getFullYear() - 8)) return toast(t("hr.birthYearBad"), "warn");
  void saveSettings({ birthYear: y });
}

async function editMax(model: Model, heart: Heart) {
  const v = await promptDialog({
    title: t("hr.maxTitle"),
    label: t("hr.maxLabel"),
    value:
      typeof model.settingsFields.hrMax === "string" ||
      typeof model.settingsFields.hrMax === "number"
        ? String(model.settingsFields.hrMax)
        : "",
    placeholder: heart.max ? t("hr.maxEstimated", { bpm: heart.max.bpm }) : t("hr.maxPh"),
    inputMode: "numeric",
  });
  if (v === null) return;
  const n = Number.parseInt(v, 10);
  if (v.trim() && !(n >= 120 && n <= 230)) return toast(t("hr.maxBad"), "warn");
  void saveSettings({ hrMax: v.trim() ? n : null });
}

/* ---------- Plan bars, tiles and the start card ---------- */

const planBar = (label: string, cur: number, goal: number, unit = "") =>
  goal ? (
    <div className={`hp-row ${cur >= goal ? "ok" : ""}`}>
      <div className="hp-top">
        <span className="grow">{label}</span>
        <b>{`${cur}${unit}`}</b>
        <span className="dim">{`/ ${goal}${unit}`}</span>
        {cur >= goal ? <Icon name="check" /> : null}
      </div>
      <div className="hp-bar">
        <i style={{ width: `${Math.min(100, (cur / goal) * 100)}%` }} />
      </div>
    </div>
  ) : null;

function PlanBars({ week }: { week: NonNullable<Heart["planWeek"]> }) {
  const { plan } = week;
  const all = week.sessions >= plan.sessions && week.hard >= plan.hard && week.z2 >= plan.z2;
  return (
    <>
      {planBar(t("hp.barSessions"), week.sessions, plan.sessions)}
      {planBar(t("hp.barHard"), week.hard, plan.hard)}
      {planBar(t("hp.barEasy"), week.z2, plan.z2, " min")}
      {all ? (
        <div className="hp-done">
          <Icon name="checkCircle" />
          {` ${t("hp.weekDone")}`}
        </div>
      ) : null}
    </>
  );
}

const clickable = {
  textAlign: "left",
  color: "inherit",
  font: "inherit",
  cursor: "pointer",
} as const;
const toCardio = (onTab: () => void) => () => {
  uiState.set({ ...uiState.get(), progSub: "cardio" });
  onTab();
};

export function HeartTile({
  kind,
  model,
  today,
  onTab,
}: {
  kind: "rhr" | "vo2" | "heart";
  model: Model;
  today: number;
  onTab: () => void;
}) {
  const h = heartOf(model, today, workoutDraft.get());
  const progress = feature(model.settingsFields, "f_progress");
  const link = progress
    ? { className: "stat clickable", style: clickable, onClick: toCardio(onTab) }
    : { className: "stat" };
  if (kind === "rhr")
    return (
      <button
        className="stat clickable"
        data-act="rhrMeasure"
        style={clickable}
        onClick={() => void measureRhr(model, today)}
      >
        <div className="stat-label">
          <Icon name="heart" />
          {` ${t("hr.rhr")}`}
        </div>
        <div className="stat-value">
          {h.now ? h.now.last.bpm : "–"}
          <small>/min</small>
        </div>
        <div className="stat-sub">
          {h.now
            ? h.now.today
              ? t("hr.measuredToday")
              : `${relDays(h.now.last.day, today)} · ${t("hr.measureNow")}`
            : t("hr.tapToMeasure")}
        </div>
      </button>
    );
  if (kind === "vo2") {
    const inner = (
      <>
        <div className="stat-label">
          <Icon name="heart" />
          {" VO2max"}
        </div>
        <div className="stat-value">
          {h.vo2 ? nf(h.vo2.v, 1) : "–"}
          {h.vo2 ? <small>ml/kg/min</small> : null}
        </div>
        <div className="stat-sub ellipsis">
          {h.vo2
            ? `${h.vo2Class === null ? "" : `${t(vo2Labels[h.vo2Class] ?? "vo2.0")} · `}${t(h.vo2.estimated ? "hr.estimated" : "hr.measured")}`
            : !h.max
              ? t("hr.noBirthYear")
              : t("hr.measureFirst")}
        </div>
      </>
    );
    return progress ? <button {...link}>{inner}</button> : <div className="stat">{inner}</div>;
  }
  if (h.planWeek) {
    const { plan } = h.planWeek;
    const inner = (
      <>
        <div className="stat-label">
          <Icon name="heart" />
          {` ${t("hp.week")}`}
        </div>
        <div className="stat-value">
          {h.planWeek.sessions}
          <small>{t("hp.ofSessions", { n: plan.sessions })}</small>
        </div>
        <div className="stat-sub ellipsis">
          {t("hp.weekSub", {
            z2: h.planWeek.z2,
            z2Goal: plan.z2,
            hard: h.planWeek.hard,
            hardGoal: plan.hard,
          })}
        </div>
      </>
    );
    return progress ? <button {...link}>{inner}</button> : <div className="stat">{inner}</div>;
  }
  const byWorkout = new Map<string, number>();
  for (const it of h.thisWeek)
    byWorkout.set(it.workoutId, (byWorkout.get(it.workoutId) ?? 0) + it.seconds);
  const n = [...byWorkout.values()].filter((s) => s >= 600).length;
  return (
    <button
      className="stat clickable"
      data-act="heartPlan"
      style={clickable}
      onClick={() => void planEdit(model)}
    >
      <div className="stat-label">
        <Icon name="heart" />
        {` ${t("hp.week")}`}
      </div>
      <div className="stat-value">
        {n}
        <small>{t("hp.sessionsSmall")}</small>
      </div>
      <div className="stat-sub ellipsis">{t("hp.setUp")}</div>
    </button>
  );
}

/** The heart card on the start page, while a heart plan runs. */
export function HeartCard({ model, today }: { model: Model; today: number }) {
  const h = heartOf(model, today, workoutDraft.get());
  if (
    !feature(model.settingsFields, "f_heart") ||
    !feature(model.settingsFields, "homeHeart") ||
    !h.planWeek
  )
    return null;
  return (
    <div className="card mt-16 hp-card">
      <div className="row">
        <b className="grow hp-title">
          <Icon name="heart" />
          {` ${t("hp.thisWeek")}`}
        </b>
        <button
          className="btn-icon"
          data-act="heartPlan"
          aria-label={t("hp.edit")}
          onClick={() => void planEdit(model)}
        >
          <Icon name="edit" />
        </button>
      </div>
      <PlanBars week={h.planWeek} />
      <div className="row mt-12" style={{ gap: 8 }}>
        {h.now?.today ? null : (
          <button
            className="btn btn-secondary btn-sm grow"
            data-act="rhrMeasure"
            onClick={() => void measureRhr(model, today)}
          >
            <Icon name="heart" />
            {` ${t("hr.measure")}`}
          </button>
        )}
        <button
          className="btn btn-secondary btn-sm grow"
          data-act="hiitQuick"
          onClick={() => void setupHiitQuick(model)}
        >
          <Icon name="timer" />
          {` ${t("cd.intervals")}`}
        </button>
      </div>
    </div>
  );
}

/* ---------- The heart section of the cardio tab ---------- */

export function HeartSection({
  model,
  f,
  today,
  range,
  full,
}: {
  model: Model;
  f: Format;
  today: number;
  range: Range;
  full: boolean;
}) {
  const c = chartColors();
  const h = heartOf(model, today, workoutDraft.get());
  const p = h.plan;
  const inRange = h.rates.filter((x) => x.day >= range.from && x.day <= range.to);
  const first = inRange[0];
  const baseFirst = first ? restingAt(h.rates, first.day) : null;
  const estR = h.estimates.filter((x) => x.x >= range.from && x.x <= range.to);
  const measR = h.measured.filter((x) => x.x >= range.from && x.x <= range.to);
  const goalLine = (value: number | null | undefined) =>
    value
      ? { axis: "y" as const, lines: [{ value, label: t("hr.goal"), color: c.success }] }
      : undefined;
  const weeks = weeksOf(range, model.settings.weekStart);
  const running = weeks.indexOf(weekStartOf(today, model.settings.weekStart));
  const items = h.items(range.from, range.to);
  const per = (k: string) =>
    weeks.map((w) =>
      round(
        sum(
          items.filter((i) => i.effort === k && i.day >= w && i.day < w + 7).map((i) => i.seconds),
        ) / 60,
        0,
      ),
    );
  const eff = { easy: per("easy"), mod: per("mod"), hard: per("hard"), none: per("none") };
  const rated = sum(eff.easy) + sum(eff.mod) + sum(eff.hard);
  const stack = (label: string, data: number[], color: string) =>
    barDS(label, data, color, { borderRadius: 0, borderColor: c.surface, borderWidth: { top: 2 } });
  const ageCta = (
    <button
      className="btn btn-secondary btn-sm mt-8"
      data-act="heartAge"
      onClick={() => void editAge(model)}
    >
      <Icon name="user" />
      {` ${t("hr.enterBirthYear")}`}
    </button>
  );
  const version = [range.from, range.to, model.restingRates, model.heartEntries, model.workouts, p];
  const showDelta = h.now && baseFirst !== null && first && first.day < h.now.last.day;
  return (
    <>
      <div className="hr-actions">
        <button
          className="btn btn-primary grow"
          data-act="rhrMeasure"
          onClick={() => void measureRhr(model, today)}
        >
          <Icon name="heart" />
          {` ${t("hr.measure")}`}
        </button>
        <button
          className="btn btn-secondary grow"
          data-act="hiitQuick"
          onClick={() => void setupHiitQuick(model)}
        >
          <Icon name="timer" />
          {` ${t("hiit.title")}`}
        </button>
      </div>
      <div className="charts-grid">
        {h.planWeek ? (
          <div className="chart-card wide hp-card">
            <div className="cc-head">
              <span className="cc-title">{t("hp.thisWeekTitle")}</span>
              <button
                className="btn-icon"
                style={{ width: 36, height: 36 }}
                data-act="heartPlan"
                aria-label={t("hp.edit")}
                onClick={() => void planEdit(model)}
              >
                <Icon name="edit" />
              </button>
            </div>
            <PlanBars week={h.planWeek} />
          </div>
        ) : (
          <div className="chart-card wide hp-card">
            <div className="cc-head">
              <span className="cc-title">{t("hp.title")}</span>
              <InfoBtn text={t("hp.cardInfo")} />
            </div>
            <div>
              <button
                className="btn btn-secondary btn-sm mt-8"
                data-act="heartPlan"
                onClick={() => void planEdit(model)}
              >
                <Icon name="plus" />
                {` ${t("hp.setUpButton")}`}
              </button>
            </div>
          </div>
        )}
        <ChartCard
          id="h1"
          wide
          title={t("hr.rhr")}
          info={t("hr.rhrInfo")}
          big={h.now ? nf(h.now.base, 0) : "–"}
          small={
            h.now
              ? t("hr.rhrSmall", { bpm: h.now.last.bpm, when: relDays(h.now.last.day, today) })
              : t("hr.notMeasured")
          }
          delta={
            showDelta && h.now && baseFirst !== null ? (
              <Delta
                current={h.now.base}
                previous={baseFirst}
                f={f}
                invert
                text={(x) => `${x > 0 ? "+" : ""}${nf(x, 0)}`}
              />
            ) : null
          }
          sub={showDelta && first ? t("hr.since", { date: formatDay(first.day, short) }) : ""}
          extra={
            <div className="row mt-8" style={{ gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                data-act="heartHistory"
                onClick={() => void heartHistory()}
              >
                <Icon name="list" />
                {` ${t("hr.allValues")}`}
              </button>
            </div>
          }
          version={version}
          full={full}
          draw={() =>
            inRange.length
              ? timeLine(
                  [
                    lineDS(
                      t("hr.avg7Label"),
                      inRange.map((x) => ({
                        x: x.day,
                        y: round(restingAt(h.rates, x.day) ?? x.bpm, 1),
                      })),
                      c.accent,
                    ),
                    Object.assign(
                      lineDS(
                        t("hr.measurement"),
                        inRange.map((x) => ({ x: x.day, y: x.bpm })),
                        c.faint,
                      ),
                      {
                        showLine: false,
                        fill: false,
                        pointRadius: 3,
                      },
                    ),
                  ],
                  { tooltipFmt: (x) => `${nf(x, 0)}/min`, thresholds: goalLine(p?.rhrGoal) },
                )
              : null
          }
        />
        <ChartCard
          id="h2"
          wide
          title="VO2max"
          info={t("hr.vo2CardInfo")}
          big={h.vo2 ? nf(h.vo2.v, 1) : "–"}
          small={
            h.vo2
              ? `ml/kg/min · ${t(h.vo2.estimated ? "hr.estimated" : "hr.measured")}`
              : !h.max
                ? t("hr.noBirthYear")
                : t("hr.measureFirst")
          }
          sub={
            h.vo2Class !== null && h.age ? (
              <>
                <div className="vo2-scale" aria-hidden="true">
                  {vo2Labels.map((k, i) => (
                    <i key={k} className={i === h.vo2Class ? "on" : ""} />
                  ))}
                </div>
                <div className="vo2-lbl">
                  <b>{t(vo2Labels[h.vo2Class] ?? "vo2.0")}</b>
                  {` ${t("hr.forAge", { age: h.age })}${h.age < 20 ? ` ${t("hr.from20")}` : ""}`}
                </div>
              </>
            ) : (
              ""
            )
          }
          extra={
            <div className="row mt-8" style={{ gap: 8 }}>
              {h.max ? null : ageCta}
              <button
                className="btn btn-secondary btn-sm"
                data-act="vo2Entry"
                onClick={() => void vo2Entry()}
              >
                <Icon name="plus" />
                {` ${t("hr.enterVo2")}`}
              </button>
            </div>
          }
          version={version}
          full={full}
          draw={() =>
            estR.length || measR.length
              ? timeLine(
                  [
                    ...(estR.length ? [lineDS(t("hr.estimatedLabel"), estR, c.accent)] : []),
                    ...(measR.length
                      ? [
                          Object.assign(
                            lineDS(t("hr.measuredLabel"), measR, c.series[1] ?? c.accent),
                            {
                              showLine: measR.length > 1,
                              fill: false,
                              pointRadius: 4,
                            },
                          ),
                        ]
                      : []),
                  ],
                  {
                    tooltipFmt: (x) => nf(x, 1),
                    legend: estR.length > 0 && measR.length > 0,
                    thresholds: goalLine(p?.vo2Goal),
                  },
                )
              : null
          }
        />
        <div className="chart-card">
          <div className="cc-head">
            <span className="cc-title">{t("hr.zones")}</span>
            <InfoBtn text={t("hr.zonesInfo")} />
          </div>
          {h.zones && h.max ? (
            <>
              <div className="hz-list mt-8">
                {h.zones.map((z) => (
                  <div className={`hz-row hz-${z.i}`} key={z.i}>
                    <span className="hz-n">{z.i}</span>
                    <span className="grow">
                      <b>{t(`hz.${zoneKeys[z.i - 1] ?? 1}`)}</b>
                      <small>{t(`hz.${zoneKeys[z.i - 1] ?? 1}.feel`)}</small>
                    </span>
                    <span className="hz-b">{`${z.lo}–${z.hi}`}</span>
                  </div>
                ))}
              </div>
              <div className="tiny dim mt-8">
                {`${t("hr.maxPulse", { bpm: h.max.bpm })}${h.max.estimated ? ` ${t("hr.estimatedParen")}` : ""}${h.now ? ` · ${t("hr.restPulse", { bpm: Math.round(h.now.base) })}` : ` · ${t("hr.withoutRest")}`} · `}
                <button
                  className="link-btn hz-edit"
                  data-act="heartMax"
                  onClick={() => void editMax(model, h)}
                >
                  {t("hr.change")}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="small dim mt-8">{t("hr.needAge")}</p>
              <div>{ageCta}</div>
            </>
          )}
        </div>
        <ChartCard
          id="h3"
          title={t("hr.intensity")}
          info={t("hr.intensityInfo")}
          big={rated ? `${Math.round((sum(eff.easy) / rated) * 100)} %` : "–"}
          small={rated ? t("hr.easyInRange") : t("hr.noIntensity")}
          version={version}
          full={full}
          draw={() =>
            items.length
              ? barChart(
                  weeks.map((w) => t("pg.cw", { n: isoWeek(w).week })),
                  [
                    stack(t("effort.easy"), eff.easy, c.success),
                    stack(t("effort.mod"), eff.mod, c.warning),
                    stack(t("effort.hard"), eff.hard, c.danger),
                    ...(sum(eff.none) ? [stack(t("hr.noEffort"), eff.none, c.faint)] : []),
                  ],
                  { stacked: true, legend: true, running, tooltipFmt: (x) => `${nf(x, 0)} min` },
                )
              : null
          }
        />
      </div>
    </>
  );
}
