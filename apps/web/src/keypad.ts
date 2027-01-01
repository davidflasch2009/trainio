import { parseDuration } from "@trainio/core/dates";
import { stepValue } from "@trainio/core/draft";
import { modelOf } from "@trainio/core/model";
import type { Settings } from "@trainio/core/settings";
import { parseNumber } from "@trainio/core/units";
import { nf } from "./charts.tsx";
import { vibrate } from "./feedback.ts";
import { iconSvg } from "./icons.tsx";
import { store, workoutDraft } from "./store.ts";
import { motionFull, replay, t } from "./ui.tsx";
import { column, completeAt, kindIn, minutesText, save } from "./workout-actions.tsx";
import { contextOf } from "./workout-context.ts";

/* The app's own number pad on touch screens, for the running workout and the body weight: big digits,
   ± fitting the field (the last value for the body weight) and one key that walks weight → reps →
   tick. The fields stay real inputs (inputmode "none"); every key goes through
   their own input handlers, as typing would. */

const fields = ["setW", "setB", "setBR", "cdDur", "cdKm", "cdLvl", "bodyWeight"] as const;
type Field = (typeof fields)[number];
const selector = fields.map((f) => `[data-in="${f}"]`).join(",");
const isField = (name: string | undefined): name is Field => fields.some((f) => f === name);

const keypadOn = (settings: Settings) => settings.numpad && matchMedia("(pointer: coarse)").matches;
/** The inputmode of a field the pad serves: "none" while the own pad replaces the phone keyboard. */
export const padMode = (settings: Settings, mode: "decimal" | "numeric") =>
  keypadOn(settings) ? "none" : mode;

const model = () => modelOf(store.docs());
const decimal = nf(1.5).charAt(1);

/** What a field takes: separator, decimals, length, ± step and its name. */
function spec(field: Field, ei: number) {
  const m = model();
  const en = workoutDraft.get()?.entries[ei];
  const kind = en ? kindIn(m, en.exerciseId) : "kg";
  const sec = kind === "sec";
  if (field === "setW")
    return {
      label: t(kind === "kg" ? "kp.weight" : "kp.extraWeight"),
      sep: decimal,
      dec: 2,
      max: 7,
      step: nf(m.settings.weightSteps, 2),
      field: "weightKg" as const,
    };
  if (field === "setB" || field === "setBR")
    return {
      label: t(
        field === "setB"
          ? sec
            ? "kp.seconds"
            : "kp.reps"
          : sec
            ? "kp.secondsRight"
            : "kp.repsRight",
      ),
      sep: "",
      dec: 0,
      max: sec ? 4 : 3,
      step: sec ? "5 s" : "1",
      field: field === "setB" ? ("count" as const) : ("countR" as const),
    };
  if (field === "cdDur")
    return {
      label: t("kp.duration"),
      sep: ":",
      dec: 2,
      max: 6,
      step: "1 min",
      own: (v: string, d: number) => minutesText(Math.max(0, (parseDuration(v) ?? 0) + d * 60)),
    };
  if (field === "cdKm")
    return {
      label: t("kp.distance"),
      sep: decimal,
      dec: 3,
      max: 7,
      step: nf(0.5),
      own: (v: string, d: number) => nf(Math.max(0, (parseNumber(v) ?? 0) + d * 0.5), 3),
    };
  if (field === "bodyWeight")
    return { label: t("tile.bodyWeight"), sep: decimal, dec: 2, max: 6, step: "" };
  return {
    label: t("kp.level"),
    sep: decimal,
    dec: 1,
    max: 5,
    step: "1",
    own: (v: string, d: number) => nf(Math.max(0, (parseNumber(v) ?? 0) + d), 3),
  };
}

/** The iOS curve cubic-bezier(.32, .72, 0, 1) for scroll animations. */
const bezierX = (u: number) => 3 * 0.32 * u * (1 - u) ** 2 + u ** 3;
const bezierY = (u: number) => 3 * 0.72 * u * (1 - u) ** 2 + 3 * u * u * (1 - u) + u ** 3;
function easeIOS(x: number) {
  let lo = 0;
  let hi = 1;
  let u = x;
  for (let i = 0; i < 24; i++) {
    u = (lo + hi) / 2;
    if (bezierX(u) < x) lo = u;
    else hi = u;
  }
  return bezierY(u);
}

