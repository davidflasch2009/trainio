import type { Settings } from "@trainio/core/settings";
import { useEffect } from "react";

const isIOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const stop = (event: Event) => event.stopPropagation();

/** iPhone web apps cannot vibrate; since iOS 18 toggling a hidden switch taps once, right after a touch. */
function iosTap() {
  const label = document.createElement("label");
  const input = document.createElement("input");
  label.setAttribute("aria-hidden", "true");
  label.style.display = "none";
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  for (const type of ["click", "change", "input"]) label.addEventListener(type, stop);
  label.append(input);
  document.head.append(label);
  label.click();
  label.remove();
}

export function vibrate(settings: Settings, pattern: number | number[]) {
  if (!settings.haptics) return;
  if ("vibrate" in navigator) navigator.vibrate(pattern);
  else if (isIOS) iosTap();
}

let audio: AudioContext | null = null;
const unlockAudio = () => {
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
  return audio;
};
document.addEventListener("touchend", unlockAudio, { once: true, passive: true });
document.addEventListener("click", unlockAudio, { once: true });

/** Synthetic rest sounds, no files. */
export function playSound(settings: Settings, kind: Settings["restSound"] | "warn") {
  if (!settings.sound) return;
  const ctx = unlockAudio();
  const tone = (freq: number, delay: number, length: number, volume = 0.3) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = ctx.currentTime + delay;
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length + 0.03);
  };
  if (kind === "double") {
    tone(988, 0, 0.14);
    tone(988, 0.2, 0.14);
  } else if (kind === "gong") {
    tone(196, 0, 1.6, 0.35);
    tone(392, 0, 1.2, 0.12);
    tone(588, 0, 0.8, 0.06);
  } else if (kind === "bell") {
    tone(1318, 0, 1.0, 0.25);
    tone(2637, 0, 0.6, 0.08);
    tone(1976, 0.02, 0.8, 0.06);
  } else if (kind === "warn") tone(1046, 0, 0.12, 0.16);
  else for (const [i, delay] of [0, 0.2, 0.4].entries()) tone(i === 2 ? 1320 : 880, delay, 0.17);
}

/** Keeps the screen on while `on`, and again after the page becomes visible. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return undefined;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const request = async () => {
      if (lock || document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (gone) void next.release();
        else {
          lock = next;
          next.addEventListener("release", () => (lock = null));
        }
      } catch {}
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [on]);
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A burst of confetti on a canvas over the page; black and white in the monochrome designs. */
export function confetti(
  settings: Settings,
  { x, y, colors }: { x?: number; y?: number; colors?: readonly string[] } = {},
) {
  if (reducedMotion() || !settings.confetti || settings.motion === "off") return;
  const canvas = document.createElement("canvas");
  canvas.className = "confetti";
  document.body.append(canvas);
  const ratio = devicePixelRatio || 1;
  const w = innerWidth;
  const h = innerHeight;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.remove();
  ctx.scale(ratio, ratio);
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  const palette =
    colors ??
    (settings.design === "fokus" || settings.design === "schlicht"
      ? ["#ffffff", "#000000", "#8e8e8e", "#d6d6d6", "#4a4a4a"]
      : [accent, "#ffffff", "#ffb020", "#5aa9ff", "#ff6fae"]);
  const parts = Array.from({ length: 130 }, () => ({
    x: (x ?? w / 2) + (Math.random() - 0.5) * 60,
    y: y ?? h * 0.32,
    vx: (Math.random() - 0.5) * 15,
    vy: -Math.random() * 13 - 4,
    size: Math.random() * 6 + 4,
    turn: Math.random() * 6,
    spin: (Math.random() - 0.5) * 0.35,
    color: palette[Math.floor(Math.random() * palette.length)] ?? "#ffffff",
  }));
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(32, now - last) / 16;
    last = now;
    ctx.clearRect(0, 0, w, h);
    let alive = 0;
    for (const p of parts) {
      p.vy += 0.33 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.99;
      p.turn += p.spin * dt;
      if (p.y < h + 20) alive++;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.turn);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (alive && canvas.isConnected) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
  setTimeout(() => canvas.remove(), 6000);
}
