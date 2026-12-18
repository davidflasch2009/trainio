import {
  DAY,
  dayStart,
  moonInfo,
  moonPath,
  phaseTheme,
  placeOf,
  schedule,
  skyAt,
  skyPhases,
  skyState,
  stripStops,
  type SkyPhase,
} from "@trainio/core/sky";
import { useSyncExternalStore } from "react";
import { Icon } from "./icons.tsx";
import { language, t, useMinute } from "./ui.tsx";

let zone = "";
try {
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
} catch {}
/** Where the sun is computed for, from the time zone (no location request). */
export const place = placeOf(zone, new Date(new Date().getFullYear(), 0, 1).getTimezoneOffset());

/* ---------- Time: the time-lapse plays a clock of its own ---------- */
let lapse: number | null = null;
let shownPhase: SkyPhase = skyState(Date.now(), place).ph;
const listeners = new Set<() => void>();
const now = () => lapse ?? Date.now();
const emit = () => {
  for (const listener of listeners) listener();
};
/** The phase the app shows; it changes once a minute at most, or with the time-lapse. */
export const skyPhase = {
  get: () => shownPhase,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
export const useSkyPhase = () => useSyncExternalStore(skyPhase.subscribe, skyPhase.get);

/* ---------- Painting ---------- */
const vars = ["top", "up", "low", "hor", "far", "near", "cloud"] as const;
const pct = (v: number) => `${v.toFixed(2)}%`;
let starsDone = false;
/** Stars: three layers of a fixed pattern, as box shadows of one dot each – cheap to draw. */
function starField() {
  if (starsDone) return;
  const layers = document.querySelectorAll<HTMLElement>("#sky .sky-stars i");
  if (!layers.length) return;
  starsDone = true;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const [i, n] of [62, 30, 12].entries()) {
    const layer = layers[i];
    if (layer)
      layer.style.boxShadow = Array.from(
        { length: n },
        () =>
          `${(rnd() * 100).toFixed(1)}vw ${(rnd() * 70).toFixed(1)}vh rgba(255,255,255,${(0.55 + rnd() * 0.45).toFixed(2)})`,
      ).join(",");
  }
}
function paint(at = now()) {
  const c = skyAt(at, place);
  const body = document.body;
  const set = (k: string, v: string | number) => body.style.setProperty(k, String(v));
  for (const k of vars) set(`--sk-${k}`, c.sky[k]);
  set("--sk-stars", c.sky.stars.toFixed(3));
  set("--sk-cloud-a", c.cloudA);
  set("--sk-sun", c.sun.col);
  set("--sun-x", pct(c.sun.x));
  set("--sun-y", `${c.sun.y.toFixed(2)}vh`);
  set("--sun-o", c.sun.o);
  set("--moon-x", pct(c.moon.x));
  set("--moon-y", `${c.moon.y.toFixed(2)}vh`);
  set("--moon-o", c.moon.o.toFixed(3));
  set("--sk-glow", c.glow.col);
  set("--sk-glow-a", c.glow.a.toFixed(3));
  set("--glow-x", pct(c.glow.x));
  set("--glow-y", `${c.glow.y.toFixed(2)}vh`);
  document.querySelector("#sky .sky-moon .lit")?.setAttribute("d", moonPath(c.moon.p));
  return c;
}

let on = false;
/** From the look: switches the sky on and paints it, or takes its variables away. */
export function syncSky(design: string) {
  on = design === "sky";
  if (on) {
    starField();
    paint();
    return;
  }
  const body = document.body;
  if (!body.style.getPropertyValue("--sk-top")) return;
  const names = Array.from({ length: body.style.length }, (_, i) => body.style.item(i));
  for (const k of names) if (/^--(sk|sun|moon|glow)-/.test(k)) body.style.removeProperty(k);
}

/* ---------- A new phase: checked every minute, faded softly ---------- */
function tick() {
  if (lapse !== null || !on) return;
  paint();
  const ph = skyState(Date.now(), place).ph;
  if (ph === shownPhase) return;
  const active = document.activeElement;
  if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
  const go = () => {
    shownPhase = ph;
    emit();
  };
  const root = document.documentElement;
  if (
    "startViewTransition" in document &&
    !root.dataset.motion &&
    document.visibilityState === "visible"
  ) {
    root.classList.add("sky-fade");
    document
      .startViewTransition(go)
      .finished.finally(() => root.classList.remove("sky-fade"))
      .catch(() => {});
  } else go();
}
setInterval(tick, 60_000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") tick();
});

