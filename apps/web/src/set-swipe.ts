import { deleteSet, restoreSet } from "@trainio/core/draft";
import { modelOf } from "@trainio/core/model";
import { vibrate } from "./feedback.ts";
import { iconPaths, type IconName } from "./icons.tsx";
import { store, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { replay, t } from "./ui.tsx";
import { completeAt, rowSelector, save } from "./workout-actions.tsx";

const model = () => modelOf(store.docs());
const svg = (name: IconName) =>
  `<svg class="i-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;

function deleteWithUndo(ei: number, si: number) {
  const draft = workoutDraft.get();
  const en = draft?.entries[ei];
  const gone = en?.sets[si];
  if (!draft || !en || !gone) return;
  save(deleteSet(draft, ei, si));
  toast(t("wo.setDeleted", { n: si + 1 }), "info", {
    duration: 4500,
    action: {
      label: t("undo"),
      fn: () => {
        const now = workoutDraft.get();
        if (!now) return;
        const back = restoreSet(now, en.uid, si, gone);
        save(back);
        const ci = back.entries.findIndex((e) => e.uid === en.uid);
        replay(document.querySelector(rowSelector(ci, si)), "fx-up");
      },
    },
  });
}

/** Swiping a set row of the running workout: right ticks it, left deletes it with undo. */
export function swipeSets() {
  let row: HTMLElement | null = null;
  let bg: HTMLElement | null = null;
  let x0 = 0;
  let y0 = 0;
  let dx = 0;
  let mode: "h" | "v" | null = null;
  const threshold = () => Math.min(110, row ? row.offsetWidth * 0.28 : 90);

  const reset = (animate = true) => {
    if (!row) return;
    const r = row;
    const b = bg;
    r.style.transition = animate ? "transform .22s cubic-bezier(.2,.8,.2,1)" : "";
    r.style.setProperty("--sx", "0px");
    setTimeout(
      () => {
        r.classList.remove("swiping", "sw-left", "sw-right", "sw-armed");
        r.style.transition = "";
        r.style.removeProperty("--sx");
        b?.remove();
      },
      animate ? 230 : 0,
    );
    row = bg = null;
    mode = null;
    dx = 0;
  };

  const start = (e: TouchEvent) => {
    const target = e.target instanceof Element ? e.target : null;
    const r = target?.closest<HTMLElement>(".wo-body .set-row[data-ei]");
    if (!r || e.touches.length > 1 || target?.closest("select, .dd-btn")) return;
    reset(false);
    row = r;
    x0 = e.touches[0]?.clientX ?? 0;
    y0 = e.touches[0]?.clientY ?? 0;
    dx = 0;
    mode = null;
  };

  const move = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!row || !touch) return;
    const mx = touch.clientX - x0;
    const my = touch.clientY - y0;
    if (!mode) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      mode = Math.abs(mx) > Math.abs(my) * 1.3 ? "h" : "v";
      if (mode === "v") {
        row = null;
        return;
      }
      const done = row.classList.contains("done");
      bg = document.createElement("div");
      bg.className = "swipe-bg";
      bg.innerHTML = `<span class="sw-l">${svg(done ? "undo" : "check")}<b>${t(done ? "wo.swipeBack" : "wo.swipeDone")}</b></span><span class="sw-r"><b>${t("menu.delete")}</b>${svg("trash")}</span>`;
      const parent = row.parentElement;
      if (!parent) return;
      if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
      Object.assign(bg.style, {
        top: `${row.offsetTop}px`,
        height: `${row.offsetHeight}px`,
        left: `${row.offsetLeft}px`,
        width: `${row.offsetWidth}px`,
      });
      row.before(bg);
      row.classList.add("swiping");
    }
    if (mode !== "h" || !bg) return;
    e.preventDefault();
    dx = mx;
    const limit = row.offsetWidth * 0.7;
    row.style.setProperty("--sx", `${Math.sign(dx) * Math.min(limit, Math.abs(dx))}px`);
    const armed = Math.abs(dx) > threshold();
    for (const n of [row, bg]) {
      n.classList.toggle("sw-right", dx > 0);
      n.classList.toggle("sw-left", dx < 0);
    }
    if (armed !== row.classList.contains("sw-armed")) {
      row.classList.toggle("sw-armed", armed);
      bg.classList.toggle("sw-armed", armed);
      if (armed) vibrate(model().settings, 10);
    }
  };

  const end = () => {
    if (!row || mode !== "h") {
      row = null;
      mode = null;
      return;
    }
    const r = row;
    const ei = Number(r.dataset.ei);
    const si = Number(r.dataset.si);
    if (Math.abs(dx) <= threshold()) return reset();
    if (dx > 0) {
      reset();
      setTimeout(() => completeAt(model(), ei, si), 120);
      return;
    }
    const b = bg;
    r.style.transition = "transform .2s ease-in";
    r.style.setProperty("--sx", `${-r.offsetWidth}px`);
    row = bg = null;
    mode = null;
    setTimeout(() => {
      b?.remove();
      r.classList.remove("swiping", "sw-left", "sw-armed");
      r.style.transition = "";
      r.style.removeProperty("--sx");
      deleteWithUndo(ei, si);
    }, 190);
  };

  const cancel = () => reset();
  document.addEventListener("touchstart", start, { passive: true });
  document.addEventListener("touchmove", move, { passive: false });
  document.addEventListener("touchend", end);
  document.addEventListener("touchcancel", cancel);
  return () => {
    reset(false);
    document.removeEventListener("touchstart", start);
    document.removeEventListener("touchmove", move);
    document.removeEventListener("touchend", end);
    document.removeEventListener("touchcancel", cancel);
  };
}
