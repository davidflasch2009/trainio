import { beats } from "./beats.ts";
import type { Brushes, Values } from "./brushes.ts";
import type { Drawing } from "./drawings.ts";
import { mix, ramp, rand, smooth, wobble, type P, type RGB } from "./ease.ts";
import type { Figure } from "./figures.ts";

/** What the camera makes of the painted scene. */
export type Shot = {
  /** The middle of every blur. */
  center: P;
  blur: number;
  split: number;
  flash: number;
  glow: number;
  /** 1 leaves 2 tones, like a page of a manga: `paper` where it is brighter than `inkAt`. */
  ink: number;
  inkAt: number;
  paper: RGB;
  dark: RGB;
};
const plain: Omit<Shot, "center"> = {
  blur: 0,
  split: 0,
  flash: 0,
  glow: 0.22,
  ink: 0,
  inkAt: 0.5,
  paper: [1, 1, 1],
  dark: [0, 0, 0],
};

const black: RGB = [0, 0, 0];
const white: RGB = [4, 3.8, 3.4];
const cyan: RGB = [0.25, 1.9, 3.6];
const pink: RGB = [3.4, 0.35, 1.7];
const gold: RGB = [3.8, 1.9, 0.3];
const ember: RGB = [3, 0.45, 0.06];
const violet: RGB = [1.3, 0.25, 3];
/** The show runs smoothly, but what is drawn by hand changes 12 times a second. */
const drawing = (t: number) => Math.floor(t * 12);
const dim = ([r, g, b]: RGB, k: number): RGB => [r * k, g * k, b * k];

/** The cuts of the duel: who meets whom, how the picture is tilted and its paper. */
const cuts: readonly {
  left: Figure;
  right: Figure;
  tilt: number;
  back: RGB;
  burst: RGB;
  shade: RGB;
}[] = [
  {
    left: "dive",
    right: "guard",
    tilt: -0.5,
    back: [0.02, 0.42, 0.95],
    burst: [0.1, 1.2, 1.6],
    shade: [0.01, 0.1, 0.55],
  },
  {
    left: "shield",
    right: "kick",
    tilt: 0.38,
    back: [0.75, 0.03, 0.42],
    burst: [1.9, 0.5, 0.1],
    shade: [0.24, 0.01, 0.36],
  },
  {
    left: "dive",
    right: "counter",
    tilt: -0.95,
    back: [1.5, 0.36, 0.02],
    burst: [2.2, 1.3, 0.2],
    shade: [0.7, 0.05, 0.08],
  },
];
const cutLength = 0.19;
/** The width of a comet along its way: thin where it comes from, round in front. */
const comet = (k: number) => k * k * Math.sqrt(1 - ramp(k, 0.8, 1) ** 2);
/** Where the fighters fly apart between the cuts. */
const ways = [0.9, 2.6, 0.35, 2.1];

/** How much smaller a whole body is painted on a low screen. */
const fitting = (hy: number) => Math.min(1, 0.45 + hy * 0.27);

/** How far it is from `at` to the farthest corner. */
const reachOf = (at: P, [hx, hy]: P) => Math.hypot(Math.abs(at[0]) + hx, Math.abs(at[1]) + hy);

const middle: P = [0, 0.06];
/** Where the last blow hits the screen. */
export const screen: P = [0, -0.3];

const jolts: readonly (readonly [at: number, strength: number])[] = [
  [beats.strike, 0.07],
  [beats.boom, 0.11],
  ...beats.hits.map((at) => [at, 0.055] as const),
  [beats.blaze, 0.06],
  [beats.shock, 0.03],
  [beats.smash, 0.1],
];

/** How far the camera is thrown at `t`: sideways, up and turned. */
export function shake(t: number) {
  const during = (from: number, to: number, strength: number) =>
    t > from && t < to ? strength * (0.4 + 0.6 * ramp(t, from, to)) : 0;
  const jolt =
    jolts.reduce(
      (sum, [at, strength]) => sum + (t < at ? 0 : strength * Math.exp(-(t - at) * 6.5)),
      0,
    ) +
    during(beats.barrage, beats.power, 0.035) +
    during(beats.power, beats.stare, 0.03);
  return [
    wobble(t * 27, 3) * jolt,
    wobble(t * 27, 50) * jolt,
    wobble(t * 19, 90) * jolt * 0.7,
  ] as const;
}