const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" });

/* ---------- Time-lapse: a whole day in 12 seconds, every phase as long ---------- */
const lapseListeners = new Set<() => void>();
const lapseClock = {
  get: () => lapse,
  subscribe: (listener: () => void) => {
    lapseListeners.add(listener);
    return () => void lapseListeners.delete(listener);
  },
};
const lapseTick = () => {
  for (const listener of lapseListeners) listener();
};
function timelapse() {
  if (lapse !== null || !on) return;
  const root = document.documentElement;
  const t0 = Date.now();
  const p0 = performance.now();
  const dur = 12_000;
  const segs: ReturnType<typeof skyState>[] = [];
  for (let i = 0, at = t0; i < 5; i++) {
    const st = skyState(at, place);
    segs.push(st);
    at = st.b;
  }
  const P0 = segs[0]?.pos ?? 0;
  const base = Math.floor(P0);
  lapse = t0;
  root.classList.add("sky-lapse");
  const frame = () => {
    const k = Math.min(1, (performance.now() - p0) / dur);
    const P = P0 + 4 * k;
    const sg = segs[Math.min(4, Math.floor(P) - base)];
    const f = P - Math.floor(P);
    lapse = k >= 1 || !sg ? t0 + DAY : sg.a + f * (sg.b - sg.a);
    paint(lapse);
    const ph = skyState(lapse, place).ph;
    if (ph !== shownPhase) {
      shownPhase = ph;
      emit();
    }
    lapseTick();
    if (k < 1 && on && document.visibilityState === "visible") requestAnimationFrame(frame);
    else {
      lapse = null;
      root.classList.remove("sky-lapse");
      shownPhase = skyState(Date.now(), place).ph;
      paint();
      emit();
      lapseTick();
    }
  };
  requestAnimationFrame(frame);
}

/* ---------- Darstellung: time of day instead of light and dark ---------- */
export const skySettingsSub = () =>
  t("sky.sub", { place: place.name ? t("sky.subPlace", { name: place.name }) : t("sky.subTimes") });

/** The day's colour band with now, the phases and when they start, sun and moon, the time-lapse. */
export function SkySettings() {
  useSkyPhase();
  const minute = useMinute();
  const lapsed = useSyncExternalStore(lapseClock.subscribe, lapseClock.get);
  const at = lapsed ?? minute;
  const today = skyState(minute, place);
  const s = today.s;
  const ph = skyState(at, place).ph;
  const mi = moonInfo(minute);
  return (
    <div className="sky-set">
      <div
        className="sky-strip"
        style={{ background: `linear-gradient(90deg, ${stripStops(today.d0, place).join(", ")})` }}
      >
        <i className="sky-now" style={{ left: pct(((at - dayStart(at)) / DAY) * 100) }} />
      </div>
      <div className="sky-hours">
        <span>0</span>
        <span>6</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
      <div className="sky-phs">
        {skyPhases.map((p) => (
          <div key={p} className={`sky-ph ${p === ph ? "on" : ""}`} data-ph={p}>
            <i />
            <b>{t(`sky.phase.${p}`)}</b>
            <span>{t("sky.from", { time: clock(s[p]) })}</span>
          </div>
        ))}
      </div>
      <div className="sky-meta">
        <span>
          <Icon name="sunrise" />
          {clock(s.rise)}
        </span>
        <span>
          <Icon name="sunset" />
          {clock(s.set)}
        </span>
        <span>
          <Icon name="moon" />
          {`${t(`sky.moon.${mi.name}`)} · ${mi.pct} %`}
        </span>
      </div>
      <button className="btn btn-secondary btn-sm" data-act="skyLapse" onClick={timelapse}>
        {lapsed === null ? (
          <>
            <Icon name="play" />
            {` ${t("sky.lapse")}`}
          </>
        ) : (
          <>
            <Icon name={phaseTheme[ph] === "dark" ? "moon" : "sun"} />
            {` ${clock(lapsed)} · ${t(`sky.phase.${ph}`)}`}
          </>
        )}
      </button>
    </div>
  );
}

