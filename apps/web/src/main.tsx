import { app } from "@trainio/core/app";
import { dayNumber, isoDate } from "@trainio/core/dates";
import { formatter } from "@trainio/core/format";
import { modelOf, type Model } from "@trainio/core/model";
import { accentVars, designSurfaces, skySurfaces, validHex } from "@trainio/core/look";
import { feature, glassBlurs, lookAttributes, schemeOf } from "@trainio/core/settings";
import { phaseTheme, type SkyPhase } from "@trainio/core/sky";
import { syncSky, useSkyPhase } from "./sky.tsx";
import {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import { Exercises } from "./exercises.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { Start } from "./start.tsx";
import { Training } from "./training.tsx";
import { RestDock } from "./workout.tsx";
import { useWakeLock } from "./feedback.ts";
import { hiitTicker } from "./hiit.tsx";
import { closeLibrary, closeMoreSub, More, reselectMore, useMore } from "./more.tsx";
import { Progress } from "./progress.tsx";
import { sync, useAccount } from "./account.ts";
import "./edge.ts";
import { ready, store, tabs, uiState, workoutDraft, type Tab } from "./store.ts";
import { DialogHost } from "./dialogs.tsx";
import { openExerciseForm } from "./exercise-detail.tsx";
import { exerciseQuery } from "./exercises.tsx";
import { ToastHost } from "./toast.tsx";
import {
  Clock,
  countUp,
  goTab,
  language,
  motionFull,
  Popover,
  replay,
  t,
  useMinute,
} from "./ui.tsx";

const tabIcons: Record<Tab, IconName> = {
  start: "home",
  training: "dumbbell",
  exercises: "book",
  progress: "chart",
  more: "grid",
};
const root = document.documentElement;
root.lang = language;

const light = matchMedia("(prefers-color-scheme: light)");
const subscribeLight = (listener: () => void) => {
  light.addEventListener("change", listener);
  return () => light.removeEventListener("change", listener);
};

const googleFonts = "https://fonts.googleapis.com/css2?display=swap&family=";
const designFonts: Record<string, string> = {
  gymlog: `${googleFonts}Saira+Semi+Condensed:wght@500;600;700`,
  plakat: `${googleFonts}Archivo:wght@400;500;600;700`,
  sky: `${googleFonts}Fraunces:opsz,wght,SOFT@9..144,400..700,100`,
};
const userFonts: Record<string, string> = {
  rounded: `${googleFonts}Nunito:wght@400;600;700;800;900`,
  condensed: `${googleFonts}Barlow+Condensed:wght@500;600;700;800&family=Barlow:wght@400;500;600;700`,
};

function applyLook(model: Model, systemLight: boolean, hour: number, phase: SkyPhase) {
  const sky = model.settings.design === "sky";
  const scheme = sky ? phaseTheme[phase] : schemeOf(model.settings.theme, !systemLight, hour);
  root.dataset.theme = scheme;
  for (const [name, value] of Object.entries(lookAttributes(model.settings, phase)))
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  const fonts = [designFonts[model.settings.design], userFonts[model.settings.font]];
  for (const href of fonts) {
    if (!href || document.querySelector(`link[href="${href}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.crossOrigin = "anonymous";
    document.head.append(link);
  }
  const accent = model.settingsFields.accent;
  const surface = sky
    ? skySurfaces[phase]
    : (designSurfaces[model.settings.design] ?? designSurfaces.gymlog)?.[scheme];
  root.style.cssText =
    (validHex(accent) && surface
      ? Object.entries(accentVars(accent.toLowerCase(), scheme, surface))
          .map(([k, v]) => `${k}:${v};`)
          .join("")
      : "") +
    (model.settings.design === "glass"
      ? `--glass-blur:${glassBlurs[model.settings.glassBlur]};`
      : "");
  syncSky(model.settings.design);
  const icon = model.settings.appIcon;
  const links = [
    ['link[rel="apple-touch-icon"]', `icons/${icon}/apple-touch-icon.png`],
    ['link[rel="icon"][type="image/png"]', `icons/${icon}/icon-192.png`],
  ] as const;
  for (const [selector, href] of links)
    document.querySelector(selector)?.setAttribute("href", href);
  const svg = document.getElementById("lnkSvg");
  svg?.setAttribute("type", icon === "1" ? "image/svg+xml" : "image/png");
  svg?.setAttribute("href", icon === "1" ? "icon.svg" : `icons/${icon}/icon-192.png`);
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", bg.startsWith("#") ? bg : scheme === "light" ? "#f3f5f8" : "#0b0d10");
}

/** The big page title of More has scrolled under the top bar: the bar shows it small. */
function titleUnderTopbar() {
  const bar = document.getElementById("topbar");
  const big = document.querySelector(".tab.active .more-title");
  return Boolean(
    bar && big && big.getBoundingClientRect().bottom < bar.getBoundingClientRect().bottom - 4,
  );
}

function App() {
  const docs = useSyncExternalStore(store.subscribe, store.docs);
  const ui = useSyncExternalStore(uiState.subscribe, uiState.get);
  const draft = useSyncExternalStore(workoutDraft.subscribe, workoutDraft.get);
  const systemLight = useSyncExternalStore(subscribeLight, () => light.matches);
  const now = useMinute();
  const more = useMore();
  const [scrolled, setScrolled] = useState(false);
  const [titleUnder, setTitleUnder] = useState(false);
  const model = modelOf(docs);
  const f = formatter(language, model.settings.unit);
  const today = dayNumber(isoDate(new Date(now)));
  const hour = new Date(now).getHours();
  const visible = tabs.filter(
    (k) =>
      (k !== "exercises" || feature(model.settingsFields, "f_exercises")) &&
      (k !== "progress" || feature(model.settingsFields, "f_progress")),
  );
  const peek = more.peek && ui.tab === "exercises";
  const tab = visible.includes(ui.tab) || peek ? ui.tab : "start";
  const navTab = peek ? "more" : tab;
  const back = tab === "more" && more.sub ? closeMoreSub : peek ? closeLibrary : null;
  const mini = tab === "more" && more.sub ? t(`more.g.${more.sub}`) : "";
  const full = motionFull(model.settings);
  useWakeLock(Boolean(draft && !draft.editing && model.settings.wakeLock));
  useEffect(hiitTicker, []);

  const phase = useSkyPhase();
  useLayoutEffect(
    () => applyLook(model, systemLight, hour, phase),
    [model, systemLight, hour, phase],
  );
  useEffect(() => {
    document.body.classList.toggle("is-scrolled", scrolled);
  }, [scrolled]);
  const first = useRef(true);
  useEffect(() => {
    const section = document.getElementById(`tab-${tab}`);
    if (!full) return;
    if (first.current) replay(section, "fx-fade");
    else
      for (const svg of document.querySelectorAll(
        "#bottomNav .nav-btn.active svg, #sidebar .side-btn.active svg",
      ))
        replay(svg, "fx-pop");
    first.current = false;
    countUp(section?.querySelectorAll(".stat-value, .cc-big > b") ?? []);
  }, [tab, full]);

  const offline = useAccount().status === "offline";
  const navButton = (k: Tab, cls: "nav-btn" | "side-btn") => (
    <button
      key={k}
      className={`${cls} ${navTab === k ? "active" : ""}`}
      data-act="go"
      data-tab={k}
      aria-label={
        cls === "nav-btn"
          ? `${t(`tab.${k}`)}${k === "more" && offline ? " (offline)" : ""}`
          : undefined
      }
      aria-current={cls === "nav-btn" && navTab === k ? "page" : undefined}
      onClick={() =>
        k !== "more" ? goTab(k) : peek ? closeLibrary() : tab === "more" ? reselectMore() : goTab(k)
      }
    >
      <Icon name={tabIcons[k]} />
      <span>{t(`tab.${k}`)}</span>
      {k === "training" && draft ? <i className="nav-dot" /> : null}
      {k === "more" && offline ? <i className="nav-dot off" title="Offline" /> : null}
    </button>
  );

  return (
    <>
      <div id="app">
        <aside className="sidebar" id="sidebar" aria-label={t("nav.label")}>
          <div className="brand">
            <img src={`icons/${model.settings.appIcon}/icon-192.png`} alt="" />
            {app.name}
          </div>
          {visible.map((k) => navButton(k, "side-btn"))}
          <div className="side-foot">
            {app.name} v{app.version}
          </div>
        </aside>
        <div
          className="main-col"
          onScroll={(event) => {
            setScrolled(event.currentTarget.scrollTop > 4);
            setTitleUnder(titleUnderTopbar());
          }}
        >
          <header
            className={`topbar${back ? "" : " empty"}${scrolled ? " scrolled" : ""}${mini && titleUnder ? " show-title" : ""}`}
            id="topbar"
          >
            {back ? (
              <>
                <button
                  className="btn btn-ghost btn-sm topbar-back"
                  data-act="moreBack"
                  onClick={back}
                >
                  <Icon name="chevL" />
                  {` ${t("tab.more")}`}
                </button>
                <span className="grow" />
              </>
            ) : null}
            {mini ? <span className="topbar-mini">{mini}</span> : null}
          </header>
          <div id="sbShade" aria-hidden="true" />
          <div id="banner">
            {draft && tab !== "training" ? (
              <button
                className="banner"
                data-act="go"
                data-tab="training"
                style={{ width: "calc(100% - 32px)" }}
                onClick={() => goTab("training")}
              >
                <span className="pulse" />
                <span className="grow">
                  {draft.editing ? (
                    `${t("banner.editing")} ${t("banner.resume")}`
                  ) : (
                    <>
                      {`${t("banner.running")} `}
                      <span className="tnum">
                        <Clock since={draft.startedAt} />
                      </span>
                      {` ${t("banner.resume")}`}
                    </>
                  )}
                </span>
                <Icon name="chevR" />
              </button>
            ) : null}
          </div>
          <main className="view" id="view">
            {tabs.map((k) => (
              <section key={k} className={`tab${k === tab ? " active" : ""}`} id={`tab-${k}`}>
                {k !== tab ? null : k === "start" ? (
                  <Start
                    model={model}
                    today={today}
                    now={now}
                    f={f}
                    running={draft}
                    onTab={goTab}
                  />
                ) : k === "training" ? (
                  <Training model={model} ui={ui} today={today} draft={draft} f={f} now={now} />
                ) : k === "exercises" ? (
                  <Exercises model={model} f={f} today={today} ui={ui} />
                ) : k === "progress" ? (
                  <Progress model={model} ui={ui} today={today} f={f} />
                ) : (
                  <More model={model} today={today} />
                )}
              </section>
            ))}
          </main>
        </div>
      </div>
      <nav
        className="bottom-nav"
        id="bottomNav"
        aria-label={t("nav.label")}
        style={{ gridTemplateColumns: `repeat(${visible.length}, 1fr)` }}
      >
        {visible.map((k) => navButton(k, "nav-btn"))}
      </nav>
      <RestDock draft={draft} settings={model.settings} />
      <div id="fabRoot">
        {tab === "exercises" ? (
          <button
            className="fab"
            data-act="exNew"
            aria-label={t("exercises.new")}
            onClick={() => void openExerciseForm(model, null, exerciseQuery())}
          >
            <Icon name="plus" />
          </button>
        ) : null}
      </div>
      <div id="modalRoot" />
      <div id="toastRoot" aria-live="polite" />
      <Popover />
      <DialogHost />
      <ToastHost />
    </>
  );
}

const container = document.getElementById("root");
void ready.then(() => {
  const start = modelOf(store.docs()).settingsFields.startTab;
  if (start === "start" || start === "training") uiState.set({ ...uiState.get(), tab: start });
  if (container)
    createRoot(container).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  void sync().then((m) => m.startSync());
});
