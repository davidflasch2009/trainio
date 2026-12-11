import { edgeBack, edgeOn } from "./more.tsx";
import { column } from "./workout-actions.tsx";

/* Swiping back from the left edge, in the installed iPhone app (browsers and Android go back
   themselves). Once the finger moves, a copy of the page lies over everything and the real previous
   page is already drawn underneath; the finger only pulls the copy away, so nothing swaps at the
   end and the real page never moves. Cancelling slides the copy back and restores the page. */

type Back = NonNullable<ReturnType<typeof edgeBack>>;
type Gesture = {
  state: "track" | "drag" | "settle";
  x0: number;
  y0: number;
  dx: number;
  lx: number;
  lt: number;
  v: number;
  ghost: HTMLDivElement;
  shade: HTMLDivElement | null;
  back: Back | null;
  y: number;
  timer: number;
};
let g: Gesture | null = null;
const width = () => innerWidth;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A copy of what is seen: top bar, banner, active tab, without ids (queries must not find it). */
function snapshot() {
  const ghost = document.createElement("div");
  ghost.className = "edge-ghost";
  ghost.setAttribute("aria-hidden", "true");
  const col = document.createElement("div");
  col.className = "main-col";
  for (const n of column()?.children ?? []) {
    if (n.id === "sbShade") continue;
    if (n.id === "view") {
      const v = n.cloneNode(false);
      const tab = n.querySelector(".tab.active");
      if (tab instanceof HTMLElement) {
        const c = tab.cloneNode(true);
        if (c instanceof HTMLElement)
          c.className = c.className.replace(/\b(tab|active)\b/g, "").trim();
        v.appendChild(c);
      }
      col.appendChild(v);
    } else col.appendChild(n.cloneNode(true));
  }
  ghost.appendChild(col);
  const fab = document.querySelector("#fabRoot > .fab");
  if (fab) ghost.appendChild(fab.cloneNode(true));
  if (document.body.classList.contains("is-scrolled")) {
    const sb = document.createElement("div");
    sb.className = "edge-sb";
    ghost.appendChild(sb);
  }
  for (const x of ghost.querySelectorAll("[id]")) x.removeAttribute("id");
  for (const c of ghost.querySelectorAll("canvas"))
    if (c instanceof HTMLElement) c.style.visibility = "hidden";
  return ghost;
}

function move(gesture: Gesture, p: number) {
  gesture.ghost.style.transform = `translate3d(${(p * width()).toFixed(1)}px, 0, 0)`;
  if (gesture.shade) gesture.shade.style.opacity = String(0.16 * (1 - p));
}

function begin(gesture: Gesture) {
  const back = edgeBack();
  if (!back) return false;
  const shade = document.createElement("div");
  shade.className = "edge-shade";
  document.body.append(shade, gesture.ghost);
  const col = gesture.ghost.firstElementChild;
  if (col) col.scrollTop = gesture.y;
  gesture.shade = shade;
  gesture.back = back;
  back.show();
  return true;
}

function cleanup() {
  if (!g) return;
  clearTimeout(g.timer);
  if (g.state !== "track") {
    g.ghost.remove();
    g.shade?.remove();
  }
  g = null;
}

function settle(commit: boolean) {
  const mine = g;
  if (!mine) return;
  mine.state = "settle";
  const p = mine.dx / width();
  const dur = Math.round(clamp((commit ? 1 - p : p) * 420, 170, 340));
  const tr = `${dur}ms cubic-bezier(.32, .72, 0, 1)`;
  mine.ghost.style.transition = `transform ${tr}`;
  if (mine.shade) mine.shade.style.transition = `opacity ${tr}`;
  requestAnimationFrame(() => {
    if (g === mine) move(mine, commit ? 1 : 0);
  });
  mine.timer = window.setTimeout(() => {
    if (g !== mine) return;
    if (commit) {
      mine.back?.done();
      cleanup();
      return;
    }
    // Cancelled: the page comes back; the copy goes once the real page is drawn.
    mine.back?.undo();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (g === mine) cleanup();
      }),
    );
  }, dur + 40);
}

document.addEventListener(
  "touchstart",
  (e) => {
    if (g?.state === "drag" && e.touches.length > 1) return settle(false);
    const t = e.touches[0];
    if (
      g ||
      !t ||
      e.touches.length !== 1 ||
      !edgeOn() ||
      !edgeBack() ||
      document.querySelector(".modal-wrap") ||
      width() >= 900 ||
      t.clientX > 22
    )
      return undefined;
    // The copy is made now, inserted later: the gesture starts without a hitch.
    g = {
      state: "track",
      x0: t.clientX,
      y0: t.clientY,
      dx: 0,
      lx: t.clientX,
      lt: e.timeStamp,
      v: 0,
      ghost: snapshot(),
      shade: null,
      back: null,
      y: column()?.scrollTop ?? 0,
      timer: 0,
    };
    return undefined;
  },
  { passive: true },
);

document.addEventListener(
  "touchmove",
  (e) => {
    const t = e.touches[0];
    if (!g || g.state === "settle" || !t) return;
    if (e.cancelable) e.preventDefault();
    const mx = t.clientX - g.x0;
    const my = t.clientY - g.y0;
    if (g.state === "track") {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (!(mx > 0 && Math.abs(mx) > Math.abs(my))) {
        g = null;
        return;
      }
      g.state = "drag";
      if (!begin(g)) {
        g = null;
        return;
      }
    }
    const dt = Math.max(1, e.timeStamp - g.lt);
    g.v = g.v * 0.4 + ((t.clientX - g.lx) / dt) * 0.6;
    g.lx = t.clientX;
    g.lt = e.timeStamp;
    g.dx = Math.max(0, mx);
    move(g, g.dx / width());
  },
  { passive: false },
);

const end = (cancel: boolean, ts: number) => {
  if (!g || g.state === "settle") return;
  if (g.state === "track") {
    g = null;
    return;
  }
  // a finger that stood still before letting go has no swing left
  const v = ts - g.lt > 90 ? 0 : g.v;
  settle(!cancel && (v > 0.45 || (v > -0.15 && g.dx > width() * 0.4)));
};
document.addEventListener("touchend", (e) => {
  if (!e.touches.length) end(false, e.timeStamp);
});
document.addEventListener("touchcancel", (e) => end(true, e.timeStamp));
// Leaving the app mid-gesture restores the page; a released swipe runs to its end.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden || !g || g.state === "settle") return;
  if (g.state === "drag") g.back?.undo();
  cleanup();
});