/** The start page's line under the date: the next sunrise or sunset. */
export function SkyStartLine() {
  const at = useMinute();
  const d0 = dayStart(at);
  const s = schedule(d0, place);
  const [icon, label, ms] =
    at < s.rise
      ? (["sunrise", t("sky.rise"), s.rise] as const)
      : at < s.set
        ? (["sunset", t("sky.set"), s.set] as const)
        : ([
            "sunrise",
            t("sky.riseTomorrow"),
            schedule(dayStart(d0 + 36 * 36e5), place).rise,
          ] as const);
  return (
    <div className="sky-next">
      <Icon name={icon} />
      <span>{`${label} ${clock(ms)}`}</span>
    </div>
  );
}

/* ---------- Share image: the same sky on the canvas ---------- */
const hills = {
  far: "M0 300V170C60 160 110 120 170 112S260 140 320 128 420 70 500 78 600 132 680 126 780 88 860 96 980 140 1050 130 1150 104 1200 112V300Z",
  near: "M0 300V226C80 214 150 196 240 200S400 236 500 228 650 190 760 194 900 230 1000 222 1130 196 1200 204V300Z",
};
const withAlpha = (hex: string, a: number) => {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const fillPath = (x: CanvasRenderingContext2D, d: string) =>
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- a canvas, not an array
  x.fill(new Path2D(d));
/** Sun and moon keep clear of the score ring in the middle of the image. */
const side = (px: number, py: number) =>
  py > 18 && py < 52 && px > 28 && px < 72 ? (px < 50 ? 16 : 84) : px;
export function drawSky(x: CanvasRenderingContext2D, W: number, H: number) {
  const c = skyAt(now(), place);
  const g = x.createLinearGradient(0, 0, 0, H);
  for (const [o, k] of [
    [0, "top"],
    [0.36, "up"],
    [0.7, "low"],
    [1, "hor"],
  ] as const)
    g.addColorStop(o, c.sky[k]);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  const gx = (side(c.glow.x, c.glow.y) / 100) * W;
  const gy = (c.glow.y / 100) * H;
  const gr = x.createRadialGradient(gx, gy, 0, gx, gy, H * 0.6);
  gr.addColorStop(0, withAlpha(c.glow.col, c.glow.a));
  gr.addColorStop(1, withAlpha(c.glow.col, 0));
  x.fillStyle = gr;
  x.fillRect(0, 0, W, H);
  if (c.sky.stars > 0.05) {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 104; i++) {
      const sx = rnd() * W;
      const sy = rnd() * H * 0.7;
      const a = (0.55 + rnd() * 0.45) * c.sky.stars;
      x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      x.beginPath();
      x.arc(sx, sy, i < 62 ? 1.8 : i < 92 ? 2.6 : 3.6, 0, Math.PI * 2);
      x.fill();
    }
  }
  if (c.sun.o) {
    const sx = (side(c.sun.x, c.sun.y) / 100) * W;
    const sy = (c.sun.y / 100) * H;
    const sg = x.createRadialGradient(sx, sy, 0, sx, sy, 150);
    sg.addColorStop(0, "#ffffff");
    sg.addColorStop(0.2, c.sun.col);
    sg.addColorStop(0.36, withAlpha(c.sun.col, 0.5));
    sg.addColorStop(1, withAlpha(c.sun.col, 0));
    x.fillStyle = sg;
    x.fillRect(sx - 150, sy - 150, 300, 300);
  } else if (c.moon.o) {
    const mx = (side(c.moon.x, c.moon.y) / 100) * W;
    const my = (c.moon.y / 100) * H;
    x.save();
    x.translate(mx, my);
    x.scale(2.6, 2.6);
    x.fillStyle = `rgba(200,212,240,${(0.12 * c.moon.o).toFixed(3)})`;
    x.beginPath();
    x.arc(0, 0, 18, 0, Math.PI * 2);
    x.fill();
    x.shadowColor = "rgba(220,230,255,.6)";
    x.shadowBlur = 16;
    x.fillStyle = withAlpha("#eef2fb", c.moon.o);
    fillPath(x, moonPath(c.moon.p));
    x.restore();
  }
  x.save();
  x.translate(0, H * 0.8);
  x.scale(W / 1200, (H * 0.2) / 300);
  x.fillStyle = c.sky.far;
  fillPath(x, hills.far);
  x.fillStyle = c.sky.near;
  fillPath(x, hills.near);
  x.restore();
}