let root: HTMLElement | null = null;
let target: HTMLInputElement | null = null;
let key: { field: Field; ei: number; si: number } | null = null;
let fresh = false;
let own = false;
let quiet = false;
let swallow = 0;
let holdTimer = 0;
let padTimer = 0;
let glideId = 0;
let downEl: EventTarget | null = null;
let downAt = 0;
// A tap on a field opens the pad; if it lies under the finger then, the click of that same tap
// neither presses a key nor counts as a tap beside the pad.
const sameTap = () => Date.now() - downAt < 700;
const isOpen = () => root?.classList.contains("open") === true;
const eligible = (el: unknown): el is HTMLInputElement =>
  el instanceof HTMLInputElement && el.matches(selector) && el.inputMode === "none";
const shown = (el: HTMLElement) => el.offsetParent !== null;

/** A body weight field without a sheet and its save button: the big key saves it. */
const savesOnEnter = (el: HTMLInputElement) =>
  el.dataset.in === "bodyWeight" && el.enterKeyHint === "done";

/** The pad fields of the same set row, in screen order. */
const group = (el: HTMLInputElement) => {
  const box = el.closest(".set-row");
  return box ? [...box.querySelectorAll(selector)].filter(eligible) : [el];
};

/** Finds the field again when the view has been redrawn in between. */
function resolve() {
  if (target?.isConnected && shown(target)) return target;
  if (!key) return null;
  const q = `[data-in="${key.field}"][data-ei="${key.ei}"][data-si="${key.si}"]`;
  return (
    [...document.querySelectorAll(`#tab-training ${q}`)].find(
      (el): el is HTMLInputElement => eligible(el) && shown(el),
    ) ?? null
  );
}

