import { buildIndex, e1rmFormulas } from "@trainio/core/analytics";
import { app } from "@trainio/core/app";
import { formatClock } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { plateTarget } from "@trainio/core/draft";
import { heartPlanOf, maxHeartRate } from "@trainio/core/heart";
import { modelOf, type Model } from "@trainio/core/model";
import { phasesOf, startPeriod } from "@trainio/core/progress";
import { recomputeRecords } from "@trainio/core/records";
import { feature, settingValue } from "@trainio/core/settings";
import { plannedDays } from "@trainio/core/templates";
import { fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { nf } from "./charts.tsx";
import { Modal, openDialog } from "./dialogs.tsx";
import { openErrLog, useErrors } from "./errlog.tsx";
import { playSound } from "./feedback.ts";
import { measureRhr, planEdit } from "./heart.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { openPlates, openPlatesConfig } from "./plates.tsx";
import { saveSettings, store, uiState, workoutDraft } from "./store.ts";
import { clearToasts, toast } from "./toast.tsx";
import { open1RM, openWarmupConfig } from "./tools.tsx";
import { Dropdown, EmptyState, InfoBtn, goTab, motionFull, replay, t } from "./ui.tsx";
import { column } from "./workout-actions.tsx";
import { contextOf } from "./workout-context.ts";

/* ---------- Navigation: the overview, a group as its own page, the search ---------- */

const groupIds = [
  "account",
  "training",
  "workout",
  "rest",
  "look",
  "toasts",
  "features",
  "data",
  "tools",
  "app",
] as const;
export type GroupId = (typeof groupIds)[number];
const blocks: readonly (readonly GroupId[])[] = [
  ["training", "workout", "rest"],
  ["look", "toasts", "features"],
  ["data", "tools", "app"],
];

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
type State = {
  sub: GroupId | null;
  query: string;
  /** The library is open from here while its tab is hidden: it acts as a page of More. */
  peek: boolean;
  install: InstallPrompt | null;
};
let state: State = { sub: null, query: "", peek: false, install: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useMore = () => useSyncExternalStore(subscribe, () => state);

const asGroup = (v: unknown) => groupIds.find((id) => id === v) ?? null;
/** On the iPhone the system swipes through a web app's history itself, with old screenshots;
 * there a page gets no history entry, its back button closes it. */
const isIOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);
let overviewScroll = 0;

function slide(kind: "fx-pg-fwd" | "fx-pg-back", update: () => void, top: number) {
  flushSync(update);
  column()?.scrollTo({ top });
  if (motionFull(modelOf(store.docs()).settings))
    replay(document.querySelector(".tab.active"), kind);
}

export function openMoreSub(id: GroupId) {
  if (!state.sub) overviewScroll = column()?.scrollTop ?? 0;
  if (!isIOS) history.pushState({ moreSub: id }, "");
  if (uiState.get().tab !== "more") {
    set({ sub: id });
    goTab("more");
    return;
  }
  slide("fx-pg-fwd", () => set({ sub: id }), 0);
}

export function closeMoreSub() {
  if (!state.sub) return;
  if (asGroup(history.state?.moreSub)) return history.back();
  slide("fx-pg-back", () => set({ sub: null }), overviewScroll);
}

/** The More button again: a page closes, else the search clears. */
export function reselectMore() {
  if (state.sub) closeMoreSub();
  else set({ query: "" });
}

function openLibrary(model: Model) {
  if (feature(model.settingsFields, "f_exercises")) return goTab("exercises");
  overviewScroll = column()?.scrollTop ?? 0;
  slide(
    "fx-pg-fwd",
    () => {
      set({ peek: true });
      uiState.set({ ...uiState.get(), tab: "exercises" });
    },
    0,
  );
}

export function closeLibrary() {
  slide("fx-pg-back", () => uiState.set({ ...uiState.get(), tab: "more" }), overviewScroll);
}

addEventListener("popstate", () => {
  if (isIOS || !state.sub) return;
  const sub = asGroup(history.state?.moreSub);
  if (uiState.get().tab !== "more") return set({ sub });
  slide(sub ? "fx-pg-fwd" : "fx-pg-back", () => set({ sub }), sub ? 0 : overviewScroll);
});

/** Another tab: the open page and the search close, More starts at the overview again. */
uiState.subscribe(() => {
  const tab = uiState.get().tab;
  if (state.peek && tab !== "exercises") set({ peek: false });
  if (tab === "more" || (state.peek && tab === "exercises")) return;
  overviewScroll = 0;
  if (!state.sub && !state.query) return;
  const open = state.sub;
  set({ sub: null, query: "" });
  if (open && asGroup(history.state?.moreSub)) history.back();
});

const isInstallPrompt = (e: Event): e is InstallPrompt => "prompt" in e && "userChoice" in e;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  if (isInstallPrompt(e)) set({ install: e });
});
addEventListener("appinstalled", () => {
  set({ install: null });
  toast(t("more.installed", { name: app.name }), "success");
});

