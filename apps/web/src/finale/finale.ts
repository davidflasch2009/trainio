import type { Settings } from "@trainio/core/settings";
import { unlockAudio, vibrate } from "../feedback.ts";
import { beats } from "./beats.ts";
import { ramp, wobble } from "./ease.ts";
import { createScore } from "./sound.ts";
import { createStage } from "./stage.ts";

let stage: ReturnType<typeof build> | null = null;
let lost = () => false;
/** For how many milliseconds of every picture the preparations may keep the page busy. */
let pace = 5;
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
  /** Until the card has painted everything it was told to. */
  const painted = async () => {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    await new Promise<void>((done) => {
      const look = () => {
        if (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) setTimeout(look);
        else done();
      };
      look();
    });
    gl.deleteSync(fence);
  };
  const step = async (): Promise<void> => {
    await new Promise(requestAnimationFrame);
    const until = performance.now() + pace;
    let next = work.next();
    while (!next.done && next.value !== "wait" && performance.now() < until) next = work.next();
    // Whatever the card has not painted yet would hold up the show.
    await painted();
    if (!next.done) return step();
  };
  await step();
  const [w, h] = [450, 975];
  resize(w, h);
  /** What a pixel costs where the most is going on. The card wakes up slowly: only its fastest
   *  picture tells what it can do. */
  const measure = async (left: number): Promise<number> => {
    if (!left) return Infinity;
    const from = performance.now();
    render(beats.boom + 0.4 + left / 60, [0, 0]);
    await painted();
    return Math.min((performance.now() - from) / (w * h), await measure(left - 1));
  };
  const effort = await measure(6);
  resize(2, 2);
  return { canvas, resize, render, effort };
}

/** Compiles the shaders and paints the figures ahead of time: a little per frame, so that the page
 *  stays smooth, or fast when somebody waits. */
export function prepare(waiting = false) {
  if (!stage || lost()) {
    pace = 5;
    stage = build().catch((error: unknown) => {
      if (!lost()) console.error("[Trainio]", error);
      return null;
    });
  }
  if (waiting) pace = 200;
  return stage;
}

const buzz = [
  [beats.strike, 80],
  [beats.boom, 200],
  ...beats.crossings.map((at) => [at, 70] as const),
  ...beats.blows.map((at) => [at, 45] as const),
  [beats.clash, 120],
  ...beats.flurry.map((at) => [at, 35] as const),
  [beats.kick, 120],
  ...beats.spires.map((at) => [at, 70] as const),
  [beats.slam, 260],
  ...beats.throbs.map((at) => [at, 40] as const),
  [beats.blaze, 380],
  ...beats.hits.map((at) => [at, 50] as const),
  [beats.launch, 160],
  ...Array.from({ length: 9 }, (_, i) => [beats.charge + i * 0.12, 20 + i * 8] as const),
  [beats.fire, 420],
  [beats.surge, 300],
  [beats.nova, 600],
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
  // Until the blow lands, what was pressed trembles with it.
  const tremble = from.animate(
    { translate: ["-1.5px 1px", "1.5px -1px"], filter: ["brightness(1)", "brightness(1.8)"] },
    { duration: 60, direction: "alternate", iterations: Infinity },
  );
  const show = await prepare(true);
  tremble.cancel();
  if (!show) {
    app.inert = false;
    return null;
  }

  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const short = Math.min(innerWidth, innerHeight);
  const button = [(x * 2 - innerWidth) / short, (innerHeight - y * 2) / short] as const;
  // Sharp on a phone, bounded on a large screen, and never more than 45 times a second allow.
  const space = innerWidth * innerHeight;
  const sharp = Math.min(devicePixelRatio, 2, Math.sqrt(1.3e6 / space));
  const least = sharp * 0.45;
  let ratio = Math.min(sharp, Math.max(least, Math.sqrt(22 / show.effort / space)));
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
  let took = 16;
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
    // A single hitch says nothing, but below 30 pictures a second it has to get coarser.
    took += (Math.min(60, now - last) - took) * 0.15;
    last = now;
    if (took > 34 && ratio > least) {
      ratio = Math.max(least, ratio * 0.8);
      took = 16;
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
