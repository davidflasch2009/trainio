import { modelOf } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { snapshot } from "@trainio/core/undo";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icons.tsx";
import { store } from "./store.ts";
import { t } from "./ui.tsx";

type Kind = "info" | "success" | "error" | "warn" | "pr";
type Options = { cat?: string; duration?: number; action?: { label: string; fn: () => void } };
type Item = { id: number; text: string; kind: Kind; options: Options };

let items: Item[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const publish = (next: Item[]) => {
  items = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const drop = (id: number) => publish(items.filter((x) => x.id !== id));
export const clearToasts = () => publish([]);

const categoryOf = (kind: Kind, options: Options) => {
  if (options.cat) return options.cat;
  if (kind === "error" || kind === "warn" || options.action) return "always";
  return kind === "pr" ? "pr" : "confirm";
};

export function toast(text: string, kind: Kind = "info", options: Options = {}) {
  const settings = modelOf(store.docs()).settingsFields;
  if (settings.toastsEnabled === false) return;
  const cat = categoryOf(kind, options);
  if (cat !== "always" && !feature(settings, `toast_${cat}`)) return;
  publish([...items, { id: nextId++, text, kind, options }].slice(-3));
}

/** Runs a change and offers to undo it: the documents under `keys` are restored as they were, then `after` runs. */
export function withUndo(
  text: string,
  keys: readonly string[],
  run: () => void,
  after?: () => void,
) {
  const restore = snapshot(store, keys);
  run();
  toast(text, "info", {
    duration: 6000,
    action: {
      label: t("undo"),
      fn: () => {
        void restore();
        after?.();
        toast(t("undo.restored"), "success");
      },
    },
  });
}

const icons: Record<Kind, IconName> = {
  success: "checkCircle",
  error: "xCircle",
  warn: "warn",
  info: "info",
  pr: "trophy",
};

function Toast({ item }: { item: Item }) {
  const el = useRef<HTMLDivElement>(null);
  const [out, setOut] = useState(false);
  const swiped = useRef(false);
  const duration =
    item.options.duration ?? (item.kind === "error" ? 5500 : item.kind === "pr" ? 5000 : 2800);

  useEffect(() => {
    if (!out) return undefined;
    const timer = setTimeout(() => drop(item.id), 220);
    return () => clearTimeout(timer);
  }, [out, item.id]);

  useEffect(() => {
    const timer = setTimeout(() => setOut(true), duration);
    const node = el.current;
    if (!node) return () => clearTimeout(timer);
    let x0: number | null = null;
    let y0 = 0;
    let dx = 0;
    let dy = 0;
    const start = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch) return;
      x0 = touch.clientX;
      y0 = touch.clientY;
      dx = dy = 0;
      node.style.transition = "none";
    };
    const move = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (x0 === null || !touch) return;
      dx = touch.clientX - x0;
      dy = Math.min(0, touch.clientY - y0);
      if (Math.abs(dx) < 4 && dy > -4) return;
      e.preventDefault();
      const side = Math.abs(dx) > Math.abs(dy);
      node.style.transform = side ? `translateX(${dx}px)` : `translateY(${dy}px)`;
      node.style.opacity = String(
        1 - Math.min(0.8, side ? Math.abs(dx) / node.offsetWidth : -dy / 60),
      );
    };
    const end = () => {
      if (x0 === null) return;
      x0 = null;
      const side = Math.abs(dx) > Math.abs(dy);
      const far = side ? Math.abs(dx) > Math.min(110, node.offsetWidth * 0.3) : dy < -28;
      node.style.transition = "transform .2s var(--ease-out), opacity .2s";
      if (far) {
        swiped.current = true;
        clearTimeout(timer);
        node.style.transform = side
          ? `translateX(${Math.sign(dx) * (node.offsetWidth + 40)}px)`
          : "translateY(-140%)";
        node.style.opacity = "0";
        setTimeout(() => drop(item.id), 200);
      } else if (Math.abs(dx) > 4 || dy < -4) {
        swiped.current = true;
        setTimeout(() => {
          swiped.current = false;
        }, 60);
        node.style.transform = "";
        node.style.opacity = "";
      }
    };
    node.addEventListener("touchstart", start, { passive: true });
    node.addEventListener("touchmove", move, { passive: false });
    node.addEventListener("touchend", end);
    node.addEventListener("touchcancel", end);
    return () => {
      clearTimeout(timer);
      node.removeEventListener("touchstart", start);
      node.removeEventListener("touchmove", move);
      node.removeEventListener("touchend", end);
      node.removeEventListener("touchcancel", end);
    };
  }, [duration, item.id]);

  return (
    <div
      ref={el}
      className={`toast ${item.kind}${out ? " out" : ""}`}
      role={item.kind === "error" ? "alert" : "status"}
      onClick={(event) => {
        if (swiped.current) return;
        if (event.target instanceof Element && event.target.closest(".t-act"))
          item.options.action?.fn();
        setOut(true);
      }}
    >
      <Icon name={icons[item.kind]} className="t-ic" />
      <span>{item.text}</span>
      {item.options.action ? <button className="t-act">{item.options.action.label}</button> : null}
    </div>
  );
}

export function ToastHost() {
  const list = useSyncExternalStore(subscribe, () => items);
  const root = document.getElementById("toastRoot");
  return root
    ? createPortal(
        list.map((item) => <Toast key={item.id} item={item} />),
        root,
      )
    : null;
}
