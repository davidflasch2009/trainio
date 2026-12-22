/** On the stage the shorter side of the screen reaches from -1 to 1. */
export type P = readonly [x: number, y: number];
export type RGB = readonly [r: number, g: number, b: number];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ramp = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const rand = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const wobble = (t: number, seed: number) => {
  const i = Math.floor(t);
  return mix(rand(i + seed), rand(i + 1 + seed), smooth(t - i)) * 2 - 1;
};