/* ---------- Rows: one setting, or a link to a page ---------- */

/** A row: its text for the search, and what it shows. `only: "search"` shows it only as a search hit. */
type Item = { t: string; s: string; kw: string; node: ReactNode; only?: "search" };
type Section = { head: string; items: Item[] };
type Group = {
  id: GroupId;
  ic: IconName;
  val?: string;
  intro?: string;
  head?: ReactNode;
  sections: Section[];
};

function SetLine({
  title,
  sub,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="set-line">
      <div className="sl-main">
        <div className="sl-title">{title}</div>
        {sub ? <div className="sl-sub">{sub}</div> : null}
      </div>
      {children}
    </div>
  );
}

/** A setting whose explanation sits in the (i) next to its title; the search still finds it. */
const mi = (title: string, s: string, ctl: ReactNode, kw = ""): Item => ({
  t: title,
  s,
  kw,
  node: (
    <SetLine
      key={title}
      title={
        s ? (
          <>
            {title}
            <InfoBtn text={s} />
          </>
        ) : (
          title
        )
      }
    >
      {ctl}
    </SetLine>
  ),
});
/** A setting with a visible line below, only for real information (the current value, a state). */
const mv = (title: string, s: string, ctl: ReactNode, kw = ""): Item => ({
  t: title,
  s,
  kw,
  node: (
    <SetLine key={title} title={title} sub={s}>
      {ctl}
    </SetLine>
  ),
});
const mRow = (node: ReactNode, title: string, s = "", kw = "", only?: "search"): Item => ({
  t: title,
  s,
  kw,
  node,
  ...(only ? { only } : {}),
});

function NavRow({
  act,
  ic,
  title,
  sub,
  onClick,
}: {
  act: string;
  ic?: IconName;
  title: string;
  sub?: string;
  onClick: () => void;
}) {
  return (
    <button className="list-item" data-act={act} onClick={onClick}>
      {ic ? (
        <span className="li-icon">
          <Icon name={ic} />
        </span>
      ) : null}
      <span className="li-main">
        <span className="li-title">{title}</span>
        {sub ? <div className="li-sub">{sub}</div> : null}
      </span>
      <Icon name="chevR" className="li-chev" />
    </button>
  );
}

function LinkRow({ href, ic, title }: { href: string; ic: IconName; title: string }) {
  return (
    <a className="list-item" href={href} target="_blank" rel="noopener">
      <span className="li-icon">
        <Icon name={ic} />
      </span>
      <span className="li-main">
        <span className="li-title">{title}</span>
      </span>
      <Icon name="chevR" className="li-chev" />
    </a>
  );
}

/* ---------- Controls ---------- */

const settingText = (fields: Model["settingsFields"], k: string) => {
  const v = settingValue(fields, k);
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : "";
};
type Options = readonly (readonly [string | number, string])[];
const save = (patch: Record<string, string | number | boolean | null>) => void saveSettings(patch);

function Toggle({ model, k }: { model: Model; k: string }) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        ref={(el) => el?.setAttribute("switch", "")}
        data-ch="setToggle"
        data-k={k}
        checked={feature(model.settingsFields, k)}
        aria-label={k}
        onChange={async (e) => {
          const on = e.target.checked;
          if (
            k === "notifyRestDone" &&
            on &&
            "Notification" in window &&
            Notification.permission !== "granted"
          ) {
            const p = await Notification.requestPermission().catch(() => "denied");
            if (p !== "granted") toast(t("more.notifyDenied"), "warn");
          }
          save({ [k]: on });
          if (k === "toastsEnabled" && !on) clearToasts();
        }}
      />
      <span />
    </label>
  );
}

