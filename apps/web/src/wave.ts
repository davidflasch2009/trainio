import type { Settings } from "@trainio/core/settings";
import { beats, motionOf, still, swing } from "@trainio/core/wave";
import { painter } from "@trainio/core/wave-light";
import { vibrate } from "./feedback.ts";

/** What gives way when the wave gets there. */
const loose = [
  ".wo-head",
  ".ex-card",
  ".set-row",
  ".card",
  ".list",
  ".set-line",
  ".list-item",
  ".btn",
  ".btn-icon",
  ".nav-btn",
  ".side-btn",
  ".rest-dock",
  ".more-title",
  ".section-head",
  ".modal",
  ".modal-head",
  ".modal-body > *",
].join();
const transformOf = (m: typeof still) =>
  `perspective(800px) translate(${m.x}px, ${m.y}px) rotateX(${m.turnX}deg) rotateY(${m.turnY}deg) rotate(${m.turn}deg) scale(${m.scale})`;

const boxOf = (el: Element) => {
  const { left: x, top: y, width: w, height: h } = el.getBoundingClientRect();
  return { x, y, w, h };
};

function build() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  const { programs, paint } = painter(gl);
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  // The first picture takes the card long, so it paints one ahead of time that nobody sees.
  const ready = (program: WebGLProgram) =>
    gl.getProgramParameter(program, parallel?.COMPLETION_STATUS_KHR ?? gl.LINK_STATUS);
  const warm = () => {
    if (programs.every(ready)) paint(0.2, { x: 0, y: 0, w: 1, h: 1 }, { w: 1, h: 1 }, 1);
    else setTimeout(warm, 100);
  };
  setTimeout(warm, 100);
  return { canvas, gl, paint };
}
let stage: ReturnType<typeof build> | undefined;
let running: { covered: Promise<void>; reveal: Promise<void> } | null = null;

/** Has the shaders compiled before they are needed. */
export function prepare() {
  if (!stage || stage.gl.isContextLost()) stage = build();
  return stage;
}

const hush = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};

/** Something strikes `from`, and a wave runs out from it over the whole app. `covered` and `reveal`
 *  are when it has died down. */
export async function play(from: Element, settings: Settings) {
  if (running) return running;
  const show = prepare();
  if (!show) return null;
  const { canvas, gl, paint } = show;
  const button = boxOf(from);
  const screen = { w: innerWidth, h: innerHeight };
  const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(1.6e6 / (screen.w * screen.h)));
  canvas.width = Math.round(screen.w * ratio);
  canvas.height = Math.round(screen.h * ratio);
  const parts = [...document.querySelectorAll(loose)].flatMap((el) => {
    const box = boxOf(el);
    if (!box.w || box.y > screen.h || box.y + box.h < 0) return [];
    const { transform } = getComputedStyle(el);
    const own = transform === "none" ? "" : transform;
    const inside = Boolean(el.parentElement?.closest(loose));
    return [{ el, own, ...motionOf(box, button, screen, inside) }];
  });
  for (const { el, own, at, pull, push } of parts) {
    const rest = own + transformOf(still);
    el.animate(
      { transform: [rest, own + transformOf(pull)] },
      { duration: beats.hit * 1000, easing: "ease-in" },
    );
    el.animate(
      { transform: [rest, own + transformOf(push)] },
      { delay: at * 1000, duration: swing.lasts * 1000, easing: `linear(${swing.steps.join()})` },
    );
  }
  // What the dialog darkened gets its light back from the wave.
  from
    .closest(".modal-wrap")
    ?.querySelector(".modal-backdrop")
    ?.animate(
      { opacity: [1, 0] },
      {
        delay: beats.hit * 1000,
        duration: (beats.gone - beats.hit) * 1000,
        fill: "forwards",
      },
    );
  const veil = document.createElement("div");
  veil.className = "finale";
  veil.append(canvas);
  document.body.append(veil);
  addEventListener("keydown", hush, true);
  vibrate(settings, [0, beats.hit * 1000, 110]);
  const duration = beats.end * 1000;
  const clock = veil.animate(null, { duration });
  const draw = () => {
    const t = Number(clock.currentTime ?? duration) / 1000;
    if (t < beats.end && !gl.isContextLost()) {
      paint(t, button, screen, ratio);
      requestAnimationFrame(draw);
    } else {
      veil.remove();
      canvas.width = canvas.height = 1;
    }
  };
  draw();
  // A timer, since nothing is painted while the page is hidden.
  const calm = new Promise<void>((done) => setTimeout(done, beats.calm * 1000)).then(() => {
    veil.classList.add("open");
    removeEventListener("keydown", hush, true);
    running = null;
  });
  running = { covered: calm, reveal: calm };
  return running;
}
