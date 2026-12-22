export type RGB = readonly [r: number, g: number, b: number];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ramp = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const dim = ([r, g, b]: RGB, k: number): RGB => [r * k, g * k, b * k];
/** 1 at `at`, gone about `length` later. */
export const pulse = (t: number, at: number, length: number) =>
  t < at ? 0 : Math.exp((-(t - at) * 3) / length);
export const rand = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const wobble = (t: number, seed: number) => {
  const i = Math.floor(t);
  return mix(rand(i + seed), rand(i + 1 + seed), smooth(t - i)) * 2 - 1;
};

/** How to get from one key to the next. */
const eases = {
  line: (k: number) => k,
  both: smooth,
  /** Faster and faster until it hits. */
  in: (k: number) => k ** 3,
  hit: (k: number) => k ** 5,
  /** Fast at first, then it settles. */
  out: (k: number) => 1 - (1 - k) ** 3,
  rest: (k: number) => 1 - (1 - k) ** 6,
  /** Swings beyond and back. */
  back: (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2,
};
export type Key<T> = readonly [at: number, value: T, ease?: keyof typeof eases];
/** A value that moves from key to key; the ease is how it gets to its key. */
export const track =
  <T>(keys: readonly Key<T>[], between: (a: T, b: T, k: number) => T) =>
  (t: number): T => {
    const i = keys.findIndex(([at]) => at > t);
    const next = keys[i < 0 ? keys.length - 1 : i];
    const last = keys[i < 0 ? keys.length - 1 : Math.max(0, i - 1)];
    if (!next || !last) throw new Error("empty track");
    if (next === last) return next[1];
    return between(last[1], next[1], eases[next[2] ?? "both"](ramp(t, last[0], next[0])));
  };