function Seg({ model, k, opts }: { model: Model; k: string; opts: Options }) {
  const cur = settingText(model.settingsFields, k);
  return (
    <div className="seg sm">
      {opts.map(([v, l]) => (
        <button
          key={v}
          className={cur === String(v) ? "active" : ""}
          data-act="setSeg"
          data-k={k}
          data-v={v}
          onClick={() => save({ [k]: v })}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

const numericSelects = new Set(["weeklyGoal", "defaultRestSec", "defSets", "restWarnSec"]);
const mixedSelects = new Set(["restWarmSec", "restDropSec"]);

function Select({
  model,
  k,
  opts,
  onPicked,
}: {
  model: Model;
  k: string;
  opts: Options;
  onPicked?: (v: string) => void;
}) {
  const values = opts.map(([v]) => String(v));
  const labels = new Map(opts.map(([v, l]) => [String(v), l]));
  const cur = settingText(model.settingsFields, k);
  return (
    <Dropdown
      className="select"
      value={values.includes(cur) ? cur : (values[0] ?? "")}
      options={values}
      label={(v) => labels.get(v) ?? v}
      onChange={(v) => {
        const num = numericSelects.has(k) || (mixedSelects.has(k) && /^\d+$/.test(v));
        save({ [k]: num ? Number(v) : v });
        onPicked?.(v);
      }}
    />
  );
}

/** A text field that saves after a pause in typing. */
function TypedSetting({
  value,
  commit,
  wait,
  ...props
}: {
  value: string;
  commit: (text: string) => void;
  wait: number;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className">) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <input
      {...props}
      className="input"
      value={text}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => commit(v), wait);
      }}
    />
  );
}

/* ---------- Actions ---------- */

const providers = [
  ["google", "Google"],
  ["github", "GitHub"],
] as const;

function ProviderIcon({ k }: { k: string }) {
  return k === "google" ? (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/** Sign-in comes with the sync port (#44); until then the web app keeps its data on this device. */
const signIn = () => toast(t("more.signInLater"), "info", { cat: "always" });

function recalcRecords(model: Model, picked: string) {
  const formula = e1rmFormulas.find((x) => x === picked) ?? "epley";
  const { puts, removes } = recomputeRecords(
    buildIndex(model.workouts, model.meta, formula),
    model.records.keys(),
    (id) => model.exerciseById.get(id)?.name ?? "",
    Date.now(),
  );
  for (const r of puts) void store.put(r.fields, keyOf("prs", r.id));
  for (const id of removes) void store.remove({ id: keyOf("prs", id) });
  toast(t("more.recalced"), "success", { cat: "always" });
}

async function install() {
  const prompt = state.install;
  if (prompt) {
    await prompt.prompt();
    await prompt.userChoice.catch(() => {});
    set({ install: null });
    return;
  }
  void openDialog<null>((dialog) => (
    <Modal dialog={dialog.id} title={t("more.installTitle")} size="sm">
      <ol className="small" style={{ paddingLeft: 20, lineHeight: 1.8 }}>
        <li>
          {`${t("more.install1")} `}
          <Icon name="share" size={16} style={{ verticalAlign: "-3px" }} />
          {` ${t("more.install1b")}`}
        </li>
        <li>{t("more.install2")}</li>
        <li>{t("more.install3")}</li>
      </ol>
      <p className="dim small mt-8">{t("more.installAfter", { name: app.name })}</p>
    </Modal>
  ));
}

async function checkUpdate() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) return toast(t("more.noWorker"), "info", { cat: "always" });
    await reg.update();
    if (reg.waiting || reg.installing) toast(t("more.updateLoading"), "info", { cat: "always" });
    else toast(t("more.upToDate"), "success", { cat: "always" });
  } catch {
    toast(t("more.updateFailed"), "error");
  }
}

function openPlateTool(model: Model) {
  const draft = workoutDraft.get();
  void openPlates(null, draft ? plateTarget(draft, contextOf(model)) : null);
}

/* ---------- The groups ---------- */

const restOptions = [45, 60, 90, 120, 150, 180, 240, 300];
const toastCats = ["confirm", "workout", "pr", "sync", "update"] as const;
/** The feature switches by group. */
const featureList = [
  ["nav", ["f_exercises", "f_progress"]],
  [
    "progress",
    [
      "f_score",
      "f_strength",
      "f_volume",
      "f_muscles",
      "f_cardio",
      "f_heart",
      "f_body",
      "f_moreStats",
      "f_badges",
    ],
  ],
  ["body", ["f_bodyFat", "f_measures", "f_photos"]],
  [
    "workout",
    ["f_warmup", "f_plates", "f_suggest", "f_prs", "f_setTypes", "f_focus", "f_woExtras"],
  ],
  ["tools", ["f_arrow", "f_tools"]],
] as const;
type ToggleKey =
  | (typeof featureList)[number][1][number]
  | `toast_${(typeof toastCats)[number]}`
  | "toastsEnabled"
  | "prefillText"
  | "woPrev"
  | "simpleRPE"
  | "numpad"
  | "carryNext"
  | "woCollapse"
  | "autoScroll"
  | "wakeLock"
  | "autoRest"
  | "notifyRestDone"
  | "sound";

const before = (n: number) => t("more.secBefore", { n });
const inputWeight = (kg: number, unit: "kg" | "lb") =>
  String(
    Math.round(toUnit(kg, unit) * (unit === "lb" ? 10 : 100)) / (unit === "lb" ? 10 : 100),
  ).replace(".", ",");

function groupsOf(model: Model, today: number, errors: number): Group[] {
  const f = model.settingsFields;
  const s = model.settings;
  const on = (k: string) => feature(f, k);
  const unit = s.unit;
  const plans = model.plans.toSorted((a, b) => a.name.localeCompare(b.name, "de"));
  const active = model.activePlan;
  const heartPlan = heartPlanOf(f);
  const max = maxHeartRate(f, new Date(today * 864e5).getUTCFullYear());
  const phases = phasesOf(f);
  const period = settingText(f, "progPeriod");
  const hidden = featureList.flatMap(([, items]) => items).filter((k) => !on(k)).length;
  const bar = inputWeight(s.barKg, unit);
  const plates = (unit === "lb" ? s.platesLb : s.platesKg).map((x) => nf(x, 2)).join(" · ");
  const warm = [
    ...s.warmupSteps.map(([p, r]) => `${p} %×${r}`),
    ...(s.warmupBar ? [t("more.emptyBar")] : []),
  ].join(" · ");
  const toggle = (k: ToggleKey, kw: string) =>
    mi(t(`more.t.${k}`), t(`more.t.${k}.sub`), <Toggle model={model} k={k} />, kw);
  return [
    {
      id: "account",
      ic: "user",
      head: (
        <div className="card">
          <div className="acc-card">
            <div className="avatar">
              <Icon name="user" />
            </div>
            <div className="grow">
              <div className="bold">
                {t("more.localMode")}
                <InfoBtn text={t("more.signInInfo")} />
              </div>
            </div>
          </div>
          {providers.map(([k, label], i) => (
            <button
              key={k}
              className={`btn btn-secondary btn-block ${i ? "mt-8" : "mt-12"}`}
              data-act="signIn"
              data-p={k}
              onClick={signIn}
            >
              <ProviderIcon k={k} />
              {` ${t("more.signInWith", { name: label })}`}
            </button>
          ))}
        </div>
      ),
      sections: [
        {
          head: "",
          items: [
            mRow(
              <SetLine key="acc" title={t("more.accountRow")} sub={t("more.localMode")}>
                <button className="btn btn-secondary btn-sm" data-act="signIn" onClick={signIn}>
                  {t("more.signIn")}
                </button>
              </SetLine>,
              t("more.accountRow"),
              t("more.accountRowSub"),
              "konto login anmelden abmelden google github synchronisieren sync",
              "search",
            ),
          ],
        },
        {
          head: t("more.profile"),
          items: [
            mi(
              t("more.name"),
              t("more.nameSub"),
              <TypedSetting
                data-in="setName"
                value={typeof f.displayName === "string" ? f.displayName : ""}
                placeholder={t("more.namePh")}
                style={{ maxWidth: 150 }}
                wait={500}
                commit={(v) => save({ displayName: v.trim() })}
              />,
              "profil",
            ),
            mi(
              t("more.sex"),
              t("more.sexSub"),
              <Seg
                model={model}
                k="sex"
                opts={[
                  ["m", t("more.man")],
                  ["f", t("more.woman")],
                ]}
              />,
              "mann frau profil",
            ),
            mi(
              t("hr.birthYear"),
              t("more.birthSub"),
              <TypedSetting
                data-in="setBirth"
                inputMode="numeric"
                autoComplete="off"
                value={typeof f.birthYear === "number" ? String(f.birthYear) : ""}
                placeholder={t("hr.birthYearPh")}
                style={{ maxWidth: 110 }}
                wait={600}
                commit={(v) => {
                  const y = Number.parseInt(v, 10);
                  save({ birthYear: y > 1920 && y <= new Date().getFullYear() - 8 ? y : null });
                }}
              />,
              "alter herz puls zonen vo2max profil",
            ),
            mi(
              t("hr.maxTitle"),
              t("more.maxSub"),
              <TypedSetting
                data-in="setHrMax"
                inputMode="numeric"
                autoComplete="off"
                value={typeof f.hrMax === "number" ? String(f.hrMax) : ""}
                placeholder={max?.estimated ? t("more.about", { bpm: max.bpm }) : t("hr.maxPh")}
                style={{ maxWidth: 110 }}
                wait={600}
                commit={(v) => {
                  const n = Number.parseInt(v, 10);
                  save({ hrMax: n >= 120 && n <= 230 ? n : null });
                }}
              />,
              "herzfrequenz max puls zonen herz",
            ),
          ],
        },
      ],
    },
    {
      id: "training",
      ic: "dumbbell",
      sections: [
        {
          head: t("more.planWeek"),
          items: [
            mi(
              t("more.activePlan"),
              t("more.activePlanSub"),
              <Select
                model={model}
                k="activePlanId"
                opts={[["", t("more.noPlan")], ...plans.map((p) => [p.id, p.name] as const)]}
              />,
              "plan programm split",
            ),
            (active ? mv : mi)(
              t("more.weeklyGoal"),
              active
                ? t("more.fromPlan", { n: plannedDays(active, model.templateById) })
                : t("more.weeklyGoalSub"),
              <Select
                model={model}
                k="weeklyGoal"
                opts={[1, 2, 3, 4, 5, 6, 7].map((n) => [n, t("more.perWeek", { n })] as const)}
              />,
              "ziel trainingstage",
            ),
            mi(
              t("more.weekStart"),
              t("more.weekStartSub"),
              <Seg
                model={model}
                k="weekStart"
                opts={[
                  ["monday", t("more.mon")],
                  ["sunday", t("more.sun")],
                ]}
              />,
              "montag sonntag kalender",
            ),
          ],
        },
        ...(on("f_heart")
          ? [
              {
                head: t("pg.heart"),
                items: [
                  (heartPlan ? mv : mi)(
                    t("more.heartPlan"),
                    heartPlan
                      ? t("more.heartPlanSub", {
                          sessions: heartPlan.sessions,
                          hard: heartPlan.hard,
                          z2: heartPlan.z2,
                        })
                      : t("more.heartPlanOff"),
                    <button
                      className="btn btn-secondary btn-sm"
                      data-act="heartPlan"
                      onClick={() => void planEdit(model)}
                    >
                      {t(heartPlan ? "more.edit" : "more.setUp")}
                    </button>,
                    "herz cardio ausdauer zone 2 intervalle ruhepuls vo2max plan wochenziel",
                  ),
                  mi(
                    t("hr.rhr"),
                    t("more.rhrSub"),
                    <button
                      className="btn btn-secondary btn-sm"
                      data-act="rhrMeasure"
                      onClick={() => void measureRhr(model, today)}
                    >
                      {t("more.measure")}
                    </button>,
                    "herz puls ruhepuls messen",
                  ),
                ],
              },
            ]
          : []),
        {
          head: t("more.weights"),
          items: [
            mi(
              t("more.unit"),
              t("more.unitSub"),
              <Seg
                model={model}
                k="unit"
                opts={[
                  ["kg", "kg"],
                  ["lb", "lb"],
                ]}
              />,
              "kilo pfund lbs",
            ),
            mi(
              t("more.step"),
              t("more.stepSub"),
              <Seg
                model={model}
                k="weightSteps"
                opts={[
                  [1.25, "1,25"],
                  [2.5, "2,5"],
                  [5, "5"],
                ]}
              />,
              "schritte plus minus steigerung",
            ),
            mi(
              t("more.bar"),
              t("more.barSub"),
              <>
                <input
                  key={bar}
                  className="input num-input"
                  data-ch="setBar"
                  inputMode="decimal"
                  defaultValue={bar}
                  style={{ maxWidth: 90, minWidth: 0 }}
                  onBlur={(e) => {
                    const v = parseNumber(e.target.value);
                    if (v !== null && v >= 0)
                      save({ barKg: Math.round(fromUnit(v, unit) * 1000) / 1000 });
                  }}
                />
                <span className="small dim">{unit}</span>
              </>,
              "langhantel bar",
            ),
            mRow(
              <NavRow
                key="plates"
                act="openPlatesCfg"
                title={t("more.plates")}
                sub={`${plates} ${unit} · ${t("more.barShort", { bar: nf(toUnit(s.barKg, unit), 1) })}`}
                onClick={openPlatesConfig}
              />,
              t("more.plates"),
              t("more.platesSub"),
              "hantelscheiben platten",
            ),
            mRow(
              <NavRow
                key="warm"
                act="openWarmupCfg"
                title={t("more.warmups")}
                sub={warm}
                onClick={openWarmupConfig}
              />,
              t("more.warmups"),
              t("more.warmupsSub"),
              "aufwärmen warmup",
            ),
          ],
        },
        {
          head: t("more.analysis"),
          items: [
            mi(
              t("more.formula"),
              t("more.formulaSub"),
              <Select
                model={model}
                k="e1rmFormula"
                opts={[
                  ["epley", "Epley"],
                  ["brzycki", "Brzycki"],
                  ["avg", t("st.formula.avg")],
                ]}
                onPicked={(v) => recalcRecords(model, v)}
              />,
              "e1rm maximum epley brzycki",
            ),
            mi(
              t("more.period"),
              t("more.periodSub"),
              <Select
                model={model}
                k="progPeriod"
                opts={[
                  ["last", t("more.lastChosen")],
                  ["4w", t("period.4w")],
                  ["3m", t("period.3m")],
                  ["6m", t("period.6m")],
                  ["1y", t("period.1y")],
                  ["all", t("period.all")],
                  ...phases.map((p) => [`ph:${p.id}`, t("more.phase", { name: p.name })] as const),
                  ...(period.startsWith("ph:") && !phases.some((p) => `ph:${p.id}` === period)
                    ? [[period, t("more.phaseGone")] as const]
                    : []),
                ]}
                onPicked={(v) => {
                  if (v === "last") return;
                  const ui = uiState.get();
                  const next = startPeriod({ ...f, progPeriod: v }, phases);
                  if (ui.period !== next) uiState.set({ ...ui, period: next });
                }}
              />,
              "zeitraum standard periode phase fortschritt vorausgewählt",
            ),
          ],
        },
      ],
    },
    {
      id: "workout",
      ic: "list",
      sections: [
        {
          head: t("more.input"),
          items: [
            toggle("prefillText", "vorbelegen platzhalter"),
            toggle("woPrev", "vorherige werte"),
            toggle("simpleRPE", "rir"),
            toggle("numpad", "tastatur ziffern keypad nummernblock"),
            toggle("carryNext", "übernehmen vorbelegen automatisch"),
          ],
        },
        {
          head: t("more.newExercises"),
          items: [
            mi(
              t("more.defSets"),
              t("more.defSetsSub"),
              <Select
                model={model}
                k="defSets"
                opts={[1, 2, 3, 4, 5, 6, 8, 10].map(
                  (n) => [n, t("more.sets", { count: n })] as const,
                )}
              />,
              "sätze anzahl standard",
            ),
            mi(
              t("more.defReps"),
              t("more.defRepsSub"),
              <input
                key={s.defReps}
                className="input"
                data-ch="defReps"
                defaultValue={s.defReps}
                inputMode="text"
                style={{ maxWidth: 110 }}
                onBlur={(e) => {
                  const v = e.target.value.trim().replaceAll(/\s+/g, "").replaceAll(/[–—]/g, "-");
                  if (/^\d{1,3}(-\d{1,3})?$/.test(v)) save({ defReps: v });
                  else {
                    toast(t("more.defRepsBad"), "warn");
                    e.target.value = s.defReps;
                  }
                }}
              />,
              "wiederholungen bereich standard",
            ),
          ],
        },
        {
          head: t("more.view"),
          items: [
            mi(
              t("more.woView"),
              t("more.woViewSub"),
              <Seg
                model={model}
                k="woView"
                opts={[
                  ["list", t("more.list")],
                  ["focus", t("more.focus")],
                ]}
              />,
              "liste fokus",
            ),
            toggle("woCollapse", "zuklappen einklappen"),
            toggle("autoScroll", "scrollen"),
            toggle("wakeLock", "display sperre wake lock"),
          ],
        },
        {
          head: t("more.finish"),
          items: [
            mi(
              t("more.finishConfirm"),
              t("more.finishConfirmSub"),
              <Select
                model={model}
                k="finishConfirm"
                opts={[
                  ["always", t("more.always")],
                  ["open", t("more.whenOpen")],
                  ["never", t("more.never")],
                ]}
              />,
              "bestätigen nachfragen beenden offen",
            ),
          ],
        },
      ],
    },
    {
      id: "rest",
      ic: "timer",
      sections: [
        {
          head: "",
          items: [
            mi(
              t("more.defRest"),
              t("more.defRestSub"),
              <Select
                model={model}
                k="defaultRestSec"
                opts={restOptions.map((n) => [n, `${formatClock(n)} min`] as const)}
              />,
              "pausenzeit satzpause timer rest",
            ),
            toggle("autoRest", "timer pause automatisch starten"),
            toggle("notifyRestDone", "mitteilung push timer"),
            toggle("sound", "sound klang timer"),
            mi(
              t("more.restSound"),
              t("more.restSoundSub"),
              <>
                <Select
                  model={model}
                  k="restSound"
                  opts={[
                    ["beep", t("more.sound.beep")],
                    ["double", t("more.sound.double")],
                    ["gong", t("more.sound.gong")],
                    ["bell", t("more.sound.bell")],
                  ]}
                />
                <button
                  className="btn-icon"
                  data-act="soundTest"
                  aria-label={t("more.listen")}
                  onClick={() => playSound({ ...s, sound: true }, s.restSound)}
                >
                  <Icon name="play" />
                </button>
              </>,
              "klang sound gong glocke",
            ),
            mi(
              t("more.warn"),
              t("more.warnSub"),
              <Select
                model={model}
                k="restWarnSec"
                opts={[
                  [0, t("more.off")],
                  [5, before(5)],
                  [10, before(10)],
                  [15, before(15)],
                ]}
              />,
              "warnung vorher countdown",
            ),
          ],
        },
        {
          head: t("more.special"),
          items: [
            mi(
              t("more.afterWarm"),
              t("more.afterWarmSub"),
              <Select
                model={model}
                k="restWarmSec"
                opts={[
                  [15, "0:15 min"],
                  [30, "0:30 min"],
                  [45, "0:45 min"],
                  [60, "1:00 min"],
                  [90, "1:30 min"],
                  ["same", t("more.asNormal")],
                ]}
              />,
              "aufwärmen warmup pause",
            ),
            mi(
              t("more.beforeDrop"),
              t("more.beforeDropSub"),
              <Select
                model={model}
                k="restDropSec"
                opts={[
                  ["normal", t("more.asNormal")],
                  [0, t("more.noRest")],
                  [10, "0:10 min"],
                  [15, "0:15 min"],
                  [30, "0:30 min"],
                ]}
              />,
              "drop dropsatz pause",
            ),
          ],
        },
      ],
    },
    {
      id: "toasts",
      ic: "info",
      intro: t("more.toastsIntro"),
      sections: [
        { head: "", items: [toggle("toastsEnabled", "alle meldungen workout ausschalten")] },
        ...(on("toastsEnabled")
          ? [
              {
                head: t("more.toastGroups"),
                items: toastCats.map((k) =>
                  toggle(`toast_${k}`, "meldung hinweis toast benachrichtigung nervt"),
                ),
              },
            ]
          : []),
      ],
    },
    {
      id: "features",
      ic: "sliders",
      ...(hidden ? { val: t("more.hidden", { n: hidden }) } : {}),
      intro: t("more.featuresIntro"),
      sections: featureList.map(([g, items], i) => ({
        head: t(`more.fg.${g}`),
        items: [
          ...items.map((k) =>
            mi(
              t(`more.t.${k}`),
              t(`more.t.${k}.sub`),
              <Toggle model={model} k={k} />,
              "funktion ausblenden einblenden",
            ),
          ),
          ...(i === 0 && !on("f_exercises")
            ? [
                mRow(
                  <NavRow
                    key="lib"
                    act="openLibrary"
                    ic="book"
                    title={t("more.library")}
                    onClick={() => openLibrary(model)}
                  />,
                  t("more.library"),
                  t("more.librarySub"),
                  "übungen bibliothek",
                ),
              ]
            : []),
        ],
      })),
    },
    ...(on("f_tools")
      ? [
          {
            id: "tools" as const,
            ic: "calc" as const,
            sections: [
              {
                head: "",
                items: [
                  mRow(
                    <NavRow
                      key="plates"
                      act="toolPlates"
                      ic="plate"
                      title={t("more.platesTool")}
                      onClick={() => openPlateTool(model)}
                    />,
                    t("more.platesTool"),
                    t("more.platesToolSub"),
                    "rechner",
                  ),
                  mRow(
                    <NavRow
                      key="1rm"
                      act="tool1RM"
                      ic="calc"
                      title={t("more.oneRm")}
                      onClick={open1RM}
                    />,
                    t("more.oneRm"),
                    t("more.oneRmSub"),
                    "rechner maximalkraft",
                  ),
                ],
              },
            ],
          },
        ]
      : []),
    {
      id: "app",
      ic: "info",
      sections: [
        {
          head: "",
          items: [
            ...(!standalone() && (state.install || isIOS)
              ? [
                  mRow(
                    <NavRow
                      key="install"
                      act="install"
                      ic="install"
                      title={t("more.install")}
                      onClick={() => void install()}
                    />,
                    t("more.install"),
                    t("more.installSub"),
                    "home bildschirm",
                  ),
                ]
              : []),
            mRow(
              <NavRow
                key="update"
                act="checkUpdate"
                ic="refresh"
                title={t("more.update")}
                sub={t("more.version", { v: app.version })}
                onClick={() => void checkUpdate()}
              />,
              t("more.update"),
              t("more.version", { v: app.version }),
              "update aktualisieren neue version",
            ),
            mRow(
              <NavRow
                key="errors"
                act="openErrLog"
                ic="warn"
                title={t("err.title")}
                sub={errors ? t("more.errors", { count: errors }) : t("more.noErrors")}
                onClick={openErrLog}
              />,
              t("err.title"),
              "",
              "fehler absturz log bug",
            ),
            mRow(
              <LinkRow key="repo" href={app.repo} ic="link" title={t("more.repo")} />,
              t("more.repo"),
              "GitHub",
              "quellcode code",
            ),
            mRow(
              <LinkRow key="contact" href={app.contact} ic="mail" title={t("more.contact")} />,
              t("more.contact"),
              t("more.contactSub"),
              "hilfe fehler melden",
            ),
          ],
        },
      ],
    },
  ];
}

const searchKey = (s: string) =>
  s
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
/** All words must occur; short ones (under 4 letters) only at a word start, else "rpe" finds "Körper". */
function matches(fields: readonly string[], q: string) {
  const hay = ` ${fields.filter(Boolean).map(searchKey).join(" ")}`;
  return searchKey(q)
    .split(" ")
    .every((w) => hay.includes(w.length >= 4 ? w : ` ${w}`));
}

function Page({ g }: { g: Group }) {
  return (
    <>
      <h2 className="more-title">
        {t(`more.g.${g.id}`)}
        {g.intro ? <InfoBtn text={g.intro} /> : null}
      </h2>
      {g.head ? <div className="mt-12">{g.head}</div> : null}
      {g.sections.map((sec) => {
        const list = sec.items.filter((it) => it.only !== "search");
        if (!list.length) return null;
        return (
          <div key={sec.head || "main"} style={{ display: "contents" }}>
            {sec.head ? (
              <div className="section-head">
                <h4>{sec.head}</h4>
              </div>
            ) : null}
            <div className={`list ${sec.head ? "" : "mt-16"}`}>{list.map((it) => it.node)}</div>
          </div>
        );
      })}
    </>
  );
}

function GroupRow({ g }: { g: Group }) {
  return (
    <button
      className="list-item"
      data-act="moreSub"
      data-v={g.id}
      onClick={() => openMoreSub(g.id)}
    >
      <span className="li-icon">
        <Icon name={g.ic} />
      </span>
      <span className="li-main">
        <span className="li-title">{t(`more.g.${g.id}`)}</span>
        {g.val ? <div className="li-sub">{g.val}</div> : null}
      </span>
      <Icon name="chevR" className="li-chev" />
    </button>
  );
}

export function More({ model, today }: { model: Model; today: number }) {
  const { sub, query } = useMore();
  const errors = useErrors().length;
  const [text, setText] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const groups = groupsOf(model, today, errors);
  const page = sub ? groups.find((g) => g.id === sub) : undefined;
  if (page) return <Page g={page} />;
  const q = query.trim();
  const hits = q
    ? groups.flatMap((g) => {
        const title = t(`more.g.${g.id}`);
        const list = g.sections.flatMap((sec) =>
          sec.items.filter((it) => matches([title, sec.head, it.t, it.s, it.kw], q)),
        );
        return list.length ? [{ g, title, list }] : [];
      })
    : [];
  return (
    <>
      <div className="search mt-8">
        <input
          className="input"
          id="moreQ"
          data-in="moreQ"
          type="search"
          placeholder={t("more.searchPh")}
          value={text}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => set({ query: v }), 150);
          }}
        />
        <Icon name="search" />
      </div>
      <div id="moreRes">
        {!q ? null : hits.length ? (
          hits.map(({ g, title, list }) => (
            <div key={g.id} style={{ display: "contents" }}>
              <div className="section-head">
                <h4>{title}</h4>
                <button
                  className="btn btn-ghost btn-sm"
                  data-act="moreSub"
                  data-v={g.id}
                  onClick={() => openMoreSub(g.id)}
                >
                  {`${t("more.open")} `}
                  <Icon name="chevR" size={15} />
                </button>
              </div>
              <div className="list">{list.map((it) => it.node)}</div>
            </div>
          ))
        ) : (
          <div className="card mt-12">
            <EmptyState
              icon="search"
              title={t("more.nothing")}
              text={t("more.nothingText", { q })}
            />
          </div>
        )}
      </div>
      <div id="moreHome" className={q ? "hidden" : ""}>
        <button
          className="card clickable acc-card more-acc mt-12"
          data-act="moreSub"
          data-v="account"
          onClick={() => openMoreSub("account")}
        >
          <div className="avatar">
            <Icon name="user" />
          </div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="bold ellipsis">{t("more.localMode")}</div>
          </div>
          <Icon name="chevR" className="li-chev" />
        </button>
        {blocks.map((ids, i) => (
          <div className="list mt-16" key={ids.join()}>
            {i === 0 && !feature(model.settingsFields, "f_exercises") ? (
              <NavRow
                act="openLibrary"
                ic="book"
                title={t("more.library")}
                onClick={() => openLibrary(model)}
              />
            ) : null}
            {ids.flatMap((id) => {
              const g = groups.find((x) => x.id === id);
              return g ? [<GroupRow key={id} g={g} />] : [];
            })}
          </div>
        ))}
      </div>
    </>
  );
}
