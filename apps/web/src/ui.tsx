import { dayNumber, formatClock, isoDate } from "@trainio/core/dates";
import { formatter, type Format } from "@trainio/core/format";
import { pickLanguage, translator } from "@trainio/core/i18n";
import { modelOf } from "@trainio/core/model";
import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { Icon, type IconName } from "./icons.tsx";
import type { Settings } from "@trainio/core/settings";
import { store, uiState, useModel, type Tab } from "./store.ts";

const root = document.documentElement;
export const language = pickLanguage(navigator.languages);
export const t = translator(language);

type Anchor = { text: string; x: number; top: number; bottom: number };
let popover: Anchor | null = null;
const popoverListeners = new Set<() => void>();
const setPopover = (next: Anchor | null) => {
  popover = next;
  for (const listener of popoverListeners) listener();
};
export const closePopover = () => popover && setPopover(null);

/** Opens a tab; `motion` zooms the new content in or out, like starting or finishing a workout. */
export const goTab = (next: Tab, motion?: "fx-zoom-in" | "fx-zoom-out") => {
  closePopover();
  const ui = uiState.get();
  if (next !== ui.tab) {
    flushSync(() => uiState.set({ ...ui, tab: next }));
    document.querySelector(".main-col")?.scrollTo({ top: 0 });
  }
  if (motion && motionFull(modelOf(store.docs()).settings))
    replay(document.querySelector(".tab.active"), motion);
};

export const motionFull = (settings: Settings) =>
  settings.motion === "full" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts the number at the start of each node's first text up from 0 ("8,4 t", "1.234 kg"), not times. */
export function countUp(nodes: Iterable<Element>, duration = 700, delay = 0) {
  for (const el of nodes) {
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
    const format = new Intl.NumberFormat(language, { maximumFractionDigits: decimals });
    const start = performance.now();
    const step = (now: number) => {
      if (!node.isConnected) return;
      const p = Math.max(0, Math.min(1, (now - start - delay) / duration));
      node.nodeValue = p < 1 ? before + format.format(target * (1 - (1 - p) ** 3)) + after : text;
      if (p < 1) requestAnimationFrame(step);
    };
    node.nodeValue = `${before}0${after}`;
    requestAnimationFrame(step);
  }
}

/** Restarts a one-shot CSS animation class on each node. */
export function replay(nodes: Element | null | Iterable<Element>, name: string) {
  const list = nodes === null ? [] : nodes instanceof Element ? [nodes] : nodes;
  for (const node of list) {
    node.classList.remove(name);
    if (node instanceof HTMLElement) void node.offsetWidth;
    node.classList.add(name);
    node.addEventListener("animationend", function done(event) {
      if (event.target !== node) return;
      node.classList.remove(name);
      node.removeEventListener("animationend", done);
    });
  }
}
const subscribePopover = (listener: () => void) => {
  popoverListeners.add(listener);
  return () => void popoverListeners.delete(listener);
};

export function Popover() {
  const anchor = useSyncExternalStore(subscribePopover, () => popover);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !anchor) return;
    const left = Math.min(
      Math.max(anchor.x - el.offsetWidth / 2, 12),
      innerWidth - el.offsetWidth - 12,
    );
    const below = anchor.bottom + 8;
    el.style.left = `${left}px`;
    el.style.top = `${below + el.offsetHeight > innerHeight - 12 ? Math.max(12, anchor.top - el.offsetHeight - 8) : below}px`;
  }, [anchor]);
  useEffect(() => {
    if (!anchor) return undefined;
    const outside = (event: Event) => {
      if (!(event.target instanceof Node && ref.current?.contains(event.target))) setPopover(null);
    };
    document.addEventListener("click", outside);
    document.addEventListener("scroll", outside, { capture: true, passive: true });
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("scroll", outside, { capture: true });
    };
  }, [anchor]);
  return (
    <div id="popover" className="popover" ref={ref} hidden={!anchor}>
      {anchor?.text}
    </div>
  );
}

export function InfoBtn({ text }: { text: string }) {
  return (
    <button
      className="info-i"
      data-info={text}
      aria-label={t("info.what")}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (popover?.text === text) return setPopover(null);
        const r = event.currentTarget.getBoundingClientRect();
        setPopover({ text, x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
      }}
    >
      <Icon name="info" />
    </button>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: IconName;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <h3>{title}</h3>
      <p className="small">{text}</p>
      {children && <div className="mt-16">{children}</div>}
    </div>
  );
}

/** The change against before: an arrow and percent, or `text` of the difference; `neutral` greys it. */
export function Delta({
  current,
  previous,
  f,
  text,
  neutral = false,
  invert = false,
}: {
  current: number;
  previous: number;
  f: Format;
  text?: (diff: number) => string;
  neutral?: boolean;
  /** Less is better (resting pulse). */
  invert?: boolean;
}) {
  if (!Number.isFinite(previous) || !Number.isFinite(current) || previous === 0) return null;
  const d = (current - previous) / Math.abs(previous);
  const flat = Math.abs(d) < 0.005;
  return (
    <span className={`delta ${flat || neutral ? "flat" : d > 0 !== invert ? "up" : "down"}`}>
      {flat ? null : <Icon name={d > 0 ? "arrowUp" : "arrowDown"} />}
      {text ? text(current - previous) : `${d > 0 ? "+" : ""}${f.number(d * 100, 0)} %`}
    </span>
  );
}

