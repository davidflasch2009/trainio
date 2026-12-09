import "@fontsource/saira-semi-condensed/500.css";
import "@fontsource/saira-semi-condensed/600.css";
import "./index.css";
import { dayNumber, isoDate } from "@trainio/core/dates";
import { formatter } from "@trainio/core/format";
import { modelOf } from "@trainio/core/model";
import { schemeOf } from "@trainio/core/settings";
import { palettes, radius, type } from "@trainio/core/theme";
import { StrictMode, useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Exercises } from "./exercises.tsx";
import { Start } from "./start.tsx";
import { store } from "./store.ts";
import { Icon, icons, language, t } from "./ui.tsx";

const root = document.documentElement;
root.lang = language;
for (const [name, [size, line]] of Object.entries(type)) {
  root.style.setProperty(`--fs-${name}`, `${size / 16}rem`);
  root.style.setProperty(`--lh-${name}`, `${line / 16}rem`);
}
for (const [name, value] of Object.entries(radius))
  root.style.setProperty(`--radius-${name}`, `${value}px`);

const dark = matchMedia("(prefers-color-scheme: dark)");
const subscribeDark = (listener: () => void) => {
  dark.addEventListener("change", listener);
  return () => dark.removeEventListener("change", listener);
};
const minute = () => Math.floor(Date.now() / 60_000);
const subscribeMinute = (listener: () => void) => {
  const timer = setInterval(listener, 10_000);
  return () => clearInterval(timer);
};

const tabs = [
  ["start", icons.home, "tab.start"],
  ["exercises", icons.book, "tab.exercises"],
] as const;
type Tab = (typeof tabs)[number][0];

function App() {
  const docs = useSyncExternalStore(store.subscribe, store.docs);
  const systemDark = useSyncExternalStore(subscribeDark, () => dark.matches);
  const now = new Date(useSyncExternalStore(subscribeMinute, minute) * 60_000);
  const [tab, setTab] = useState<Tab>("start");
  const model = modelOf(docs);
  const { settings } = model;
  const scheme = schemeOf(settings.theme, systemDark, now.getHours());
  const todayIso = isoDate(now);
  const f = formatter(language, settings.unit);

  useEffect(() => {
    for (const [name, value] of Object.entries(palettes[scheme]))
      root.style.setProperty(`--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value);
    root.style.setProperty("color-scheme", scheme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", palettes[scheme].bg);
  }, [scheme]);

  return (
    <>
      <main>
        {tab === "start" ? (
          <Start model={model} today={dayNumber(todayIso)} todayIso={todayIso} f={f} />
        ) : (
          <Exercises model={model} f={f} />
        )}
      </main>
      <nav
        aria-label={t("app.name")}
        className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-[5] mx-auto flex max-w-md rounded-full border border-line bg-surface p-1 shadow-lg"
      >
        {tabs.map(([id, d, label]) => (
          <button
            key={id}
            className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-caption ${tab === id ? "bg-raised font-semibold text-ink" : "text-dim"}`}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            <Icon d={d} />
            {t(label)}
          </button>
        ))}
      </nav>
    </>
  );
}

const container = document.getElementById("root");
if (container)
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