/** The shock waves under way at `t`, 3 at most: middle, radius and strength each. */
export function rings(t: number, button: P) {
  const waves: readonly (readonly [at: number, from: P, strength: number])[] = [
    [beats.strike, button, 0.8],
    [beats.boom, button, 1],
    [beats.boom + 0.14, button, 0.6],
    ...beats.hits.map((at) => [at, middle, 0.55] as const),
    [beats.power + 0.1, middle, 0.5],
    [beats.blaze, middle, 0.9],
    [beats.burst, screen, 0.8],
  ];
  const list = waves
    .filter(([at]) => t >= at && t < at + 0.7)
    .slice(-3)
    .flatMap(([at, [x, y], strength]) => [
      x,
      y,
      3.4 * (1 - Math.exp(-(t - at) * 3)),
      strength * ramp(t, at + 0.03, at + 0.16) * (1 - (t - at) / 0.7) ** 2,
    ]);
  return new Float32Array([...list, ...Array.from({ length: 12 - list.length }, () => 0)]);
}

/** Paints the moment `t` with the brushes and tells how to film it. `half` is how far the screen
 *  reaches from its middle. */
export function createScenes(b: Brushes) {
  const letter = (name: Drawing, at: P, scale: number, t: number, seed: number, tint: RGB) => {
    const drawn = drawing(t) + seed * 7;
    b.cel(
      name,
      {
        at: [at[0] + (rand(drawn) - 0.5) * 0.025, at[1] + (rand(drawn + 3) - 0.5) * 0.025],
        scale: scale * (0.95 + rand(drawn + 5) * 0.1),
        angle: (rand(seed) - 0.5) * 0.5 + (rand(drawn + 9) - 0.5) * 0.1,
      },
      { uTint: tint },
    );
  };

  /** The hero comes from the roomiest corner and hits the button; the app is drawn into it. */
  const opening = (t: number, button: P, half: P): Partial<Shot> => {
    const [hx, hy] = half;
    const since = t - beats.strike;
    const side = button[0] > 0.1 ? -1 : 1;
    const above = button[1] > hy - 0.75 ? -1 : 1;
    const steep = Math.min(1.15, Math.atan2(hy - above * button[1], hx - side * button[0]));
    const off = (far: number): P => [
      button[0] + side * Math.cos(steep) * far,
      button[1] + above * Math.sin(steep) * far,
    ];
    const place = (far: number, scale: number) =>
      ({
        at: off(far),
        scale,
        angle: side * (above * steep + 0.45),
        flip: side === 1 ? -1 : 1,
      }) as const;
    if (since < 0) {
      const far = (-since / beats.strike) * 2.2;
      const streak = Array.from({ length: 20 }, (_, i) => off(far - 0.12 + 3 * (1 - i / 19)));
      b.line(streak, (k) => 0.62 * comet(k), dim(cyan, 0.4), 0);
      b.line(streak, (k) => 0.24 * comet(k), white);
      b.flush();
      for (let i = 4; i > 0; i--)
        b.actor("dive", place(far + i * 0.2, 1.3), { uGhost: 0.5 / i, uRimA: cyan });
      b.actor("dive", place(far, 1.3), { uEdge: 0.5 });
      return { split: 0.03 };
    }

    const page = since < 0.055;
    const close = ramp(t, 0.18, beats.dark);
    const level = ramp(t, 0.26, 0.9) * (1 - ramp(t, 0.95, beats.hush) ** 2);
    const reach = reachOf(button, half);
    b.world(0, button, {
      uTime: t,
      uSeed: Math.max(1.7, reach * 0.75),
      uIris: reach * 1.8 * (1 - close ** 1.6),
      uLevel: level,
      uSince: page ? 0.75 + since * 8 : 0.6 * (1 - ramp(since, 0.1, 0.18)),
      uShade: page ? black : white,
    });
    if (since < 0.34)
      b.cubes(60, since, button, 61, {
        uLit: black,
        uMid: black,
        uDark: black,
        uLine: white,
        uSpeed: 6,
        uSize: 0.06 * (1 - ramp(since, 0.16, 0.34)),
      });
    const gone = ramp(since, 0.12, 0.24);
    const spot = place(0, mix(1.3 + since, 0.3, gone ** 2));
    if (since < 0.11) {
      const chalk = { uDark: white, uMid: white, uRimA: white, uRimB: white, uLightA: spot.at };
      for (let i = 0; i < 8; i++) {
        const [x, y] = spot.at;
        const a = (i / 8) * Math.PI * 2;
        b.actor("dive", { ...spot, at: [x + Math.cos(a) * 0.03, y + Math.sin(a) * 0.03] }, chalk);
      }
      b.actor("dive", spot, { uDark: black, uMid: black, uRimB: black, uEdge: 0.72 });
    } else if (gone < 1) b.actor("dive", spot, { uRimB: pink, uMelt: gone });

    const drawn = drawing(t);
    for (let i = 0; i < 6; i++)
      b.bolt(
        button,
        (i / 6) * 6.28 + rand(drawn + i) * 1.2,
        mix(1.9, 0.7, close) + rand(i + drawn * 3),
        drawn * 7 + i * 31,
        0.028 * (1 - ramp(t, 0.82, 0.97)),
        i % 2 ? pink : cyan,
      );
    b.flush();
    b.sparks(520, since - 0.055, button, 1, {
      uHot: white,
      uCool: cyan,
      uSpeed: 8,
      uDrag: 4,
      uLife: 0.5,
      uSize: 0.01,
    });
    if (level > 0)
      b.sparks(280 * reach, t, button, 2, {
        uMode: 1,
        uHole: reach * 1.1,
        uHot: cyan,
        uCool: pink,
        uSpeed: 0.9 + t * 0.25,
        uSize: 0.006,
      });
    return {
      split: 0.05 * (1 - ramp(since, 0, 0.2)) + 0.02 * level,
      blur: 0.03 * level,
      ...(page ? { glow: 0 } : {}),
    };
  };

  /** Not a sound: only a line of light where the button was. */
  const hush = (t: number, button: P): Partial<Shot> => {
    const wide = 2.4 * (1 - ramp(t, beats.hush, beats.boom));
    b.line(
      [[button[0] - wide, button[1]], button, [button[0] + wide, button[1]]],
      (k) => 0.012 * (1 - Math.abs(k * 2 - 1)),
      white,
    );
    b.flush();
    return {};
  };

  const boom = (t: number, center: P, half: P): Partial<Shot> => {
    const since = t - beats.boom;
    b.world(1, center, { uTime: t, uSince: since, uLevel: reachOf(center, half) * 1.1 });
    b.cubes(110, since, center, 5, {
      uLit: [1.6, 0.5, 0.06],
      uMid: [0.22, 0.015, 0.2],
      uDark: [0.012, 0.004, 0.05],
      uLine: [3, 1.9, 0.7],
      uSpeed: 4.4,
      uSize: 0.05,
    });
    const drawn = drawing(t);
    for (let i = 0; i < 7; i++)
      b.bolt(
        center,
        (i / 7) * 6.28 + rand(drawn + i),
        2.4 + rand(i * 7 + drawn),
        drawn * 5 + i * 17,
        0.04 * (1 - ramp(since, 0.35, 0.7)),
        i % 2 ? cyan : white,
      );
    b.flush();
    b.sparks(2600, since, center, 3, { uHot: white, uCool: ember, uSpeed: 9, uLife: 1.3 });
    b.sparks(500, since - 0.08, center, 4, { uHot: cyan, uCool: violet, uSpeed: 6, uSize: 0.011 });
    return {
      blur: 0.34 * Math.exp(-since * 5),
      split: 0.07 * Math.exp(-since * 3),
      ...(since < 0.085
        ? { ink: 1, inkAt: 0.62 }
        : since < 0.16
          ? { ink: 1, inkAt: 0.7, paper: [0.02, 0, 0.05], dark: [1, 1, 1] }
          : {}),
    };
  };

  /** One blow of the duel, held for a moment. */
  const clash = (t: number, center: P, i: number): Partial<Shot> => {
    const cut = cuts[i];
    const since = t - (beats.hits[i] ?? 0);
    if (!cut) return {};
    const { left, right, tilt, back, burst, shade } = cut;
    b.world(3, center, {
      uTime: t,
      uSeed: i,
      uSince: since / cutLength,
      uBack: back,
      uBurst: burst,
      uShade: shade,
    });
    const push = 0.015 + since * 0.35 + Math.sin(since * 190) * 0.02 * Math.exp(-since * 16);
    for (const [who, side, rim] of [
      [right, 1, pink],
      [left, -1, cyan],
    ] as const)
      b.actor(
        who,
        {
          at: [center[0] + Math.cos(tilt) * push * side, center[1] + Math.sin(tilt) * push * side],
          scale: 1 + since * 0.3,
          angle: tilt,
          flip: side === 1 ? -1 : 1,
        },
        { uDark: [0.003, 0.001, 0.012], uMid: shade, uRimB: rim },
      );
    const drawn = drawing(t);
    for (let k = 0; k < 5; k++)
      b.bolt(
        center,
        rand(drawn * 3 + k) * 6.28,
        1.1 + rand(k + drawn),
        drawn + k * 11,
        0.026,
        k % 2 ? burst : white,
      );
    return { blur: 0.16 * Math.exp(-since * 20), split: 0.03 * Math.exp(-since * 8) };
  };

  /** Between 2 blows they are only light: too fast to see. */
  const flight = (t: number, center: P, next: number): Partial<Shot> => {
    const start = next ? (beats.hits[next - 1] ?? 0) + cutLength : beats.duel;
    const end = beats.hits[next] ?? beats.barrage;
    b.world(2, center, { uTime: t });
    for (const [s, tint] of [
      [1, cyan],
      [-1, pink],
    ] as const) {
      const at = (when: number): P => {
        const k = ramp(when, start, end);
        const out = Math.sin(Math.PI * k) ** 0.8 * 0.92 * s;
        const a = (ways[next] ?? 0) + k * 1.5;
        return [center[0] + Math.cos(a) * out, center[1] + Math.sin(a) * out * 1.3];
      };
      const trail = Array.from({ length: 26 }, (_, i) =>
        at(Math.max(start, t - 0.17 * (1 - i / 25))),
      );
      b.line(trail, (k) => 0.2 * comet(k), dim(tint, 0.25), 0);
      b.line(trail, (k) => 0.07 * comet(k), tint);
      b.flush();
      const here = at(t);
      const before = at(t - 0.01);
      const v: P = [here[0] - before[0], here[1] - before[1]];
      const flip = v[0] < 0 ? -1 : 1;
      b.actor(
        s === 1 ? "dive" : "counter",
        { at: here, scale: 0.34, flip, angle: Math.atan2(v[1] * flip, v[0] * flip) },
        { uRimA: tint, uRimB: white, uMelt: 0.4 },
      );
    }
    return { blur: 0.1 };
  };

  /** So many fists that nobody can count them. */
  const barrage = (t: number, center: P, [hx, hy]: P): Partial<Shot> => {
    const since = t - beats.barrage;
    b.world(3, center, {
      uTime: t,
      uSeed: 5,
      uSince: 0.8 - since * 1.2,
      uBack: [0.2, 0.05, 0.8],
      uBurst: [0.5, 1.6, 0.9],
      uShade: [0.05, 0.01, 0.3],
    });
    const drawn = drawing(t);
    for (let ago = 3; ago >= 0; ago--)
      for (let i = 0; i < 6; i++) {
        const seed = (drawn - ago) * 11 + i * 37;
        const side = i % 2 ? 1 : -1;
        const tip: P = [
          center[0] + (rand(seed) - 0.5) * 0.9 + side * 0.12,
          center[1] + (rand(seed + 1) - 0.5) * Math.min(2.6, hy * 1.7),
        ];
        const place = {
          at: tip,
          scale: 0.65 + rand(seed + 2) * 0.7,
          angle: (rand(seed + 3) - 0.5) * 0.8,
          flip: side === 1 ? -1 : 1,
        } as const;
        const rim = side === 1 ? pink : cyan;
        if (ago) b.actor("arm", place, { uGhost: 0.16 / ago, uFade: 0.5, uRimA: rim });
        else {
          b.cel("flash", {
            at: [tip[0] - side * 0.06, tip[1]],
            scale: 0.24 + rand(seed + 4) * 0.2,
            angle: rand(seed + 5) * 6,
          });
          b.actor("arm", place, { uFade: 0.35, uRimB: rim, uMid: [0.08, 0.04, 0.3] });
        }
      }
    b.sparks(500, since, center, 24, {
      uHot: white,
      uCool: gold,
      uSpeed: 8,
      uLife: 0.7,
      uHole: 0.2,
    });
    for (let i = 0; i < 5; i++)
      if (since > i * 0.07)
        letter(
          "do",
          [mix(-hx + 0.26, hx - 0.26, i / 4), (i % 2 ? -1 : 1) * (hy - 0.34 - rand(i) * 0.12)],
          0.26,
          t,
          i + 1,
          [1.1, 0.62, 0.05],
        );
    return { split: 0.005, blur: 0.02 };
  };

  const duel = (t: number, center: P, half: P): Partial<Shot> => {
    if (t >= beats.barrage) return barrage(t, center, half);
    const last = beats.hits.findLastIndex((at) => t >= at);
    const shot =
      last >= 0 && t < (beats.hits[last] ?? 0) + cutLength
        ? clash(t, center, last)
        : flight(t, center, last + 1);
    b.flush();
    b.sparks(420, t, center, 7, {
      uMode: 3,
      uHot: [0.6, 1, 2.4],
      uCool: violet,
      uSpeed: 1.3,
      uSize: 0.006,
    });
    for (const [i, at] of beats.hits.entries())
      b.sparks(520, t - at, center, 20 + i, {
        uHot: white,
        uCool: i % 2 ? pink : gold,
        uSpeed: 9,
        uLife: 0.6,
        uHole: 0.3,
      });
    return shot;
  };

  /** He gathers all his strength until his hair catches fire. */
  const power = (t: number, center: P, [hx, hy]: P): Partial<Shot> => {
    const since = t - beats.power;
    const level = ramp(t, beats.power, beats.stare) ** 1.3;
    const blaze = t - beats.blaze;
    const near = blaze > 0;
    const fit = fitting(hy);
    const feet: P = near ? [0, -1.05] : [center[0], center[1] - 0.1];
    b.world(4, feet, {
      uTime: t,
      uSince: since,
      uLevel: level,
      uSeed: Number(near),
      uIris: near ? 1.5 : fit,
    });
    b.cubes(34, since, center, 31, {
      uLit: gold,
      uMid: [0.3, 0.03, 0.4],
      uDark: [0.01, 0.004, 0.05],
      uLine: [2.4, 1.2, 0.6],
      uRise: 1.6,
      uSize: 0.05,
    });
    const quake = 0.004 + level * 0.014;
    const shaken = (x: number, y: number): P => [
      x + wobble(t * 30, 1) * quake,
      y + wobble(t * 30, 9) * quake,
    ];
    // The camera is thrown back and then drives into his face, faster and faster.
    const zoom = (2.3 + 0.5 * Math.exp(-blaze * 18) + blaze ** 2 * 1.4) * fit;
    const head = shaken(0, hy * 0.26 - 0.16);
    if (near)
      b.actor(
        "roar",
        { at: [head[0], head[1] - 0.172 * zoom], scale: zoom, pivot: [0.5, 0.6] },
        {
          uDark: [0.004, 0.001, 0.012],
          uMid: [0.5, 0.06, 0.12],
          uLightA: [-3, 1.6],
          uLightB: [3, 1.2],
          uRimA: white,
          uRimB: pink,
          uEdge: 0.5,
          uBlaze: 1,
        },
      );
    else
      b.actor(
        "charge",
        {
          at: shaken(feet[0], feet[1] - 0.92 * fit),
          scale: mix(1.3, 1.5, smooth(ramp(since, 0, 0.7))) * fit,
          pivot: [0.5, 0.17],
        },
        {
          uDark: [0.004, 0.001, 0.012],
          uMid: [0.12, 0.02, 0.16],
          uLightA: [feet[0] - 1.4, feet[1] - 0.4],
          uLightB: [feet[0] + 1.4, feet[1] - 0.2],
          uRimA: cyan,
          uRimB: gold,
          uBlaze: Number(blaze > -0.3 && rand(drawing(t)) > 0.6),
        },
      );
    const drawn = drawing(t);
    for (let i = 0; i < 4 + level * 6; i++) {
      const a = rand(drawn * 5 + i) * 6.28;
      b.bolt(
        [feet[0] + Math.cos(a) * 0.35, feet[1] + Math.sin(a) * 0.6],
        a + (rand(i + drawn) - 0.5),
        0.8 + level * 1.5,
        drawn * 3 + i * 23,
        0.016 + level * 0.016,
        i % 3 ? cyan : white,
      );
    }
    b.flush();
    if (near) b.cel("scream", { at: head, scale: 0.3 * zoom, angle: wobble(t * 26, 4) * 0.03 });
    b.sparks(900, since + 0.3, center, 33, {
      uMode: 2,
      uHot: gold,
      uCool: pink,
      uSpeed: 0.7 + level * 0.3,
      uSize: 0.007,
    });
    b.sparks(700, blaze, center, 34, { uHot: white, uCool: gold, uSpeed: 7, uHole: 0.5 });
    for (let i = 0; i < 6; i++) {
      const age = since - 0.08 - i * 0.1;
      if (age > 0)
        letter(
          "go",
          [
            (i % 2 ? 1 : -1) * (hx - 0.24 - rand(i + 4) * 0.1),
            hy - 0.42 - Math.floor(i / 2) * 0.5 - rand(i) * 0.16 + age * 0.12,
          ],
          0.17 + i * 0.012 + 0.2 * Math.exp(-age * 14),
          t,
          i + 11,
          [0.42, 0.12, 0.9],
        );
    }
    return {
      center: near ? head : center,
      flash:
        ramp(t, beats.stare - 0.16, beats.stare) ** 2 * 3 +
        (near ? 0.9 * Math.exp(-blaze * 16) : 0),
      blur: 0.02 + level * 0.1,
      split: level * 0.025,
      glow: near ? 0.2 : 0.2 + level * 0.12,
    };
  };

  /** 2 pairs of eyes, one above the other: his burn, and the rival's see it. */
  const stare = (t: number, _center: P, [hx, hy]: P): Partial<Shot> => {
    const off = Math.min(0.78, hy * 0.47);
    const tilt = -0.13;
    const axis: P = [Math.cos(tilt), Math.sin(tilt)];
    const shut = ramp(t, beats.rush - 0.08, beats.rush) ** 2;
    const stripe = (
      side: 1 | -1,
      face: Drawing,
      hair: Drawing,
      punch: number,
      colors: { uBack: RGB; uBurst: RGB; uShade: RGB },
    ) => {
      const age = t - beats.stare - (side === 1 ? 0 : 0.13);
      const high = off * 0.88 * (1 - Math.exp(-age * 24)) * (1 - shut);
      if (age <= 0 || high < 0.01) return null;
      const at: P = [0, off * side];
      b.world(6, at, { uTime: t, uSeed: side, uIris: high, uLevel: tilt, ...colors });
      const slide = side * (age * 0.2 - 1.7 * Math.exp(-age * 17));
      const place = {
        at: [
          axis[0] * slide + wobble(t * 30, side) * punch * 0.05,
          at[1] + axis[1] * slide + wobble(t * 30, side + 7) * punch * 0.05,
        ],
        scale: Math.max(0.76, hx * 0.58) * (1 + age * 0.14 + punch * 0.1),
        angle: tilt,
      } as const;
      const band = {
        uBand: [...at, high],
        uTilt: tilt,
        uTint: dim([1, 1, 1], 1 + punch * 2),
      } as const;
      b.cel(face, place, band);
      b.cel(
        hair,
        {
          ...place,
          at: [place.at[0] + wobble(t * 11, side) * 0.02, place.at[1] + 0.01],
          angle: tilt + wobble(t * 9, side + 5) * 0.02,
        },
        band,
      );
      for (const edge of [high, -high])
        b.line(
          [-4, 4].map((x): P => [
            axis[0] * x - axis[1] * edge,
            at[1] + axis[1] * x + axis[0] * edge,
          ]),
          () => 0.014,
          dim(colors.uBurst, 1.5),
        );
      return place;
    };
    b.sparks(260, t, [0, 1.1 - hy], 71, {
      uMode: 2,
      uHot: gold,
      uCool: pink,
      uSpeed: 0.5,
      uSize: 0.006,
    });
    const his = stripe(1, "hero", "heroHair", 0, {
      uBack: [0.03, 0.12, 0.7],
      uBurst: [0.1, 1.1, 1.9],
      uShade: [0.015, 0.02, 0.2],
    });
    const seen = t >= beats.shock;
    stripe(-1, seen ? "shock" : "rival", "rivalHair", seen ? Math.exp((beats.shock - t) * 12) : 0, {
      uBack: [0.5, 0.01, 0.12],
      uBurst: [1.9, 0.25, 0.3],
      uShade: [0.14, 0.004, 0.09],
    });
    const lit = ramp(t, beats.shock - 0.12, beats.shock) * (1 - shut);
    if (his && lit)
      for (const side of [-1, 1]) {
        const [x, y] = [side * 0.793 * his.scale, -0.037 * his.scale];
        const eye: P = [
          his.at[0] + axis[0] * x - axis[1] * y,
          his.at[1] + axis[1] * x + axis[0] * y,
        ];
        const flame = Array.from({ length: 16 }, (_, i): P => {
          const k = i / 15;
          const out = side * k * 1.2;
          const rise = k * 0.2 + Math.sin(k * 8 - t * 40 + side) * 0.09 * k;
          return [eye[0] + axis[0] * out - axis[1] * rise, eye[1] + axis[1] * out + axis[0] * rise];
        });
        b.line(flame, (k) => 0.17 * lit * (1 - k) ** 0.8, dim(cyan, 0.3), 0);
        b.line(flame, (k) => 0.06 * lit * (1 - k), cyan);
        for (const [length, turn] of [
          [0.9, tilt],
          [0.3, tilt + 1.57],
        ] as const)
          b.line(
            [-1, 0, 1].map((k): P => [
              eye[0] + Math.cos(turn) * length * lit * k,
              eye[1] + Math.sin(turn) * length * lit * k,
            ]),
            (k) => 0.018 * (1 - Math.abs(k * 2 - 1)),
            white,
          );
      }
    b.flush();
    return { center: [0, off] };
  };

  /** He comes at the viewer and hits the screen from behind. */
  const rush = (now: number, center: P, [hx, hy]: P): Partial<Shot> => {
    const inked = now >= beats.smash && now < beats.burst;
    const turned = now >= beats.smash + 0.125;
    // On the page of ink everything stands still, once as drawn and once as its negative.
    const t = inked ? beats.smash + (turned ? 0.125 : 0.03) : now;
    const k = ramp(t, beats.rush, beats.smash);
    const since = t - beats.smash;
    b.world(5, center, { uTime: t, uLevel: ramp(t, beats.burst - 0.01, beats.burst + 0.03) });
    b.sparks(700, t, center, 41, {
      uMode: 3,
      uHot: white,
      uCool: cyan,
      uSpeed: 2.6,
      uSize: 0.008,
    });
    const drawn = drawing(t);
    if (inked)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + rand(drawn + i) * 0.6;
        b.bolt(
          [center[0] + Math.cos(a) * 0.5, center[1] + Math.sin(a) * 0.5],
          a,
          1.6 + rand(i + drawn * 2),
          drawn * 9 + i * 5,
          0.034,
          i % 2 ? cyan : white,
        );
      }
    b.flush();
    const scale = (since < 0 ? mix(0.1, 1.85, k ** 2.4) : 1.85 + since * 0.35) * fitting(hy);
    const values: Values = {
      uLightA: [center[0] - 3, center[1] + 1.4],
      uLightB: [center[0] + 3, center[1] + 0.6],
      ...(inked
        ? { uRimA: white, uRimB: white, uDark: black, uMid: black, uEdge: 0.62 }
        : { uRimA: cyan, uRimB: pink, uMid: [0.07, 0.035, 0.26], uEdge: 0.5, uBlaze: 1 }),
    };
    if (since < 0)
      for (let i = 4; i > 0; i--)
        b.actor("smash", { at: center, scale: scale * (1 - i * 0.1) }, { ...values, uGhost: 0.05 });
    b.actor("smash", { at: center, scale }, values);
    b.cel(
      "scream",
      {
        at: [center[0] + 0.095 * scale, center[1] + 0.716 * scale],
        scale: 0.336 * scale,
        angle: -0.06,
      },
      { uTint: inked ? [0.5, 0.5, 0.5] : [1, 1, 1] },
    );
    if (since >= 0) {
      const tall = hy > hx;
      const size = (tall ? 0.36 : 0.3) * (1 + 0.6 * Math.exp(-since * 40));
      for (const [i, name] of (["do", "n", "mark", "mark"] as const).entries()) {
        const x = [0, 0.62, 1.08, 1.3][i] ?? 0;
        letter(
          name,
          tall ? [x - 0.66, 0.4 - hy + x * 0.08] : [x * 0.85 - hx + 0.34, 0.62 - hy + x * 0.12],
          size,
          t,
          i + 21,
          [0.95, 0.92, 0.86],
        );
      }
    }
    if (!inked)
      return since < 0 ? { blur: 0.05 + k * (1 - k) * 0.4, split: 0.015 } : { split: 0.012 };
    return {
      split: 0.012,
      ink: 1,
      glow: 0,
      ...(turned ? { paper: [0.04, 0, 0.02], dark: [1, 0.96, 0.9] } : {}),
    };
  };

  const list = [
    [beats.hush, opening],
    [beats.boom, hush],
    [beats.duel, boom],
    [beats.power, duel],
    [beats.stare, power],
    [beats.rush, stare],
    [beats.shatter, rush],
  ] as const;
  return (t: number, button: P, half: P): Shot => {
    const move = smooth(ramp(t, beats.boom + 0.1, beats.duel));
    const center: P =
      t < beats.rush ? [mix(button[0], middle[0], move), mix(button[1], middle[1], move)] : screen;
    const scene = list.find(([until]) => t < until)?.[1];
    const shot = scene?.(t, t < beats.boom ? button : center, half);
    if (t > beats.burst)
      b.sparks(1500, t - beats.smash, screen, 51, {
        uHot: white,
        uCool: gold,
        uSpeed: 9,
        uLife: 1.5,
        uFall: 1.1,
        uHole: 0.7,
      });
    b.sparks(700, t - beats.shatter, screen, 52, {
      uHot: cyan,
      uCool: pink,
      uSpeed: 6,
      uLife: 1.1,
      uFall: 1.4,
    });
    return { ...plain, center, ...shot };
  };
}