export const relDays = (day: number, today: number) => {
  const d = today - day;
  if (d <= 0) return t("rel.today");
  if (d === 1) return t("rel.yesterday");
  if (d < 7) return t("rel.days", { count: d });
  if (d < 14) return t("rel.week");
  if (d < 60) return t("rel.weeks", { count: Math.floor(d / 7) });
  return t("rel.months", { count: Math.floor(d / 30) });
};

export const smallIcon = { verticalAlign: "-2px" } as const;

export function Dropdown<T extends string>({
  value,
  options,
  label,
  className,
  style,
  ariaLabel,
  onChange,
}: {
  value: T;
  options: readonly T[];
  label: (option: T) => string;
  className: string;
  style?: CSSProperties;
  ariaLabel?: string;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = (focus: boolean) => {
    setOpen(false);
    if (focus) button.current?.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    const m = menu.current;
    const b = button.current;
    if (!open || !m || !b) return;
    const r = b.getBoundingClientRect();
    const gap = 6;
    m.style.minWidth = `${Math.min(Math.max(r.width, 96), innerWidth - 24)}px`;
    m.style.maxWidth = `${innerWidth - 24}px`;
    const below = innerHeight - r.bottom - gap - 10;
    const above = r.top - gap - 10;
    const up = below < Math.min(m.scrollHeight, 340) && above > below;
    m.style.maxHeight = `${Math.max(120, Math.min(340, up ? above : below))}px`;
    if (up) {
      m.style.bottom = `${innerHeight - r.top + gap}px`;
      m.classList.add("up");
    } else m.style.top = `${r.bottom + gap}px`;
    m.style.left = `${Math.min(Math.max(r.left, 12), innerWidth - 12 - m.offsetWidth)}px`;
    const on = m.querySelector<HTMLElement>(".on");
    if (on) m.scrollTop = on.offsetTop - (m.clientHeight - on.offsetHeight) / 2;
    if (
      !root.hasAttribute("data-motion") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      m.classList.add("dd-in");
    (on ?? m.querySelector<HTMLElement>(".dd-opt:not(:disabled)"))?.focus({ preventScroll: true });
  }, [open, button, menu]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (menu.current?.contains(target) || button.current?.contains(target))
      )
        return;
      setOpen(false);
    };
    const resize = () => setOpen(false);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", outside, true);
    addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", outside, true);
      removeEventListener("resize", resize);
    };
  }, [open, button, menu]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`${className} dd-btn${open ? " dd-open" : ""}`}
        style={style}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="dd-val">{label(value)}</span>
      </button>
      {open
        ? createPortal(
            <div
              ref={menu}
              className="dd-menu"
              role="listbox"
              aria-label={ariaLabel}
              onKeyDown={(event) => {
                const opts = [
                  ...(menu.current?.querySelectorAll<HTMLElement>(".dd-opt:not(:disabled)") ?? []),
                ];
                const i = opts.findIndex((o) => o === document.activeElement);
                if (event.key === "Escape" || event.key === "Tab") {
                  event.preventDefault();
                  close(true);
                } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  opts[
                    Math.min(Math.max(i + (event.key === "ArrowDown" ? 1 : -1), 0), opts.length - 1)
                  ]?.focus();
                }
              }}
            >
              {options.map((option, i) => (
                <button
                  key={option}
                  type="button"
                  className={`dd-opt ${option === value ? "on" : ""}`}
                  role="option"
                  aria-selected={option === value}
                  data-i={i}
                  onClick={() => {
                    close(true);
                    if (option !== value) onChange(option);
                  }}
                >
                  <span>{label(option)}</span>
                  {option === value ? <Icon name="check" /> : null}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

const minute = () => Math.floor(Date.now() / 60_000);
const subscribeMinute = (listener: () => void) => {
  const timer = setInterval(listener, 10_000);
  return () => clearInterval(timer);
};
export const useMinute = () => useSyncExternalStore(subscribeMinute, minute) * 60_000;
export const useToday = () => dayNumber(isoDate(new Date(useMinute())));
export const useFormat = () => formatter(language, useModel().settings.unit);

export function joinNodes(parts: readonly (ReactNode | string)[]) {
  const merged: ReactNode[] = [];
  for (const part of parts) {
    const last = merged.at(-1);
    if (typeof part === "string" && typeof last === "string")
      merged[merged.length - 1] = last + part;
    else merged.push(part);
  }
  return Children.toArray(merged);
}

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

/** The current time, updated every second. */
export const useClock = () => useSyncExternalStore(subscribeClock, () => clock);

export function Clock({ since }: { since: number }) {
  const now = useClock();
  return <>{formatClock((now - since) / 1000)}</>;
}
