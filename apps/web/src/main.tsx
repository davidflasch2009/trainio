import { app } from "@trainio/core/app";
import { dayNumber, formatClock, isoDate } from "@trainio/core/dates";
import { formatter } from "@trainio/core/format";
import { modelOf, type Model } from "@trainio/core/model";
import { feature, lookAttributes, schemeOf } from "@trainio/core/settings";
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
import { ready, store, tabs, uiState, workoutDraft, type Tab } from "./store.ts";
import { closePopover, language, Popover, t } from "./ui.tsx";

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
let clock = Date.now();
const clockListeners = new Set<() => void>();
let ticker: ReturnType<typeof setInterval> | undefined;
const subscribeClock = (listener: () => void) => {
  clockListeners.add(listener);
  ticker ??= setInterval(() => {
    const next = Date.now();
    if (Math.floor(next / 1000) === Math.floor(clock / 1000)) return;
    clock = next;
    for (const l of clockListeners) l();
  }, 250);
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size) return;
    clearInterval(ticker);
    ticker = undefined;
  };
};

const googleFonts = "https://fonts.googleapis.com/css2?display=swap&family=";
const designFont = `${googleFonts}Saira+Semi+Condensed:wght@500;600;700`;
const userFonts: Record<string, string> = {
  rounded: `${googleFonts}Nunito:wght@400;600;700;800;900`,
  condensed: `${googleFonts}Barlow+Condensed:wght@500;600;700;800&family=Barlow:wght@400;500;600;700`,
};

function applyLook(model: Model, systemLight: boolean, hour: number) {
  const scheme = schemeOf(model.settings.theme, !systemLight, hour);
  root.dataset.theme = scheme;
  for (const [name, value] of Object.entries(lookAttributes(model.settings)))
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  for (const href of [designFont, userFonts[model.settings.font]]) {
    if (!href || document.querySelector(`link[href="${href}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.crossOrigin = "anonymous";
    document.head.append(link);
  }
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", bg.startsWith("#") ? bg : scheme === "light" ? "#f3f5f8" : "#0b0d10");
}

const motionFull = (model: Model) =>
  model.settings.motion === "full" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

function replay(node: Element | null, name: string) {
  if (!node) return;
  node.classList.remove(name);
  if (node instanceof HTMLElement) void node.offsetWidth;
  node.classList.add(name);
  node.addEventListener("animationend", function done(event) {
    if (event.target !== node) return;
    node.classList.remove(name);
    node.removeEventListener("animationend", done);
  });
}

function countUp(scope: Element | null, numbers: Intl.NumberFormat[]) {
  for (const el of scope?.querySelectorAll(".stat-value, .cc-big > b") ?? []) {
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.nodeValue ?? ""));
    const text = node?.nodeValue ?? "";
    if (!node || text.includes(":")) continue;
    const m = /^(\s*)(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)/.exec(text);
    if (!m?.[2]) continue;
    const decimals = (m[2].split(",")[1] ?? "").length;
    const target = Number.parseFloat(m[2].replaceAll(".", "").replace(",", "."));
    if (!(target > 0)) continue;
    const before = m[1] ?? "";
    const after = text.slice(m[0].length);
    const format =
      numbers[decimals] ?? new Intl.NumberFormat(language, { maximumFractionDigits: decimals });
    const start = performance.now();
    const step = (now: number) => {
      if (!node.isConnected) return;
      const p = Math.max(0, Math.min(1, (now - start) / 700));
      node.nodeValue = p < 1 ? before + format.format(target * (1 - (1 - p) ** 3)) + after : text;
      if (p < 1) requestAnimationFrame(step);
    };
    node.nodeValue = `${before}0${after}`;
    requestAnimationFrame(step);
  }
}
const numberFormats = [0, 1, 2, 3].map(
  (d) => new Intl.NumberFormat(language, { maximumFractionDigits: d }),
);

function App() {
  const docs = useSyncExternalStore(store.subscribe, store.docs);
  const ui = useSyncExternalStore(uiState.subscribe, uiState.get);
  const draft = useSyncExternalStore(workoutDraft.subscribe, workoutDraft.get);
  const systemLight = useSyncExternalStore(subscribeLight, () => light.matches);
  const now = useSyncExternalStore(subscribeClock, () => clock);
  const [scrolled, setScrolled] = useState(false);
  const column = useRef<HTMLDivElement>(null);
  const model = modelOf(docs);
  const f = formatter(language, model.settings.unit);
  const today = dayNumber(isoDate(new Date(now)));
  const hour = new Date(now).getHours();
  const visible = tabs.filter(
    (k) =>
      (k !== "exercises" || feature(model.settingsFields, "f_exercises")) &&
      (k !== "progress" || feature(model.settingsFields, "f_progress")),
  );
  const tab = visible.includes(ui.tab) ? ui.tab : "start";
  const full = motionFull(model);

  useLayoutEffect(() => applyLook(model, systemLight, hour), [model, systemLight, hour]);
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
    countUp(section, numberFormats);
  }, [tab, full]);

  const go = (next: Tab) => {
    closePopover();
    if (next !== tab) {
      uiState.set({ ...ui, tab: next });
      column.current?.scrollTo({ top: 0 });
    }
  };
  const navButton = (k: Tab, cls: "nav-btn" | "side-btn") => (
    <button
      key={k}
      className={`${cls} ${tab === k ? "active" : ""}`}
      data-act="go"
      data-tab={k}
      aria-label={cls === "nav-btn" ? t(`tab.${k}`) : undefined}
      aria-current={cls === "nav-btn" && tab === k ? "page" : undefined}
      onClick={() => go(k)}
    >
      <Icon name={tabIcons[k]} />
      <span>{t(`tab.${k}`)}</span>
      {k === "training" && draft ? <i className="nav-dot" /> : null}
    </button>
  );

  return (
    <>
      <div id="app">
        <aside className="sidebar" id="sidebar" aria-label={t("nav.label")}>
          <div className="brand">
            <img src="icons/1/icon-192.png" alt="" />
            {app.name}
          </div>
          {visible.map((k) => navButton(k, "side-btn"))}
          <div className="side-foot">
            {app.name} v{app.version}
          </div>
        </aside>
        <div
          className="main-col"
          ref={column}
          onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 4)}
        >
          <header className={`topbar empty${scrolled ? " scrolled" : ""}`} id="topbar" />
          <div id="sbShade" aria-hidden="true" />
          <div id="banner">
            {draft && tab !== "training" ? (
              <button
                className="banner"
                data-act="go"
                data-tab="training"
                style={{ width: "calc(100% - 32px)" }}
                onClick={() => go("training")}
              >
                <span className="pulse" />
                <span className="grow">
                  {draft.editing ? (
                    `${t("banner.editing")} ${t("banner.resume")}`
                  ) : (
                    <>
                      {`${t("banner.running")} `}
                      <span className="tnum">{formatClock((now - draft.startedAt) / 1000)}</span>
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
                  <Start model={model} today={today} now={now} f={f} running={draft} onTab={go} />
                ) : k === "exercises" ? (
                  <Exercises model={model} f={f} today={today} ui={ui} />
                ) : null}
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
      <div id="restDock" />
      <div id="fabRoot">
        {tab === "exercises" ? (
          <button className="fab" data-act="exNew" aria-label={t("exercises.new")}>
            <Icon name="plus" />
          </button>
        ) : null}
      </div>
      <div id="modalRoot" />
      <div id="toastRoot" aria-live="polite" />
      <Popover />
    </>
  );
}

const container = document.getElementById("root");
void ready.then(() => {
  if (container)
    createRoot(container).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
});
