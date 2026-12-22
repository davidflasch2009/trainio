import type { Brushes, Lamp } from "./brushes.ts";
import type { Film, P } from "./scene.ts";
import { dim, pulse, ramp, rand, wobble, type RGB } from "./ease.ts";
import type { Body } from "./fighters.ts";
import { add, cross, lerp, mul, size as lengthOf, sub, unit, type V } from "./vec.ts";

export const white: RGB = [4, 3.8, 3.4];
export const cyan: RGB = [0.22, 1.7, 3.6];
export const crimson: RGB = [3.6, 0.22, 0.5];
export const gold: RGB = [3.8, 1.9, 0.3];
export const ember: RGB = [3, 0.5, 0.06];
export const violet: RGB = [1.1, 0.25, 2.8];
type Flames = readonly [heart: RGB, hot: RGB, cool: RGB, rim: RGB];
export const fire: Flames = [
  [4, 2.6, 0.9],
  [2.4, 0.66, 0.03],
  [1.7, 0.19, 0.01],
  [0.5, 0.015, 0.01],
];
export const frost: Flames = [
  [3, 3.4, 4],
  [0.25, 1.6, 3],
  [0.05, 0.36, 2],
  [0.12, 0.01, 0.6],
];

/** A blow: when and where it lands, which way it goes and how hard it is. */
export type Hit = { at: number; where: V; way: V; tint: RGB; force: number };

/** Smooth trembling: sideways, up and turned. */
export const rumble = (t: number, much: number): V => [
  wobble(t * 19, 3) * much,
  wobble(t * 19, 50) * much,
  wobble(t * 14, 90) * much * 0.4,
];
/** 2 directions across `way`. */
const across = (way: V) => {
  const side = unit(cross(way, Math.abs(way[1]) > 0.95 ? [1, 0, 0] : [0.05, 1, 0.1]));
  return [side, cross(side, way)] as const;
};
const around = (way: V, a: number, r: number): V => {
  const [side, top] = across(way);
  return add(mul(side, Math.cos(a) * r), mul(top, Math.sin(a) * r));
};

/** A tail leaves the body it belongs to free. */
const free = (k: number) => Math.min(1, k * 5) ** 2;

