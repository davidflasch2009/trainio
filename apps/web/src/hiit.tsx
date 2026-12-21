import { entryName } from "@trainio/core/i18n";
import { parseDuration } from "@trainio/core/dates";
import {
  finishHiit,
  skipHiitPhase,
  startHiit,
  toggleHiitPause,
  type Draft,
} from "@trainio/core/draft";
import { formatter } from "@trainio/core/format";
import {
  hiitKeys,
  hiitPhases,
  hiitPresets,
  hiitState,
  hiitTotal,
  intervalLength,
  type HiitConfig,
  type HiitRun,
} from "@trainio/core/heart";
import { modelOf, type Model } from "@trainio/core/model";
import { kindOf } from "@trainio/core/exercises";
import { useState, useSyncExternalStore } from "react";
import { confirmDialog, Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { playSound, vibrate } from "./feedback.ts";
import { Icon } from "./icons.tsx";
import { saveSettings, store, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { goTab, language, t } from "./ui.tsx";
import { minutesText, save, startCardio } from "./workout-actions.tsx";

const model = () => modelOf(store.docs());
const format = () => formatter(language, model().settings.unit);
const mmss = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const phaseName = (key: "warm" | "work" | "rest" | "cool") => t(`hiit.${key}`);
const useDraft = () => useSyncExternalStore(workoutDraft.subscribe, workoutDraft.get);

/* The clock of the running timer: 5 ticks a second, as long as the app runs. */
let now = Date.now();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const useNow = () => useSyncExternalStore(subscribe, () => now);

type Result = { complete: boolean; seconds: number; rounds: number; work: number; name: string };
let result: Result | null = null;
let running: Dialog<null> | null = null;
const resultListeners = new Set<() => void>();
const subscribeResult = (listener: () => void) => {
  resultListeners.add(listener);
  return () => void resultListeners.delete(listener);
};
const publishResult = (next: Result | null) => {
  result = next;
  for (const listener of resultListeners) listener();
};

/** Done or stopped: logs the time (see `finishHiit`) and shows how it went. */
function finish(complete: boolean) {
  const draft = workoutDraft.get();
  const run = draft?.hiit;
  const done = draft && finishHiit(draft, Date.now(), complete);
  if (!run || !done) return;
  save(done.draft);
  const { settings } = model();
  if (complete) {
    playSound(settings, "gong");
    vibrate(settings, [200, 100, 200, 100, 400]);
  }
  const name = done.entry ? entryName(t, done.entry) : "";
  if (running)
    publishResult({
      complete,
      seconds: done.seconds,
      rounds: done.rounds,
      work: run.cfg.work,
      name,
    });
  else if (done.entry)
    toast(
      t(complete ? "hiit.toastDone" : "hiit.toastStopped", {
        duration: format().duration(done.seconds),
      }),
      "success",
      { cat: "workout" },
    );
}

let lastPhase: { cfg: HiitConfig; i: number } | null = null;
let lastBeep = "";
/** Display, sound and vibration at each phase change, short beeps in the last 3 seconds. */
function tick() {
  now = Date.now();
  const run = workoutDraft.get()?.hiit;
  if (!run) {
    if (running && !result) running.close();
  } else {
    const st = hiitState(run, now);
    if (st.done) finish(true);
    else {
      const { settings } = model();
      if (!run.pausedAt) {
        if (lastPhase?.cfg === run.cfg && lastPhase.i !== st.i) {
          if (st.cur.key === "work") {
            playSound(settings, "double");
            vibrate(settings, [250, 100, 250]);
          } else {
            playSound(settings, "bell");
            vibrate(settings, 300);
          }
        }
        const s = Math.ceil(st.left);
        const beep = `${run.startedAt}:${run.pausedMs}:${st.i}:${s}`;
        if (s <= 3 && st.cur.len > 8 && beep !== lastBeep) {
          lastBeep = beep;
          playSound(settings, "warn");
        }
      }
      lastPhase = { cfg: run.cfg, i: st.i };
    }
  }
  for (const listener of listeners) listener();
}

/** Runs the timer's clock; returns the cleanup. */
export function hiitTicker() {
  const timer = setInterval(tick, 200);
  return () => clearInterval(timer);
}

const pillText = (run: HiitRun, at: number) => {
  const st = hiitState(run, at);
  if (st.done) return t("hiit.pillDone");
  return `${phaseName(st.cur.key)} · ${mmss(st.left)}${st.cur.round ? t("hiit.pillRound", { n: st.cur.round, total: run.cfg.rounds }) : ""}${run.pausedAt ? t("hiit.pillPaused") : ""}`;
};

/** The running timer on its cardio card; opens the timer. */
export function HiitPill({ run }: { run: HiitRun }) {
  const at = useNow();
  return (
    <button className="hiit-pill" data-act="hiitOpen" onClick={() => void openHiit()}>
      <Icon name="timer" />
      <span className="grow" data-hiit-pill>
        {pillText(run, at)}
      </span>
      <Icon name="chevR" />
    </button>
  );
}

type Form = Record<(typeof hiitKeys)[number], string>;
const formOf = (cfg: HiitConfig): Form => ({
  warm: minutesText(cfg.warm),
  work: minutesText(cfg.work),
  rest: minutesText(cfg.rest),
  rounds: String(cfg.rounds),
  cool: minutesText(cfg.cool),
});
const configOf = (form: Form): HiitConfig => ({
  warm: parseDuration(form.warm) ?? 0,
  work: parseDuration(form.work) ?? 0,
  rest: parseDuration(form.rest) ?? 0,
  rounds: Math.min(50, Math.max(0, Number.parseInt(form.rounds, 10) || 0)),
  cool: parseDuration(form.cool) ?? 0,
});

function Setup({ dialog, uid }: { dialog: Dialog<null>; uid: string }) {
  const [form, setForm] = useState(() => formOf(model().settings.hiit));
  const cfg = configOf(form);
  const field = (key: keyof Form) => (
    <label className="field" key={key}>
      <span>{t(`hiit.${key}`)}</span>
      <input
        className="input"
        data-hf={key}
        inputMode={key === "rounds" ? "numeric" : "decimal"}
        autoComplete="off"
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );
  const go = () => {
    if (!cfg.work || !cfg.rounds) return toast(t("hiit.need"), "warn");
    void saveSettings({ hiit: cfg });
    const draft = workoutDraft.get();
    if (!draft?.entries.some((e) => e.uid === uid)) return dialog.close();
    save(startHiit(draft, uid, cfg, Date.now()));
    const { settings } = model();
    playSound(settings, "warn");
    vibrate(settings, 40);
    dialog.close();
    void openHiit();
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t("hiit.title")}
      size="sm"
      info={t("hiit.info")}
      foot={
        <button className="btn btn-primary btn-block btn-lg" data-x="go" onClick={go}>
          <Icon name="play" />
          {` ${t("hiit.start")}`}
        </button>
      }
    >
      <div className="chips wrap">
        {hiitPresets.map((p) => (
          <button
            key={p.key}
            className={`chip${hiitKeys.every((k) => p[k] === cfg[k]) ? " active" : ""}`}
            data-hp={p.key}
            onClick={() => setForm(formOf(p))}
          >
            {`${p.rounds} × ${intervalLength(p.work)}`}
          </button>
        ))}
      </div>
      <div className="hiit-form mt-12">{hiitKeys.map(field)}</div>
      <p className="small mt-12">
        {`${t("hiit.total")} `}
        <b id="hiTot">
          {cfg.work && cfg.rounds
            ? t("hiit.totalValue", {
                duration: format().duration(hiitTotal(cfg)),
                rounds: cfg.rounds,
                length: intervalLength(cfg.work),
              })
            : "–"}
        </b>
      </p>
    </Modal>
  );
}

const change = (next: (d: Draft, at: number) => Draft) => {
  const live = workoutDraft.get();
  if (live) save(next(live, Date.now()));
};

const R = 120;
const L = 2 * Math.PI * R;

function Live({ run }: { run: HiitRun }) {
  const at = useNow();
  const st = hiitState(run, at);
  const phases = hiitPhases(run.cfg);
  const cur = st.done ? phases.at(-1) : st.cur;
  const i = st.done ? phases.length - 1 : st.i;
  const left = st.done ? 0 : st.left;
  if (!cur) return null;
  const following = phases[i + 1];
  const stop = async () => {
    const live = workoutDraft.get()?.hiit;
    if (!live) return;
    const { elapsed } = hiitState(live, Date.now());
    const ok = await confirmDialog({
      title: t("hiit.stopTitle"),
      text:
        elapsed >= 60
          ? t("hiit.stopLogged", { duration: format().duration(elapsed) })
          : t("hiit.stopNothing"),
      okLabel: t("hiit.stop"),
    });
    if (ok && workoutDraft.get()?.hiit) finish(false);
  };
  return (
    <div className={`hiit-run ph-${cur.key}${run.pausedAt ? " paused" : ""}`} id="hiRun">
      <div className="hiit-phase" id="hiPh">
        {run.pausedAt ? t("hiit.pause") : phaseName(cur.key)}
      </div>
      <div className="hiit-round dim" id="hiRd">
        {cur.round
          ? t("hiit.round", { n: cur.round, total: run.cfg.rounds })
          : cur.key === "warm"
            ? t("hiit.after", { rounds: run.cfg.rounds, length: intervalLength(run.cfg.work) })
            : t("hiit.almost")}
      </div>
      <div className="rest-ring hiit-ring">
        <svg viewBox="0 0 280 280">
          <circle className="ring-bg" cx="140" cy="140" r={R} fill="none" strokeWidth="14" />
          <circle
            id="hiRing"
            className="ring-fg"
            cx="140"
            cy="140"
            r={R}
            fill="none"
            strokeWidth="14"
            strokeDasharray={L}
            data-len={L}
            style={{ strokeDashoffset: String(L * (1 - left / cur.len)) }}
          />
        </svg>
        <div className="ring-txt">
          <b id="hiT">{mmss(left)}</b>
          <span className="dim small" id="hiNext">
            {following
              ? t("hiit.next", {
                  length: intervalLength(following.len),
                  phase: phaseName(following.key).toLowerCase(),
                })
              : t("hiit.last")}
          </span>
        </div>
      </div>
      <div className="hiit-line" aria-hidden="true">
        {phases.map((p, k) => (
          <i
            key={`${p.key}${p.round ?? ""}`}
            className={`hl-${p.key}${k < i ? " past" : ""}${k === i ? " cur" : ""}`}
            style={{ flexGrow: p.len }}
          >
            <b
              style={{
                width: k < i ? "100%" : k === i ? `${100 * (1 - left / p.len)}%` : "0%",
              }}
            />
          </i>
        ))}
      </div>
      <div className="small dim">
        {t("hiit.leftPre") ? `${t("hiit.leftPre")} ` : null}
        <b id="hiLeft">{mmss(st.total - st.elapsed)}</b>
        {` ${t("hiit.leftOf", { total: format().duration(st.total) })}`}
      </div>
      <div className="row" style={{ width: "100%", gap: 8 }}>
        <button
          className="btn btn-secondary grow"
          data-x="pause"
          id="hiPause"
          onClick={() => change(toggleHiitPause)}
        >
          <Icon name={run.pausedAt ? "play" : "pause"} />
          {` ${t(run.pausedAt ? "hiit.resume" : "hiit.pause")}`}
        </button>
        <button
          className="btn btn-secondary grow"
          data-x="skip"
          onClick={() => change(skipHiitPhase)}
        >
          <Icon name="skip" />
          {` ${t("hiit.skip")}`}
        </button>
      </div>
      <button className="btn btn-secondary btn-block" data-x="stop" onClick={() => void stop()}>
        {t("hiit.stop")}
      </button>
    </div>
  );
}

function Done({ dialog, done }: { dialog: Dialog<null>; done: Result }) {
  return (
    <div className="hiit-run ph-done">
      <div
        className="sum-badge sum-draw"
        ref={(el) => {
          for (const node of el?.querySelectorAll("svg *") ?? [])
            node.setAttribute("pathLength", "1");
        }}
      >
        <Icon name={done.complete ? "trophy" : "checkCircle"} />
      </div>
      <h2>{t(done.complete ? "hiit.doneTitle" : "hiit.stopped")}</h2>
      <p className="dim center">
        {t("hiit.summary", {
          rounds: done.rounds,
          length: intervalLength(done.work),
          duration: format().duration(done.seconds),
        })}
        {done.name ? (
          <>
            <br />
            {t("hiit.loggedAt", { name: done.name })}
          </>
        ) : null}
      </p>
      <button
        className="btn btn-primary btn-block btn-lg"
        data-x="ok"
        onClick={() => dialog.close()}
      >
        {t("hiit.ok")}
      </button>
    </div>
  );
}

function Running({ dialog }: { dialog: Dialog<null> }) {
  const run = useDraft()?.hiit;
  const done = useSyncExternalStore(subscribeResult, () => result);
  return (
    <Modal dialog={dialog.id} title={t("hiit.running")} size="sm">
      {done ? <Done dialog={dialog} done={done} /> : run ? <Live run={run} /> : null}
    </Modal>
  );
}

/** The running timer, big. */
export async function openHiit() {
  if (running || !workoutDraft.get()?.hiit) return;
  publishResult(null);
  await openDialog<null>((dialog) => {
    running = dialog;
    return <Running dialog={dialog} />;
  });
  running = null;
  publishResult(null);
}

/** Sets up intervals for a cardio entry, or shows the timer already running. */
export async function setupHiit(ei: number) {
  const draft = workoutDraft.get();
  const en = draft?.entries[ei];
  if (!draft || !en) return;
  if (draft.hiit) return openHiit();
  await openDialog<null>((dialog) => <Setup dialog={dialog} uid={en.uid} />);
}

/** Intervals from outside a workout: the last cardio entry of the running workout, else a new cardio. */
export async function setupHiitQuick(current: Model) {
  const before = workoutDraft.get();
  if (before?.hiit) return openHiit();
  const isCardio = (id: string | undefined) =>
    id !== undefined && kindOf(current.exerciseById.get(id)) === "cardio";
  let ei = before ? before.entries.findLastIndex((e) => isCardio(e.exerciseId)) : -1;
  if (ei < 0) {
    const count = before?.entries.length ?? 0;
    await startCardio(current);
    const after = workoutDraft.get();
    if (
      !after ||
      (before && after.entries.length === count) ||
      !isCardio(after.entries.at(-1)?.exerciseId)
    )
      return;
    ei = after.entries.length - 1;
  }
  goTab("training");
  setTimeout(() => void setupHiit(ei), 380);
}
