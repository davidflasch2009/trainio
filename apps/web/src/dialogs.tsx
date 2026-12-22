import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./icons.tsx";
import { InfoBtn, t } from "./ui.tsx";

type Entry = { id: number; closing: boolean; render: () => ReactNode; done: () => void };
export type Dialog<T> = { id: number; close: (value?: T | null) => void };

let entries: Entry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const publish = (next: Entry[]) => {
  entries = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const requestClose = (id: number) => {
  if (entries.some((e) => e.id === id && !e.closing))
    publish(entries.map((e) => (e.id === id ? { ...e, closing: true } : e)));
};
const remove = (id: number) => {
  const entry = entries.find((e) => e.id === id);
  publish(entries.filter((e) => e.id !== id));
  entry?.done();
};

export const openDialog = <T,>(render: (dialog: Dialog<T>) => ReactNode) =>
  new Promise<T | null>((resolve) => {
    const id = nextId++;
    let result: T | null = null;
    const close = (value: T | null = null) => {
      result = value;
      requestClose(id);
    };
    publish([
      ...entries,
      { id, closing: false, render: () => render({ id, close }), done: () => resolve(result) },
    ]);
  });

const behind = ["#app", "#bottomNav", "#restDock", "#fabRoot"];
const focusable =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function DialogHost() {
  const list = useSyncExternalStore(subscribe, () => entries);
  const root = document.getElementById("modalRoot");
  const open = list.length > 0;
  useEffect(() => {
    for (const selector of behind) {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) el.inert = open;
    }
    document.body.classList.toggle("modal-open", open);
  }, [open]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const top = entries.findLast((e) => !e.closing);
      if (!top || event.defaultPrevented) return;
      if (event.key === "Escape") return requestClose(top.id);
      if (event.key !== "Tab") return;
      const modal = document.querySelector<HTMLElement>(`[data-dialog="${top.id}"] .modal`);
      if (!modal) return;
      const items = [...modal.querySelectorAll<HTMLElement>(focusable)].filter(
        (x) => x.getClientRects().length,
      );
      const active = document.activeElement;
      const i = items.findIndex((x) => x === active);
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) {
        event.preventDefault();
        modal.focus();
      } else if (!(active instanceof Node && modal.contains(active)) || active === modal) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && i === 0) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && i === items.length - 1) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  if (!root) return null;
  return createPortal(
    list.map((entry) => <Fragment key={entry.id}>{entry.render()}</Fragment>),
    root,
  );
}