/** What fights are made of besides the fighters, put together from the brushes. */
export function createEffects(b: Brushes) {
  /** Fist on flesh: a flash with rays, sparks along the blow and all around, a wall of air. */
  const impact = (t: number, { at, where, way, tint, force }: Hit, seed: number) => {
    const age = t - at;
    if (age < 0 || age > 1.3) return;
    const flare = Math.exp(-age * 15);
    b.sparks(Math.round(300 * force), {
      uFrom: where,
      uAge: age,
      uSeed: seed,
      uWay: mul(way, 0.9),
      uHot: white,
      uCool: tint,
      uSpeed: 13 * force,
      uDrag: 5,
      uLife: 0.55,
      uSize: 0.013,
    });
    b.sparks(Math.round(220 * force), {
      uFrom: where,
      uAge: age,
      uSeed: seed + 1,
      uHot: gold,
      uCool: ember,
      uSpeed: 7 * force,
      uDrag: 2.4,
      uFall: 1.6,
      uLife: 1.2,
      uSize: 0.009,
    });
    if (age < 0.6 && force > 0.5) {
      b.orb(where, 0.12 + 1.5 * force * (1 - Math.exp(-age * 9)), {
        uKind: 1,
        uHot: dim(white, 0.7),
        uCool: tint,
        uPower: Math.exp(-age * 16),
      });
      b.ring(where, way, 0.1 + 2.7 * force * (1 - Math.exp(-age * 6)), {
        uHot: white,
        uCool: tint,
        uWide: 0.36,
        uPower: Math.exp(-age * 9),
      });
    }
    if (flare > 0.03) {
      b.orb(where, 0.13 * force * (0.4 + flare), {
        uKind: 0,
        uHot: white,
        uCool: tint,
        uDeep: dim(tint, 0.5),
        uPower: flare,
      });
      for (let i = 0; i < 9; i++) {
        const far = (0.5 + rand(seed + i * 3) * 1.5) * force * (1 - 0.5 * flare);
        const dir = add(
          around(way, rand(seed + i) * 6.28, far),
          mul(way, (rand(seed + i * 5) - 0.4) * 0.8 * far),
        );
        b.line(
          [0.06, 0.45, 1].map((k) => add(where, mul(dir, k))),
          (k) => 0.05 * force * flare * (1 - k) * (0.3 + k * 1.8),
          i % 3 ? tint : white,
        );
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = rand(seed + i * 13) * 6.28;
      const to: V = [Math.cos(a) * 1.2, Math.sin(a) * 1.2, rand(seed + i) - 0.5];
      b.bolt(
        where,
        add(where, mul(to, force)),
        (age - i * 0.02) / 0.2,
        seed + i * 7,
        0.022 * force,
        i % 2 ? white : tint,
      );
    }
  };

  /** All that several blows do to the picture. */
  const exchange = (hits: readonly Hit[]) => ({
    show: (t: number) => {
      for (const [i, hit] of hits.entries()) impact(t, hit, i * 40 + 3);
    },
    lamps: (t: number): Lamp[] =>
      hits
        .filter(({ at }) => at <= t && t < at + 0.7)
        .map(({ at, where, tint, force }) => ({
          at: where,
          reach: 1.6 * force,
          tint: dim(tint, 2.2 * force * pulse(t, at, 0.42)),
        })),
    jolt: (t: number, much = 0.085) =>
      rumble(
        t,
        hits.reduce(
          (sum, { at, force }) => sum + (t < at ? 0 : force * Math.exp(-(t - at) * 7)),
          0,
        ) * much,
      ),
    film: (t: number, seen: (p: V) => P): Partial<Film> => {
      const hit = hits.findLast(({ at }) => at <= t);
      if (!hit) return {};
      const { force } = hit;
      const age = t - hit.at;
      // The eye soon turns back to the middle of the picture.
      const calm = 1 - ramp(age, 0.06, 0.3);
      const [x, y] = seen(hit.where);
      const center: P = [
        Math.max(-1.4, Math.min(1.4, x)) * calm,
        Math.max(-1.4, Math.min(1.4, y)) * calm,
      ];
      return {
        center,
        blur: 0.1 * force * Math.exp(-age * 16),
        split: 0.004 + 0.03 * force * Math.exp(-age * 11),
        lines: 0.55 * force * Math.exp(-age * 7),
        rings: [
          [...center, 2.6 * (1 - Math.exp(-age * 4)), force * Math.max(0, 1 - age / 0.5) ** 2],
        ],
      };
    },
  });

  /** The light a fast hand or foot leaves in the air. */
  const streak = (body: (t: number) => Body, bone: number, t: number, wide: number, tint: RGB) => {
    const way = Array.from(
      { length: 5 },
      (_, i): V => body(t - 0.032 + i * 0.008).frames[bone]?.o ?? [0, 0, 0],
    );
    const [from, to] = [way[0], way[4]];
    if (!from || !to) return;
    const fast = Math.min(1, Math.max(0, lengthOf(sub(to, from)) / 0.29 - 0.25));
    if (fast > 0) b.line(way, () => wide * (0.5 + fast * 0.5), dim(tint, fast), 0.2);
  };
  /** The tail of a comet: where `at` was during the last `long` seconds. */
  const tail = (t: number, at: (t: number) => V, long: number, wide: number, tint: RGB) => {
    const way = Array.from({ length: 16 }, (_, i) => at(t - (i / 15) * long));
    b.line(way, (k) => wide * 2.2 * (1 - k) ** 0.7 * free(k), dim(tint, 0.3), 0, 0.7);
    b.line(way, (k) => wide * (1 - k) * free(k), tint, 1, 0.5);
  };

  /** A stream of raw energy with lightning wound around it. */
  const beam = (t: number, from: V, to: V, wide: number, tint: RGB) => {
    const long = lengthOf(sub(to, from));
    const way = unit(sub(to, from));
    const path = (n: number, off: (k: number) => V = () => [0, 0, 0]) =>
      Array.from({ length: n }, (_, i) => add(lerp(from, to, i / (n - 1)), off(i / (n - 1))));
    /** It is narrow where it starts. */
    const open = (k: number) => 0.45 + 0.55 * Math.min(1, (k * long) / (wide * 7));
    b.line(
      path(20),
      (k) => wide * open(k) * (2.1 + 0.5 * wobble(t * 9 - k * 9, 3)),
      dim(tint, 0.35),
      0,
      0.9,
    );
    b.line(
      path(20),
      (k) => wide * open(k) * (1 + 0.22 * wobble(t * 15 - k * 14, 40)),
      tint,
      1,
      0.8,
    );
    for (let s = 0; s < 3; s++)
      b.line(
        path(34, (k) =>
          around(
            way,
            k * (long / wide) * 0.55 - t * 24 + s * 2.1,
            wide * (1.25 + 0.4 * wobble(k * 30 - t * 12, s * 9)),
          ),
        ),
        () => wide * 0.07,
        s ? tint : white,
      );
  };

  /** Lightning that strikes again and again; `ends` tells from where to where, by its number. */
  const crackle = (
    t: number,
    count: number,
    every: number,
    ends: (seed: number) => readonly [V, V],
    width: number,
    tint: RGB,
    wild = 0.3,
  ) => {
    for (let i = 0; i < count; i++) {
      const x = t / every + i / count + rand(i) * 0.3;
      const n = Math.floor(x);
      const seed = n * 17 + i * 131;
      const [from, to] = ends(seed);
      b.bolt(from, to, x - n, seed, width, i % 3 ? tint : white, wild);
    }
  };

  /** A ball of fire that tears everything apart, `wide` at its end. */
  const blast = (t: number, at: number, where: V, wide: number, flames: Flames, long = 1.15) => {
    const age = t - at;
    if (age <= 0 || age > 2.6) return;
    const [uHot, , uCool, rim] = flames;
    b.smoke(44, {
      uMode: 4,
      uFrom: where,
      uTo: [wide * 0.8, wide * 0.8, wide * 0.8],
      uAge: age,
      uSeed: at * 100,
      uSpeed: 5,
      uSize: wide * 0.36,
      uLift: wide * 0.12,
      uLife: long * 1.5,
      uFire: 1,
      uFlames: flames.flat(),
      uLit: dim(rim, 0.2),
      uShade: dim(rim, 0.04),
    });
    if (age < 0.9)
      b.orb(where, wide * 1.9 * (1 - Math.exp(-age * 6)), {
        uKind: 1,
        uHot: white,
        uCool,
        uPower: Math.exp(-age * 5),
      });
    // Burning pieces fly out of it on arcs and leave their fire behind them.
    if (age < 1.1)
      for (let i = 0; i < 12; i++) {
        const [a, up, far] = [rand(at + i * 3) * 6.28, rand(at + i * 5), rand(at + i * 7)];
        const way = unit([Math.cos(a), up * 1.7 - 0.5, Math.sin(a)]);
        const fly = (s: number): V =>
          add(where, [
            way[0] * wide * (1.1 + far) * (1 - Math.exp(-s * 3)),
            way[1] * wide * (1.1 + far) * (1 - Math.exp(-s * 3)) - wide * 0.55 * s * s,
            way[2] * wide * (1.1 + far) * (1 - Math.exp(-s * 3)),
          ]);
        const left = 1 - age / (0.6 + 0.5 * far);
        if (left > 0)
          b.line(
            Array.from({ length: 9 }, (_, j) => fly(Math.max(0, age - j * 0.022))),
            (k) => wide * 0.05 * (1 - k) * left,
            uCool,
            1,
            0.4,
          );
      }
    b.sparks(520, {
      uFrom: where,
      uAge: age,
      uSeed: at * 100,
      uHot,
      uCool,
      uSpeed: wide * 6,
      uDrag: 3.2,
      uFall: wide * 0.6,
      uLife: 1.6,
      uSize: wide * 0.012,
    });
  };

  return { impact, exchange, streak, tail, beam, crackle, blast };
}
