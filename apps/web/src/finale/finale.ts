import type { Settings } from "@trainio/core/settings";
import { unlockAudio, vibrate } from "../feedback.ts";
import { beats } from "./beats.ts";
import { ramp, wobble } from "./ease.ts";
import { createScore } from "./sound.ts";
import { createStage } from "./stage.ts";

let stage: ReturnType<typeof build> | null = null;
let lost = () => false;
let pace = 1;
let running: { covered: Promise<void>; reveal: Promise<void> } | null = null;

async function build() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  lost = () => gl.isContextLost();
  const { work, resize, render } = createStage(gl);
  let done = false;
  let fence: WebGLSync | null = null;
  const step = async (): Promise<void> => {
    await new Promise(requestAnimationFrame);
    // Whatever the card has not painted yet would hold up the show.
    if (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) return step();
    gl.deleteSync(fence);
    if (done) return undefined;
    for (let i = 0; i < pace && !done; i++) done = work.next().done === true;
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return step();
  };
  await step();
  return { canvas, resize, render };
}

/** Compiles the shaders and paints the figures ahead of time: a little per frame, so that the page
 *  stays smooth, or fast when somebody waits. */
export function prepare(waiting = false) {
  if (waiting) pace = 12;
  if (!stage || lost())
    stage = build().catch((error: unknown) => {
      if (!lost()) console.error("[Trainio]", error);
      return null;
    });
  return stage;
}

/** Pixels per CSS pixel: sharp on a phone, bounded on a large screen. */
const density = () => Math.min(devicePixelRatio, 2, Math.sqrt(1.3e6 / (innerWidth * innerHeight)));

const buzz = [
  [beats.strike, 80],
  [beats.boom, 200],
  ...beats.hits.map((at) => [at, 70] as const),
  ...Array.from({ length: 6 }, (_, i) => [beats.barrage + i * 0.08, 40] as const),
  ...Array.from({ length: 11 }, (_, i) => [beats.power + i * 0.12, 30 + i * 7] as const),
  [beats.shock, 40],
  [beats.smash, 260],
  [beats.shatter, 60],
] as const;
const buzzFrom = (from: number) =>
  buzz
    .filter(([at]) => at >= from)
    .flatMap(([at, length], i, all) => {
      const before = all[i - 1];
      const silence = (at - (before ? before[0] : from)) * 1000 - (before ? before[1] : 0);
      return [Math.max(0, Math.round(silence)), length];
    });

/** The app takes the blow like a page of a manga: ink on white paper, then lines of light on black,
 *  which the button at `x`, `y` swallows. */
function hit(app: HTMLElement, t: number, x: number, y: number) {
  const since = t - beats.strike;
  if (since < 0) return;
  const page = since < 0.055;
  const dark = document.documentElement.dataset.theme === "dark";
  const jolt = Math.exp(-since * 9);
  const fall = ramp(t, 0.2, beats.dark) ** 2;
  const shaken = [3, 50].map((seed) => `${wobble(t * 27, seed) * jolt * 34}px`).join(", ");
  app.style.cssText = `position: fixed; inset: 0; background: var(--bg); box-shadow: 0 0 0 100vmax var(--bg);
    transform-origin: ${x}px ${y}px;
    transform: translate(${shaken}) rotate(${wobble(t * 19, 90) * jolt * 0.09 - fall * 1.6}rad) scale(${(1 - jolt * 0.1) * (1 - fall * 0.95)});
    filter: grayscale(1) brightness(2.2) invert(${Number(page === dark)}) ${page ? "contrast(2.4)" : "contrast(1.5) sepia(1) hue-rotate(150deg) saturate(5)"};`;
}

/** A blow lands on `from` and the picture goes to pieces around it. `covered` is when nothing of
 *  the app shows any more, `reveal` just before the glass breaks and it shows again. A tap skips
 *  to the last blow. */
export async function play(from: Element, settings: Settings) {
  const app = document.getElementById("root");
  if (!app || app.inert) return running;
  // Nothing reacts any more, however long the last preparations take.
  app.inert = true;
  const audio = settings.sound ? unlockAudio() : null;
  const show = await prepare(true);
  if (!show) {
    app.inert = false;
    return null;
  }

  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const short = Math.min(innerWidth, innerHeight);
  const button = [(x * 2 - innerWidth) / short, (innerHeight - y * 2) / short] as const;
  let ratio = density();
  const fit = () => show.resize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio));
  fit();
  const veil = document.createElement("div");
  veil.className = "finale";
  veil.append(show.canvas);
  document.body.append(veil);
  const bars = document.createElement("meta");
  bars.name = "theme-color";
  document.head.prepend(bars);
  const usual = app.style.cssText;

  const marks: { at: number; done: () => void }[] = [];
  const mark = (at: number) => new Promise<void>((done) => marks.push({ at, done }));
  const pass = (t: number) => {
    if (t < beats.dark) hit(app, t, x, y);
    else app.style.cssText = usual;
    // The first one tints the bars around the page; the app takes it for its own whenever it saves.
    if (t < beats.shatter - 0.08) bars.content = "#000000";
    else {
      app.inert = false;
      bars.remove();
    }
    for (const m of marks) if (t >= m.at) m.done();
  };
  const current = { covered: mark(beats.dark), reveal: mark(beats.shatter - 0.08) };
  running = current;

  let band: { out: GainNode; score: ReturnType<typeof createScore> } | null = null;
  const mute = () => audio && band?.out.gain.setTargetAtTime(0, audio.currentTime, 0.02);
  const perform = (t: number) => {
    vibrate(settings, buzzFrom(t));
    mute();
    if (!audio) return;
    const out = audio.createGain();
    out.gain.value = 0.55;
    out.connect(audio.destination);
    band = { out, score: createScore(audio, out) };
  };

  perform(0);
  let start = performance.now();
  let last = start;
  let slow = 0;
  let frame = 0;
  const stop = () => {
    if (!running) return;
    running = null;
    if (performance.now() - start < beats.end * 1000) mute();
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", stop);
    removeEventListener("keydown", onKey, true);
    removeEventListener("resize", fit);
    veil.remove();
    show.resize(2, 2);
    pass(beats.end);
  };
  const skip = () => {
    const t = (performance.now() - start) / 1000;
    if (t < 0.6 || t > beats.smash - 0.1) return;
    start -= (beats.smash - t) * 1000;
    perform(beats.smash);
  };
  const onKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (!event.repeat) skip();
  };
  const draw = (now: number) => {
    const t = Math.max(0, now - start) / 1000;
    if (t >= beats.end || lost()) return stop();
    slow = now - last > 40 ? slow + 1 : 0;
    last = now;
    if (slow > 5 && ratio > 1) {
      ratio *= 0.75;
      slow = 0;
      fit();
    }
    // Sound that takes long to the ear, as over Bluetooth, sets out earlier.
    if (audio?.state === "running") band?.score(t + (audio.outputLatency || 0));
    try {
      show.render(t, button);
    } catch (error) {
      console.error("[Trainio]", error);
      return stop();
    }
    veil.classList.toggle("open", t >= beats.shatter);
    pass(t);
    frame = requestAnimationFrame(draw);
  };
  veil.addEventListener("pointerdown", skip);
  addEventListener("keydown", onKey, true);
  addEventListener("resize", fit);
  document.addEventListener("visibilitychange", stop);
  draw(start);
  return current;
}
