import { blend, bones, type Pose } from "./body.ts";
import type { Actor, Brushes, Light } from "./brushes.ts";
import { mix, ramp, track, type Key, type RGB } from "./ease.ts";
import { createEffects } from "./effects.ts";
import { embody, type Body, type Role } from "./fighters.ts";
import { hex } from "./looks.ts";
import { add, camera, lerp, mul, posed, size, sub, unit, type Camera, type V } from "./vec.ts";

/** On the picture the shorter side reaches from -1 to 1. */
export type P = readonly [x: number, y: number];
/** What the film makes of the painted scene. */
export type Film = {
  center: P;
  /** Waves that bend the picture: middle, radius, strength. */
  rings: readonly (readonly [x: number, y: number, radius: number, strength: number])[];
  blur: number;
  split: number;
  glow: number;
  flash: RGB;
  lines: number;
  lineTint: RGB;
  /** 1 leaves 2 tones, like a page of a manga. */
  ink: number;
  inkAt: number;
  paper: RGB;
  dark: RGB;
  /** 1 is a black screen. */
  night: number;
  /** How clearly cracks around the button show. */
  crack: number;
};
export type Shot = {
  /** The app still shows behind it. */
  over?: boolean;
  /** Nothing glows in the air. */
  still?: boolean;
  camera: (t: number) => Camera;
  light: (t: number) => Light;
  actors: (t: number) => readonly Actor[];
  /** Everything solid. */
  back: (t: number) => void;
  /** Everything made of light. */
  front: (t: number) => void;
  /** Light that the air carries away. */
  drift?: (t: number) => void;
  focus: (t: number) => V;
  rise?: (t: number) => V;
  fade?: number;
  film?: (t: number) => Partial<Film>;
};

/** Where the last blow hits the screen. */
export const screen: P = [0, -0.22];

export const none: V = [0, 0, 0];
export const posture = (keys: readonly Key<Pose>[]) => track(keys, blend);
export const path = (keys: readonly Key<V>[]) => track(keys, lerp);
export const number = (keys: readonly Key<number>[]) => track(keys, mix);
/** Remembers the last few answers: the same moment is asked for again and again. */
export const once = <T>(what: (t: number) => T) => {
  const known = new Map<number, T>();
  return (t: number) => {
    const old = known.get(t);
    if (old !== undefined) return old;
    if (known.size > 80) known.clear();
    const fresh = what(t);
    known.set(t, fresh);
    return fresh;
  };
};
/** After every blow time holds its breath and then hurries on to the next. */
export const breath =
  (blows: readonly number[], hold = 1.55) =>
  (t: number) => {
    const i = blows.findIndex((at) => at > t);
    const [from, to] = [blows[i - 1], blows[i]];
    if (from === undefined || to === undefined) return t;
    return from + (to - from) * ramp(t, from, to) ** hold;
  };
/** For the blink of an eye a blow leaves nothing but ink. */
export const stamped = (t: number, at: number) => t >= at && t < at + 0.055;
export const page: Partial<Film> = {
  ink: 1,
  inkAt: 0.4,
  lines: 0.9,
  glow: 0.05,
  split: 0,
  rings: [],
  flash: [0, 0, 0],
};
/** No one ever stands quite still. */
const alive = (p: Pose, t: number, much: number): Pose =>
  p.map((x, i) => (i < 54 ? x + Math.sin(t * (5 + (i % 7)) + i * 2.4) * 0.008 * much : x));

/** The angles that make a fighter look along `way`. */
export const facing = (way: V, roll = 0): V => {
  const [x, y, z] = unit(way);
  return [Math.atan2(x, z), -Math.asin(y), roll];
};
type Stand = { at: V; turn: V; pose: Pose };
export const fighter = (role: Role, stand: (t: number) => Stand, much = 1) => {
  const body = once((t): Body => {
    const { at, turn, pose } = stand(t);
    return embody(posed(at, turn), alive(pose, t, much));
  });
  const part = (t: number, bone: keyof typeof bones): V => body(t).frames[bones[bone]]?.o ?? none;
  return { role, body, part };
};

/** The evening above the clouds. */
export const dusk = {
  uTop: hex("#0d0b3a"),
  uLow: hex("#5a2183"),
  uHaze: hex("#ff7a3c"),
  uCloudLit: hex("#ff9a6a"),
  uCloudDark: hex("#34196b"),
};
export const evening: Light = {
  sun: unit([-0.75, 0.42, 0.5]),
  sunTint: [1.12, 1, 0.86],
  skyTint: [0.86, 0.8, 1.12],
  haze: dusk.uHaze,
  far: 200,
  lamps: [],
};
/** The night that gathers over the wasteland. */
export const storm = {
  uTop: hex("#07061f"),
  uLow: hex("#2b1452"),
  uHaze: hex("#b03a3c"),
  uCloudLit: hex("#8a3b6e"),
  uCloudDark: hex("#150c36"),
  uCover: 0.72,
  uRidge: 1,
};
export const night: Light = {
  sun: unit([-0.6, 0.35, 0.7]),
  sunTint: [0.86, 0.7, 0.82],
  skyTint: [0.62, 0.55, 1],
  haze: storm.uHaze,
  far: 170,
  lamps: [],
};
export const earth = { uLit: hex("#a8583f"), uShade: hex("#2c1640") };
export const stone = { uLit: hex("#93503f"), uShade: hex("#26133a") };
export const dust = { uLit: hex("#b97a63"), uShade: hex("#4a2a52") };

/** What every shot is made with. `button` is where the finger was, `half` how far the picture reaches. */
export function createScene(b: Brushes, button: P, half: P) {
  const [hx, hy] = half;
  const tall = hy > hx;
  const look = (eye: V, at: V, roll: number, lens: number, [x, y, turn]: V = none) => {
    const cam = camera(eye, at, roll + turn, lens, half);
    if (!x && !y) return cam;
    const far = size(sub(at, eye));
    const shifted = add(at, add(mul(cam.right, x * far), mul(cam.up, y * far)));
    return camera(eye, shifted, roll + turn, lens, half);
  };
  /** Where on the picture a place in the world is. */
  const seen = ({ matrix: m }: Camera, [x, y, z]: V): P => {
    const [a = 0, c = 0, d = 1] = [0, 1, 3].map(
      (row) =>
        (m[row] ?? 0) * x + (m[row + 4] ?? 0) * y + (m[row + 8] ?? 0) * z + (m[row + 12] ?? 0),
    );
    return [(a / Math.max(0.05, d)) * hx, (c / Math.max(0.05, d)) * hy];
  };
  /** From where the hero stands to where the rival hangs in the sky. A tall picture looks up steeply. */
  const climb = tall ? 1.05 : 0.5;
  const upward: V = [0, Math.sin(climb), Math.cos(climb)];
  /** How far below the middle whoever stands on the ground stands: a tall picture has room above. */
  const low = tall ? 1 : 0.2;
  return { b, fx: createEffects(b), button, half, tall, low, upward, look, seen };
}
export type Scene = ReturnType<typeof createScene>;