/** Scrolls softly, on the pad's curve; at once with reduced motion. */
function glide(to: number, ms: number) {
  const sc = column();
  if (!sc) return;
  const from = sc.scrollTop;
  const end = Math.max(0, Math.min(to, sc.scrollHeight - sc.clientHeight));
  const id = ++glideId;
  if (!motionFull(model().settings) || Math.abs(end - from) < 2) {
    sc.scrollTo({ top: end });
    return;
  }
  const t0 = performance.now();
  const frame = (now: number) => {
    if (id !== glideId) return;
    const k = Math.min(1, (now - t0) / ms);
    sc.scrollTop = from + (end - from) * easeIOS(k);
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Keeps the field in view: below the workout head, above the rest bar and the pad. */
function reveal(el: HTMLElement, smooth: boolean) {
  const sheet = el.closest(".modal-wrap");
  if (sheet) {
    // The sheet rises above the pad first; only then is it known what fits.
    void Promise.allSettled(sheet.getAnimations().map((a) => a.finished)).then(() =>
      el.scrollIntoView({
        block: "center",
        behavior: motionFull(model().settings) ? "smooth" : "auto",
      }),
    );
    return;
  }
  const sc = column();
  if (!root || !sc) return;
  const r = (el.closest(".set-row") ?? el).getBoundingClientRect();
  const head = document.querySelector("#tab-training .wo-head");
  const top = (head ? head.getBoundingClientRect().bottom : 0) + 8;
  // Pad and rest bar may still be sliding in, so their final place counts.
  const padTop = innerHeight - root.offsetHeight;
  const dock = document.querySelector<HTMLElement>(".rest-dock:not(.leaving)");
  const bottom = (dock && shown(dock) ? padTop - 8 - dock.offsetHeight : padTop) - 10;
  let dy = r.bottom > bottom ? r.bottom - bottom : 0;
  if (r.top - dy < top) dy = r.top - top;
  if (Math.abs(dy) > 1) glide(sc.scrollTop + dy, smooth ? 340 : 480);
}

/** What the big key says for each thing it does. */
const goKeys = {
  next: { text: "kp.next", aria: "kp.nextAria", tick: false },
  done: { text: "kp.tick", aria: "kp.tickAria", tick: true },
  save: { text: "phase.save", aria: "phase.save", tick: true },
  close: { text: "kp.ok", aria: "kp.close", tick: false },
} as const;

/** Bar text, separator, ± and the big key, fitting the field. */
function paint() {
  const el = target;
  if (!root || !el || !key) return;
  const sp = spec(key.field, key.ei);
  const en = workoutDraft.get()?.entries[key.ei];
  const s = en?.sets[key.si];
  const what = root.querySelector(".kp-what");
  let text = sp.label;
  if (en && s) {
    const no = en.sets.slice(0, key.si + 1).filter((x) => !x.warmup).length;
    const cardio = kindIn(model(), en.exerciseId) === "cardio";
    const head = cardio
      ? t("kp.section", { n: key.si + 1 })
      : s.warmup
        ? t("kp.warmup")
        : t("kp.set", { n: no });
    text = `${head} · <b>${sp.label}</b>`;
  }
  if (what && what.innerHTML !== text) {
    what.innerHTML = text;
    if (isOpen()) replay(what, "fx-kp-swap");
  }
  const sep = root.querySelector<HTMLButtonElement>('[data-k="sep"]');
  if (sep) {
    sep.textContent = sp.sep;
    sep.disabled = !sp.sep;
    sep.setAttribute("aria-label", sp.sep === ":" ? t("kp.colon") : sp.sep ? t("kp.comma") : "");
  }
  for (const [k, sign] of [
    ["plus", "+"],
    ["minus", "−"],
  ] as const) {
    const b = root.querySelector<HTMLElement>(`[data-k="${k}"]`);
    if (!b) continue;
    b.hidden = !sp.step;
    b.textContent = sign + sp.step;
    b.setAttribute("aria-label", t(`kp.${k}`, { label: sp.label, step: sp.step }));
  }
  const last = root.querySelector<HTMLButtonElement>('[data-k="last"]');
  if (last) {
    const value = el.dataset.last ?? "";
    last.hidden = Boolean(sp.step);
    last.disabled = !value;
    last.innerHTML = value && `<small>${t("kp.last")}</small><span>${value}</span>`;
    last.setAttribute("aria-label", value && t("kp.lastAria", { value }));
  }
  const big = root.querySelector<HTMLElement>('[data-k="go"]');
  if (!big) return;
  const g = group(el);
  const mode =
    g.indexOf(el) < g.length - 1
      ? "next"
      : s && !s.done
        ? "done"
        : savesOnEnter(el)
          ? "save"
          : "close";
  const changed = big.dataset.mode && big.dataset.mode !== mode;
  big.dataset.mode = mode;
  const { text: word, aria, tick } = goKeys[mode];
  big.innerHTML = `<span class="kp-go-in">${tick ? `${iconSvg("check")}<span>${t(word)}</span>` : t(word)}</span>`;
  if (changed && big.firstElementChild) replay(big.firstElementChild, "fx-kp-swap");
  big.setAttribute("aria-label", t(aria));
}

function attach(el: HTMLInputElement, reveals = true) {
  const pad = root ?? build();
  if (target && target !== el) target.classList.remove("kp-target");
  const field = el.dataset.in;
  if (!isField(field)) return;
  // In the field's sheet the pad lies above it, leaves with it and is part of the dialog.
  const host = el.closest(".modal-wrap") ?? document.body;
  if (pad.parentElement !== host) {
    host.append(pad);
    // Settle the start place, so the first opening slides in too.
    void pad.offsetWidth;
  }
  target = el;
  key = { field, ei: Number(el.dataset.ei), si: Number(el.dataset.si) };
  fresh = true;
  el.classList.add("kp-target");
  if (document.activeElement !== el) el.focus({ preventScroll: true });
  const wasOpen = isOpen();
  clearTimeout(padTimer);
  pad.classList.add("open");
  document.body.classList.add("kp-open", "kp-dock");
  paint();
  document.documentElement.style.setProperty("--kp-h", `${pad.offsetHeight}px`);
  if (reveals) requestAnimationFrame(() => reveal(el, wasOpen));
}

/** `now`: after a tick, or when the field is gone: the rest bar slides down with the pad at once
 * (else it covers the next exercise's "set done" for a moment). */
function close(now = false) {
  if (!root || !isOpen()) return;
  root.classList.remove("open");
  // Room below and the rest bar go back a little later: else the page shifts between touch and
  // click and the tap lands beside its target. A page scrolled to the end glides to where it ends
  // without the extra room instead of jumping there afterwards.
  clearTimeout(padTimer);
  if (now) document.body.classList.remove("kp-dock");
  const sc = column();
  const view = sc?.querySelector(".view");
  if (sc && view) {
    const padOpen = Number.parseFloat(getComputedStyle(view).paddingBottom);
    document.body.classList.remove("kp-open");
    const padNormal = Number.parseFloat(getComputedStyle(view).paddingBottom);
    document.body.classList.add("kp-open");
    const maxAfter = sc.scrollHeight - (padOpen - padNormal) - sc.clientHeight;
    if (sc.scrollTop > maxAfter + 1) glide(Math.max(0, maxAfter), 300);
  }
  padTimer = window.setTimeout(() => {
    if (!isOpen()) document.body.classList.remove("kp-open", "kp-dock");
  }, 350);
  if (target) {
    target.classList.remove("kp-target");
    if (document.activeElement === target) target.blur();
  }
  target = null;
  key = null;
}

/** Sets the value and reports it like typing, so the field's own handler saves it. */
function write(value: string) {
  const el = resolve();
  if (!el) return close();
  target = el;
  // The prototype's setter, so React sees the new value as typed.
  Reflect.set(HTMLInputElement.prototype, "value", value, el);
  own = true;
  try {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  } finally {
    own = false;
  }
  el.setSelectionRange(value.length, value.length);
}

function typeChar(ch: string) {
  const el = resolve();
  if (!el || !key) return close();
  const sp = spec(key.field, key.ei);
  let v = fresh ? "" : el.value;
  fresh = false;
  if (ch === "sep") {
    if (!sp.sep || v.includes(sp.sep)) return;
    v = (v || "0") + sp.sep;
  } else {
    const i = sp.sep ? v.indexOf(sp.sep) : -1;
    if (i >= 0 && v.length - i - 1 >= sp.dec) return;
    v = v === "0" ? ch : v + ch;
  }
  if (v.length <= sp.max) write(v);
}

function step(d: 1 | -1) {
  const el = resolve();
  const draft = workoutDraft.get();
  if (!el || !key || !draft) return close();
  const sp = spec(key.field, key.ei);
  const m = model();
  if ("field" in sp) save(stepValue(draft, contextOf(m), key.ei, key.si, sp.field, d));
  else if ("own" in sp) write(sp.own(el.value || el.placeholder, d));
  vibrate(m.settings, 8);
  replay(resolve(), d > 0 ? "fx-roll-up" : "fx-roll-down");
  // A digit after a step replaces the new value.
  fresh = true;
  paint();
}

function go() {
  const el = resolve();
  if (!el || !key) return close();
  const g = group(el);
  const next = g[g.indexOf(el) + 1];
  if (next) return attach(next);
  if (savesOnEnter(el)) {
    close();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    return;
  }
  const { ei, si } = key;
  if (workoutDraft.get()?.entries[ei]?.sets[si]?.done !== false) return close();
  // While ticking, do not jump back into the old field (that would select the set again).
  quiet = true;
  try {
    completeAt(model(), ei, si);
  } finally {
    quiet = false;
  }
  const now = workoutDraft.get();
  // A missing value: completeAt has warned and focused that field.
  if (!now?.entries[ei]?.sets[si]?.done) return;
  // The same exercise goes on: type on in its next set, else close.
  const sel = now.selected;
  const nextEl =
    sel?.entry === ei
      ? [
          ...document.querySelectorAll(
            `#tab-training [data-ei="${sel.entry}"][data-si="${sel.set}"]`,
          ),
        ].find((n): n is HTMLInputElement => eligible(n) && shown(n))
      : undefined;
  if (nextEl) attach(nextEl);
  else close(true);
}

function press(k: string) {
  if (k === "close") return close();
  const el = resolve();
  if (!el) return close();
  if (/^\d$/.test(k)) typeChar(k);
  else if (k === "sep") typeChar("sep");
  else if (k === "back") {
    fresh = false;
    write(el.value.slice(0, -1));
  } else if (k === "last") {
    write(el.dataset.last ?? "");
    fresh = true;
  } else if (k === "plus" || k === "minus") return step(k === "plus" ? 1 : -1);
  else if (k === "go") return go();
  vibrate(model().settings, 5);
  if (isOpen() && target) {
    target.classList.add("kp-target");
    if (document.activeElement !== target) target.focus({ preventScroll: true });
  }
}

const k = (id: string | number, text: string | number, cls = "", label = "") =>
  `<button type="button" tabindex="-1" class="kp-k ${cls}" data-k="${id}" ${label ? `aria-label="${label}"` : ""}>${text}</button>`;
const keyOf = (e: Event) =>
  e.target instanceof Element ? e.target.closest<HTMLButtonElement>(".kp-k, .kp-close") : null;
// Keys never take the focus from the field.
const keep = (e: Event) => {
  if (keyOf(e)) e.preventDefault();
};
function build() {
  const pad = document.createElement("div");
  root = pad;
  pad.id = "numpad";
  pad.className = "numpad";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", t("kp.name"));
  pad.innerHTML = `<div class="kp-bar"><span class="kp-what"></span><button type="button" tabindex="-1" class="kp-close" data-k="close" aria-label="${t("kp.close")}">${iconSvg("chevD")}</button></div>
      <div class="kp-grid">
        ${k(1, 1)}${k(2, 2)}${k(3, 3)}${k("plus", "", "kp-pm")}${k("last", "", "kp-pm kp-last")}
        ${k(4, 4)}${k(5, 5)}${k(6, 6)}${k("minus", "", "kp-pm")}
        ${k(7, 7)}${k(8, 8)}${k(9, 9)}${k("go", "", "kp-go")}
        ${k("sep", ",", "kp-dim")}${k(0, 0)}${k("back", iconSvg("backspace"), "kp-dim", t("kp.back"))}
      </div>`;
  pad.addEventListener("pointerdown", keep);
  pad.addEventListener("mousedown", keep);
  pad.addEventListener("click", (e) => {
    const b = keyOf(e);
    if (!b?.dataset.k || b.disabled || Date.now() < swallow) return;
    if (sameTap() && downEl && !inPad(downEl)) return;
    press(b.dataset.k);
  });
  // Holding ⌫ clears the field. A key lights up at once and fades softly on release.
  let down: HTMLElement | null = null;
  let downT = 0;
  const lift = () => {
    clearTimeout(holdTimer);
    if (!down) return;
    const n = down;
    down = null;
    setTimeout(() => n.classList.remove("down"), Math.max(0, 70 - (performance.now() - downT)));
  };
  pad.addEventListener("pointerdown", (e) => {
    const b = keyOf(e);
    if (!b || b.disabled) return;
    lift();
    down = b;
    downT = performance.now();
    b.classList.add("down");
    if (b.dataset.k === "back")
      holdTimer = window.setTimeout(() => {
        swallow = Date.now() + 600;
        write("");
        vibrate(model().settings, 15);
      }, 480);
  });
  for (const name of ["pointerup", "pointercancel", "pointerleave"])
    pad.addEventListener(name, lift);
  // Swiping down: the pad follows the finger; far or fast enough closes it, else it springs back.
  let y0: number | null = null;
  let t0 = 0;
  let dy = 0;
  let drag = false;
  pad.addEventListener(
    "touchstart",
    (e) => {
      y0 = e.touches[0]?.clientY ?? null;
      t0 = performance.now();
      dy = 0;
      drag = false;
    },
    { passive: true },
  );
  pad.addEventListener(
    "touchmove",
    (e) => {
      const y = e.touches[0]?.clientY;
      if (y0 === null || y === undefined) return;
      dy = y - y0;
      if (!drag && dy > 8) {
        drag = true;
        lift();
        pad.classList.add("dragging");
      }
      if (drag) pad.style.transform = `translateY(${Math.max(0, dy - 8)}px)`;
    },
    { passive: true },
  );
  const end = () => {
    if (y0 === null) return;
    const v = dy / Math.max(1, performance.now() - t0);
    y0 = null;
    if (!drag) return;
    drag = false;
    // The click at the end of the swipe presses no key.
    swallow = Date.now() + 400;
    pad.classList.remove("dragging");
    pad.style.transform = "";
    if (dy > 70 || (dy > 24 && v > 0.45)) close();
  };
  pad.addEventListener("touchend", end, { passive: true });
  pad.addEventListener("touchcancel", end, { passive: true });
  return pad;
}

/** After the fields were redrawn or removed: stays on the same field, or closes when it is gone. */
export function syncKeypad() {
  if (!isOpen()) return;
  const el = resolve();
  if (!el) return close(true);
  if (el !== target) {
    target = el;
    el.classList.add("kp-target");
    if (!quiet) el.focus({ preventScroll: true });
  }
  paint();
}

const inPad = (n: EventTarget | null) => root !== null && n instanceof Node && root.contains(n);
const focusin = (e: FocusEvent) => {
  const el = e.target;
  if (inPad(el)) return;
  if (eligible(el)) {
    if (el !== target || !isOpen()) attach(el);
    return;
  }
  close();
};
const pointerdown = (e: PointerEvent) => {
  downEl = e.target;
  downAt = Date.now();
};
// A tap beside the pad and the field closes it (scrolling does not, it fires no click).
const click = (e: MouseEvent) => {
  if (!e.isTrusted || !isOpen() || inPad(e.target)) return;
  if (eligible(e.target) || (sameTap() && (eligible(downEl) || inPad(downEl)))) return;
  close();
};
// A real keyboard (tablet) types on normally; then nothing is replaced any more.
const input = (e: Event) => {
  if (!own && e.target === target) fresh = false;
};
const keydown = (e: KeyboardEvent) => {
  if (e.key !== "Escape" || !isOpen()) return;
  // Only the pad closes, not the sheet below it.
  e.preventDefault();
  close();
};
const popstate = () => close();
const resize = () => {
  if (root && isOpen())
    document.documentElement.style.setProperty("--kp-h", `${root.offsetHeight}px`);
};
// Whoever scrolls takes over at once.
const stop = () => void glideId++;
/** Listens for the pad's fields; returns the cleanup. */
export function keypad() {
  const sc = column();
  document.addEventListener("focusin", focusin);
  document.addEventListener("pointerdown", pointerdown, true);
  document.addEventListener("click", click, true);
  document.addEventListener("input", input, true);
  document.addEventListener("keydown", keydown, true);
  window.addEventListener("popstate", popstate);
  window.addEventListener("resize", resize);
  sc?.addEventListener("touchstart", stop, { passive: true });
  sc?.addEventListener("wheel", stop, { passive: true });
  return () => {
    document.removeEventListener("focusin", focusin);
    document.removeEventListener("pointerdown", pointerdown, true);
    document.removeEventListener("click", click, true);
    document.removeEventListener("input", input, true);
    document.removeEventListener("keydown", keydown, true);
    window.removeEventListener("popstate", popstate);
    window.removeEventListener("resize", resize);
    sc?.removeEventListener("touchstart", stop);
    sc?.removeEventListener("wheel", stop);
    clearTimeout(padTimer);
    document.body.classList.remove("kp-open", "kp-dock");
    root?.remove();
    root = target = key = null;
  };
}