export function Modal({
  title,
  info,
  size = "",
  cls = "",
  foot,
  dialog,
  children,
}: {
  title: string;
  info?: string;
  size?: string;
  cls?: string;
  foot?: ReactNode;
  dialog: number;
  children: ReactNode;
}) {
  const entry = useSyncExternalStore(subscribe, () => entries.find((e) => e.id === dialog));
  const wrap = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [previous] = useState(() => document.activeElement);
  const closing = entry?.closing ?? true;
  const alert = /\balert\b/.test(cls);
  const index = entries.findIndex((e) => e.id === dialog);
  const covered = index >= 0 && index < entries.length - 1;

  useEffect(() => {
    modal.current?.focus({ preventScroll: true });
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const top = entries.findLast((e) => e.id !== dialog && !e.closing);
    const active = document.activeElement;
    const back =
      previous instanceof HTMLElement && previous.isConnected && !previous.closest("[inert]")
        ? previous
        : null;
    if (
      !active ||
      active === document.body ||
      (active instanceof Node && wrap.current?.contains(active))
    ) {
      if (back) back.focus({ preventScroll: true });
      else if (top)
        document
          .querySelector<HTMLElement>(`[data-dialog="${top.id}"] .modal`)
          ?.focus({ preventScroll: true });
    }
    const timer = setTimeout(() => remove(dialog), 340);
    return () => clearTimeout(timer);
  }, [closing, dialog, previous]);

  useEffect(() => {
    const el = modal.current;
    const bd = backdrop.current;
    if (!el || !bd || alert) return undefined;
    let y0: number | null = null;
    let x0 = 0;
    let dy = 0;
    let head = false;
    let lock: "y" | "no" | null = null;
    let ly = 0;
    let lt = 0;
    let v = 0;
    const body = () => el.querySelector<HTMLElement>(".modal-body");
    const start = (e: TouchEvent) => {
      y0 = null;
      const target = e.target instanceof Element ? e.target : null;
      const touch = e.touches[0];
      if (innerWidth >= 700 || e.touches.length !== 1 || !touch || !target) return;
      head = !!target.closest(".modal-head");
      if (!head && !(target.closest(".modal-body") && (body()?.scrollTop ?? 0) <= 0)) return;
      if (!head && target.closest("input, textarea, select, .chips, .seg, .hscroll")) return;
      y0 = ly = touch.clientY;
      x0 = touch.clientX;
      dy = 0;
      v = 0;
      lt = e.timeStamp;
      lock = null;
    };
    const move = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (y0 === null || !touch) return;
      const y = touch.clientY;
      const d = y - y0;
      const dx = touch.clientX - x0;
      if (lock === null && (Math.abs(d) > 6 || Math.abs(dx) > 6))
        lock = Math.abs(d) > Math.abs(dx) && (d > 0 || head) ? "y" : "no";
      if (lock !== "y" || (!head && (body()?.scrollTop ?? 0) > 0)) {
        if (lock === "no") y0 = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      const dt = Math.max(1, e.timeStamp - lt);
      v = v * 0.3 + ((y - ly) / dt) * 0.7;
      ly = y;
      lt = e.timeStamp;
      dy = d >= 0 ? d : -36 * (1 - 1 / (1 - d / 90));
      el.style.transition = "none";
      el.style.transform = `translateY(${dy.toFixed(1)}px)`;
      bd.style.transition = "none";
      bd.style.opacity = String(Math.max(0, Math.min(1, 1 - dy / Math.max(1, el.offsetHeight))));
    };
    const end = (e: TouchEvent) => {
      if (y0 === null) return;
      y0 = null;
      if (lock !== "y") return;
      const h = el.offsetHeight;
      const vel = e.timeStamp - lt > 90 ? 0 : v;
      if (dy > 0 && (vel > 0.5 || (dy > Math.min(140, h * 0.3) && vel > -0.2))) {
        const dur = Math.round(Math.min(Math.max((h - dy) / Math.max(vel, 1.1), 130), 320));
        el.style.transition = `transform ${dur}ms cubic-bezier(.25, .75, .45, 1)`;
        bd.style.transition = `opacity ${dur}ms linear`;
        el.style.transform = "";
        bd.style.opacity = "";
        requestClose(dialog);
        return;
      }
      el.style.transition = `transform 550ms ${springBack}`;
      bd.style.transition = "opacity .3s";
      el.style.transform = "";
      bd.style.opacity = "";
      setTimeout(() => {
        if (y0 === null && entries.some((x) => x.id === dialog && !x.closing)) {
          el.style.transition = "";
          bd.style.transition = "";
        }
      }, 600);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [alert, dialog]);

  return (
    <div
      ref={wrap}
      className={`modal-wrap${shown && !closing ? " open" : ""}${closing ? " closing" : ""}`}
      data-dialog={dialog}
      inert={closing || covered}
    >
      <div ref={backdrop} className="modal-backdrop" onClick={() => requestClose(dialog)} />
      <div
        ref={modal}
        className={`modal ${size} ${cls}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h2>
            {title}
            {info ? <InfoBtn text={info} /> : null}
          </h2>
          <button
            className="btn-icon"
            data-modal-close
            aria-label={t("dialog.close")}
            onClick={() => requestClose(dialog)}
          >
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {foot ? <div className="modal-foot">{foot}</div> : null}
      </div>
    </div>
  );
}

const springBack = CSS.supports("transition-timing-function", "linear(0, 1)")
  ? "linear(0, 0.0233 2.8%, 0.083 5.6%, 0.1661 8.3%, 0.2621 11.1%, 0.3631 13.9%, 0.4632 16.7%, 0.5583 19.4%, 0.6456 22.2%, 0.7235 25%, 0.7912 27.8%, 0.8487 30.6%, 0.8964 33.3%, 0.9349 36.1%, 0.9653 38.9%, 0.9885 41.7%, 1.0055 44.4%, 1.0174 47.2%, 1.0252 50%, 1.0296 52.8%, 1.0314 55.6%, 1.0313 58.3%, 1.0299 61.1%, 1.0275 63.9%, 1.0246 66.7%, 1.0215 69.4%, 1.0183 72.2%, 1.0152 75%, 1.0123 77.8%, 1.0098 80.6%, 1.0075 83.3%, 1.0055 86.1%, 1.0039 88.9%, 1.0025 91.7%, 1.0015 94.4%, 1.0007 97.2%, 1)"
  : "cubic-bezier(.32, .72, 0, 1)";

function Confirm({
  dialog,
  title,
  text,
  okLabel,
  cancelLabel,
  danger,
  requireText,
  onOk,
}: {
  dialog: Dialog<boolean>;
  title: string;
  text: string;
  okLabel: string;
  cancelLabel: string;
  danger: boolean;
  requireText: string;
  onOk: ((button: Element) => Promise<void>) | undefined;
}) {
  const [typed, setTyped] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!requireText) return undefined;
    const timer = setTimeout(() => input.current?.focus(), 300);
    return () => clearTimeout(timer);
  }, [requireText]);
  const tall = okLabel.length + cancelLabel.length > 22;
  const buttons = (
    <>
      <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close(false)}>
        {cancelLabel}
      </button>
      <button
        className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
        data-x="ok"
        disabled={Boolean(requireText) && typed.trim().toUpperCase() !== requireText}
        onClick={async (event) => {
          await onOk?.(event.currentTarget);
          dialog.close(true);
        }}
      >
        {okLabel}
      </button>
    </>
  );
  return (
    <Modal
      dialog={dialog.id}
      title={title}
      size="sm"
      cls="alert"
      foot={tall ? <div className="alert-stack">{buttons}</div> : buttons}
    >
      {text ? <p className="dim">{text}</p> : null}
      {requireText ? (
        <div className="field mt-16">
          <span>{t("dialog.typeToConfirm", { text: requireText })}</span>
          <input
            ref={input}
            className="input"
            id="cfmInput"
            autoComplete="off"
            autoCapitalize="characters"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
      ) : null}
    </Modal>
  );
}

/** Asks before something happens; `requireText` must be typed before OK unlocks. After OK the
 *  dialog stays until `onOk` is through. */
export const confirmDialog = ({
  title,
  text = "",
  okLabel = t("dialog.ok"),
  cancelLabel = t("dialog.cancel"),
  danger = false,
  requireText = "",
  onOk,
}: {
  title: string;
  text?: string;
  okLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  requireText?: string;
  onOk?: (button: Element) => Promise<void>;
}) =>
  openDialog<boolean>((dialog) => (
    <Confirm
      dialog={dialog}
      title={title}
      text={text}
      okLabel={okLabel}
      cancelLabel={cancelLabel}
      danger={danger}
      requireText={requireText}
      onOk={onOk}
    />
  )).then((v) => v === true);

function Prompt({
  dialog,
  title,
  label,
  value,
  placeholder,
  inputMode,
  okLabel,
}: {
  dialog: Dialog<string>;
  title: string;
  label: string;
  value: string;
  placeholder: string;
  inputMode: "text" | "numeric" | "decimal";
  okLabel: string;
}) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.select();
    }, 300);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Modal
      dialog={dialog.id}
      title={title}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="ok" onClick={() => dialog.close(text)}>
            {okLabel}
          </button>
        </>
      }
    >
      <label className="field">
        <span>{label}</span>
        <input
          ref={input}
          className="input"
          id="pdInput"
          value={text}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete="off"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") dialog.close(text);
          }}
        />
      </label>
    </Modal>
  );
}

export const promptDialog = ({
  title,
  label = "",
  value = "",
  placeholder = "",
  okLabel = t("dialog.save"),
  inputMode = "text",
}: {
  title: string;
  label?: string;
  value?: string;
  placeholder?: string;
  okLabel?: string;
  inputMode?: "text" | "numeric" | "decimal";
}) =>
  openDialog<string>((dialog) => (
    <Prompt
      dialog={dialog}
      title={title}
      label={label}
      value={value}
      placeholder={placeholder}
      inputMode={inputMode}
      okLabel={okLabel}
    />
  ));

export type MenuItem = {
  key: string;
  label: string;
  icon?: IconName;
  sub?: string;
  kicker?: string;
  danger?: boolean;
  featured?: true | "plain";
};

/** A folded section of an action menu; hidden when none of its items is shown. */
export type MenuGroup = {
  label: string;
  icon: IconName;
  items: readonly (MenuItem | false | null | undefined)[];
};

const shown = <T,>(list: readonly (T | false | null | undefined)[]) =>
  list.filter((x): x is T => Boolean(x));

export const actionMenu = (
  title: string,
  items: readonly (MenuItem | MenuGroup | false | null | undefined)[],
) =>
  openDialog<string>(({ id, close }) => {
    const all = shown(items);
    const flat = all.filter((x): x is MenuItem => !("items" in x));
    const featured = flat.filter((x) => x.featured === true);
    const solo = flat.filter((x) => x.featured === "plain");
    const rest = all.filter((x) => "items" in x || !x.featured);
    const row = (it: MenuItem, cls = "") => (
      <button
        key={it.key}
        className={`list-item ${cls} ${it.danger ? "danger" : ""}`}
        data-k={it.key}
        onClick={() => close(it.key)}
      >
        <span className="li-icon">
          <Icon name={it.icon ?? "chevR"} />
        </span>
        <span className="li-main">
          {it.kicker ? <span className="li-kicker">{it.kicker}</span> : null}
          <span className="li-title">{it.label}</span>
          {it.sub ? <div className="li-sub">{it.sub}</div> : null}
        </span>
        {cls ? <Icon name="chevR" className="li-chev" /> : null}
      </button>
    );
    return (
      <Modal dialog={id} title={title} size="sm">
        {featured.map((it) => row(it, "am-featured fx-up"))}
        {solo.map((it, i) => row(it, `am-solo fx-up${featured.length || i ? " mt-8" : ""}`))}
        {rest.length ? (
          <div className={`list fx-stagger${featured.length || solo.length ? " mt-12" : ""}`}>
            {rest.map((it) => {
              if (!("items" in it)) return row(it);
              const children = shown(it.items);
              return children.length ? (
                <details key={it.label} className="am-group" name="am-sections">
                  <summary className="list-item" tabIndex={0}>
                    <span className="li-icon">
                      <Icon name={it.icon} />
                    </span>
                    <span className="li-main">
                      <span className="li-title">{it.label}</span>
                    </span>
                    <Icon name="chevD" className="li-chev" />
                  </summary>
                  <div className="am-children">{children.map((child) => row(child))}</div>
                </details>
              ) : null;
            })}
          </div>
        ) : null}
      </Modal>
    );
  });
