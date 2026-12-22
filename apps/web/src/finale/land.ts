import { beats } from "./beats.ts";
import type { Pose } from "./body.ts";
import type { Actor, Brushes } from "./brushes.ts";
import { dim, mix, pulse, ramp, rand, smooth, wobble, type RGB } from "./ease.ts";
import { crimson, cyan, ember, fire, gold, rumble, violet, white } from "./effects.ts";
import type { Body, Role } from "./fighters.ts";
import { hex } from "./looks.ts";
import { poses } from "./poses.ts";
import {
  dust,
  earth,
  facing,
  fighter,
  night,
  none,
  number,
  once,
  page,
  path,
  posture,
  stone,
  storm,
  type Scene,
  type P,
  type Shot,
} from "./scene.ts";
import { add, lerp, mul, sub, unit, type V } from "./vec.ts";

/** How the hero falls, back first, right through whatever stands in his way. */
const fall = (t: number): V => {
  const k = (t - beats.kick) / (beats.slam - beats.kick);
  return [
    2.2 * Math.sin(k * Math.PI),
    0.5 + 33 * Math.max(0, 1 - k) ** 1.15,
    -84 * Math.max(0, 1 - k),
  ];
};

const down = unit(sub(fall(beats.slam), fall(beats.kick)));
const spires = beats.spires.map((at) => ({ at, where: fall(at) }));
const crash = { ...stone, uWay: mul(down, 0.9), uSpeed: 24, uFall: 15, uSpread: 1.4, uFloor: 0 };

/** The land below: what stands there, though not around `eye`, what lies there and the hole he
 *  leaves. */
export const wasteland = (
  b: Brushes,
  t: number,
  crater: readonly [wide: number, deep: number],
  heat: RGB,
  flare: RGB,
  eye: P = [0, 1000],
) => {
  b.sky({ ...storm, uStorm: 0.35, uDrift: [t * 0.02, 0, t * 0.01], uFlare: flare });
  b.ground({ ...earth, uCrater: [0, 0, ...crater], uHeat: heat });
  for (const [x, z, wide, high] of [
    [-26, -30, 7, 24],
    [21, -44, 9, 31],
    [34, -12, 6, 17],
    [-40, 6, 9, 27],
    [-19, -70, 8, 30],
    [30, 30, 8, 25],
    [-24, 38, 7, 21],
  ] as const)
    if (Math.hypot(x - eye[0], z - eye[1]) > 24) b.spire([x, -2, z], [wide, high, wide], stone);
  for (const [i, { at, where }] of spires.entries()) {
    const [x, y, z] = where;
    const age = t - at;
    // The camera passes right beside it.
    const foot: V = [x - 1.1, -1, z];
    if (age < 0) {
      b.spire(foot, [5.4, y + 9, 5.4], stone);
      continue;
    }
    b.spire(foot, [5.4, Math.max(1, y - 0.8), 5.4], stone);
    if (age > 1.6) continue;
    b.spire([foot[0], y + 2.4 + 9 * age - 14 * age * age, z - 4 * age], [3.6, 6.4, 3.6], {
      ...stone,
      uAge: age * 1.5,
    });
    b.rocks(44, { ...crash, uFrom: where, uAge: age, uSeed: i, uSize: [0.9, 0.75, 0.8] });
    b.smoke(16, {
      ...dust,
      uFrom: where,
      uAge: age,
      uSeed: i,
      uLife: 1.7,
      uSpeed: 12,
      uSize: 2.2,
      uSpread: 1.6,
      uHot: dim(ember, 0.16),
    });
  }
};

/** Through 3 spires of rock. */
export const tumble = ({ b, fx, look, seen }: Scene): Shot => {
  const move = posture([
    [beats.kick, poses.fold],
    [beats.kick + 0.2, poses.hurled, "both"],
    ...spires.flatMap(({ at }, i) => [
      [at, i % 2 ? poses.hurled : poses.limp, "both"] as const,
      [at + 0.05, i % 2 ? poses.limp : poses.hurled, "out"] as const,
    ]),
  ]);
  const hero = fighter("hero", (t) => ({
    at: fall(t),
    turn: add(facing(mul(down, -1)), [0.5 + wobble(t * 4, 8) * 0.4, (beats.kick - t) * 9, 0.3]),
    pose: move(t),
  }));
  const fight = fx.exchange(
    spires.map(({ at, where }) => ({ at, where, way: down, tint: ember, force: 1.5 })),
  );
  // The camera flees ahead of him and looks back at what he leaves behind.
  const view = once((t) => {
    const at = fall(t);
    const far = number([
      [beats.kick, 1.8],
      [7, 3.1, "out"],
      [7.5, 2.3, "line"],
    ])(t);
    return look(
      add(at, add(mul(down, far), [1.9, 1, 0])),
      add(at, mul(down, -0.8)),
      Math.sin((t - beats.kick) * 4) * 0.35,
      0.56,
      add(fight.jolt(t, 0.09), rumble(t, 0.03)),
    );
  });
  return {
    camera: view,
    focus: fall,
    rise: () => mul(down, -10),
    fade: 5,
    light: (t) => ({ ...night, lamps: fight.lamps(t).slice(0, 4) }),
    actors: () => [
      {
        role: "hero",
        body: hero.body,
        face: "fierce",
        wind: mul(down, -16),
        aura: { tint: dim(crimson, 0.1), wide: 0.02 },
        trail: { count: 3, every: 0.012, tint: dim(crimson, 0.14) },
        ride: fall,
      },
    ],
    back: (t) => wasteland(b, t, [0.01, 0], none, none),
    front: (t) => {
      b.sparks(340, {
        uFrom: fall(t),
        uAge: t,
        uMode: 3,
        uWay: mul(down, -1),
        uHot: [1.8, 1.5, 1.4],
        uCool: [0.8, 0.5, 1],
        uSpeed: 2.6,
        uDrag: 30,
        uSpread: 4,
        uSize: 0.012,
        uShutter: 0.02,
      });
      fight.show(t);
    },
    film: (t) => {
      const film = fight.film(t, (p) => seen(view(t), p));
      return { ...film, lines: Math.max(0.4, film.lines ?? 0), blur: 0.03 + (film.blur ?? 0) };
    },
  };
};

const sinceSlam = (t: number) => t - beats.slam;
/** How deep he is in the ground. */
const dug = (t: number) => (sinceSlam(t) < 0 ? 0 : 1 - Math.exp(-sinceSlam(t) * 16));

/** He hits the ground. */
export const slam = ({ b, fx, low, look, seen }: Scene): Shot => {
  const hero = fighter("hero", (t) => ({
    at: sinceSlam(t) < 0 ? fall(t) : [0, mix(0.4, -0.75, dug(t)), 0],
    turn: sinceSlam(t) < 0 ? add(facing(mul(down, -1)), [0, 0.2, t * 5]) : [0.3, -0.9, 0],
    pose: poses.hurled,
  }));
  const view = once((t) => {
    const back = 1 - Math.exp(-Math.max(0, sinceSlam(t)) * 5);
    return look(
      [mix(2.4, 3.4, back), mix(0.6, 1.3, back), mix(6, 9.5, back)],
      [
        0,
        mix(1 + fall(t)[1] * 0.42, 1.7, ramp(t, beats.slam - 0.06, beats.slam + 0.1)) + 1.8 * low,
        0,
      ],
      0.12 - 0.2 * back,
      0.5,
      rumble(t, 0.02 + 0.2 * pulse(t, beats.slam, 0.6)),
    );
  });
  return {
    camera: view,
    focus: () => none,
    rise: () => [0, 5, 0],
    light: (t) => ({
      ...night,
      lamps: [
        {
          at: sinceSlam(t) < 0 ? fall(t) : [0, 0.8, 0],
          reach: 4 + 8 * pulse(t, beats.slam, 0.4),
          tint: dim(fire[2], sinceSlam(t) < 0 ? 0.6 : 2 * pulse(t, beats.slam, 0.5)),
        },
      ],
    }),
    actors: (t) => [
      {
        role: "hero",
        body: hero.body,
        face: "fierce",
        ...(sinceSlam(t) < 0
          ? { ride: fall, aura: { tint: dim(crimson, 0.5), wide: 0.14 } }
          : { aura: { tint: dim(crimson, 0.15), wide: 0.05 } }),
      },
    ],
    back: (t) => {
      const age = sinceSlam(t);
      wasteland(
        b,
        t,
        [0.01 + 4.4 * dug(t), dug(t)],
        dim(fire[2], 1.3 * pulse(t, beats.slam, 2.4)),
        dim(fire[2], 0.3 * pulse(t, beats.slam, 0.5)),
      );
      if (age < 0) return;
      b.rocks(70, {
        ...stone,
        uFrom: none,
        uAge: age,
        uSeed: 5,
        uSpeed: 24,
        uFall: 22,
        uSpread: 1.2,
        uSize: [0.62, 0.5, 0.56],
      });
      b.smoke(46, {
        ...dust,
        uMode: 1,
        uFrom: none,
        uAge: age,
        uSeed: 2,
        uSpread: 1.4,
        uSpeed: 24,
        uSize: 0.95,
        uLift: 1,
        uLife: 1.9,
        uHot: dim(ember, 0.3),
      });
      b.smoke(14, {
        ...dust,
        uFrom: [0, 0.4, 0],
        uAge: age,
        uSeed: 3,
        uSpeed: 7,
        uLift: 9,
        uSize: 1.2,
        uLife: 1.5,
        uHot: dim(ember, 0.5),
      });
    },
    front: (t) => {
      fx.tail(t, (s) => (s < beats.slam ? fall(s) : [0, 0.5, 0]), 0.24, 0.9, crimson);
      const age = sinceSlam(t);
      if (age < 0) return;
      fx.blast(t, beats.slam, [0, 0.3, 0], 4.6, fire, 0.8);
      fx.blast(t, beats.slam + 0.14, [-2.9, 0.4, -1.6], 2.6, fire, 0.6);
      fx.blast(t, beats.slam + 0.24, [2.3, 0.5, -2.6], 3, fire, 0.6);
      const glare = pulse(t, beats.slam, 0.5);
      fx.beam(t, [0, -1, 0], [0, 60, 0], 0.9 * glare, dim(crimson, glare));
      for (const [i, tint] of [gold, crimson].entries())
        b.ring([0, 0.3, 0], [0, 1, 0], 30 * (1 - Math.exp(-(age - i * 0.05) * 2.6)), {
          uHot: white,
          uCool: tint,
          uWide: 0.3,
          uPower: Math.exp(-age * 3.4),
        });
      fx.crackle(
        t,
        6,
        0.2,
        (seed) => {
          const a = rand(seed) * 6.28;
          const r = 2 + rand(seed + 1) * 5;
          return [
            [0, 0, 0],
            [Math.cos(a) * r, 0.3 + rand(seed + 3) * 2, Math.sin(a) * r],
          ];
        },
        0.06 * pulse(t, beats.slam, 1),
        gold,
      );
    },
    film: (t) => {
      const age = sinceSlam(t);
      return {
        center: seen(view(t), [0, 0.3, 0]),
        lines: age < 0 ? 0.35 : 0.8 * Math.exp(-age * 5),
        blur: age < 0 ? 0 : 0.2 * Math.exp(-age * 10),
        split: 0.004 + (age < 0 ? 0 : 0.04 * Math.exp(-age * 8)),
        rings:
          age < 0
            ? []
            : [
                [
                  ...seen(view(t), none),
                  3.4 * (1 - Math.exp(-age * 3.6)),
                  Math.max(0, 1 - age / 0.6) ** 2 * 1.6,
                ],
              ],
      };
    },
  };
};

/** The blow itself, seen from above: nothing but him and the ground that breaks. */
export const impact = ({ b, look }: Scene): Shot => {
  const hero = fighter("hero", () => ({
    at: [0, 0.4, 0],
    turn: [0.3, -0.9, 0],
    pose: poses.hurled,
  }));
  return {
    still: true,
    camera: () => look([0, 5.4, 0.9], none, 0.35, 0.5),
    focus: () => none,
    light: () => ({ ...night, sunTint: none, skyTint: none }),
    actors: () => [{ role: "hero", body: hero.body, face: "fierce" }],
    back: () => {},
    front: () => {
      for (let i = 0; i < 26; i++) {
        const [a, r] = [i * 0.2417 + rand(i) * 0.2, 2.4 + rand(i * 3) ** 2 * 5];
        b.bolt(none, [Math.cos(a) * r, 0, Math.sin(a) * r], 0.34, i * 7, 0.07, white, 0.12);
      }
    },
    film: () => ({ ...page, glow: 0, dark: [0.1, 0, 0.14] }),
  };
};

/** The floor of the crater he fights his way out of. */
export const floor = -1.05;
export const shine = hex("#ffd75a");
export const glory: RGB = [2.7, 1.05, 0.07];
const crater = [4.6, -floor] as const;
/** Ground no light reaches. */
export const gloom: RGB = dim(earth.uShade, 0.45);

const dregs = (b: Brushes, t: number) => {
  b.smoke(26, {
    ...dust,
    uMode: 1,
    uFrom: [0, floor, 0],
    uAge: t - beats.slam + 0.35,
    uSeed: 9,
    uSpread: 3.6,
    uSpeed: 3,
    uSize: 1,
    uLift: 0.5,
    uLife: 3.4,
  });
};

/** Stones that rise from the ground. Big ones only behind him: nothing may hide him. */
export const loose = (b: Brushes, age: number) => {
  for (const [count, from, wide, big] of [
    [40, [0.3, 0, -4.4], 4, 0.3],
    [90, none, 2.6, 0.045],
  ] as const)
    b.rocks(count, {
      ...stone,
      uMode: 2,
      uFrom: from,
      uAge: age,
      uSeed: count,
      uSpeed: 1.7,
      uSpread: wide,
      uFloor: floor + 0.1,
      uSize: [big, big * 0.9, big * 0.9],
    });
};
/** The hero as he burns from now on. */
export const blazing = (body: (t: number) => Body, more: Partial<Actor> = {}): Actor => ({
  role: "hero",
  body,
  face: "blaze",
  burn: 1,
  lift: 0.12,
  glow: dim(glory, 0.16),
  aura: { tint: dim(glory, 0.24), wide: 0.03 },
  wind: [-4, 5, -3],
  ...more,
});

const throb = (t: number) =>
  Math.min(
    1.4,
    beats.throbs.reduce((sum, at) => sum + pulse(t, at, 0.4), 0),
  );

const power = (t: number) => ramp(t, beats.rise, beats.blaze) ** 1.6;

/** He gets up. The ground feels it first. */
export const rise = ({ b, fx, low, look, seen }: Scene): Shot => {
  const move = posture([
    [beats.rise, poses.crouch],
    [9, poses.crouch],
    [9.42, poses.brace, "both"],
    [beats.blaze, poses.brace],
  ]);
  const height = number([
    [9, floor + 0.53],
    [9.42, floor + 0.87, "both"],
  ]);
  const hero = fighter(
    "hero",
    (t) => ({ at: [0, height(t), 0], turn: [0.25, 0, 0], pose: move(t) }),
    1.6,
  );
  // He circles his prey, always up on the right.
  const circle = path([
    [beats.rise, [-4.6, 9.8, -15]],
    [9, [1.4, 10.2, -15.3], "line"],
    [beats.blaze, [10.6, 10.4, -12.2], "line"],
  ]);
  const rival = fighter("rival", (t) => ({
    at: circle(t),
    turn: [-0.3, 0.4, 0],
    pose: poses.brace,
  }));
  const near = 1 - 0.28 * low;
  const eye = path([
    [beats.rise, [2.1 * near, -0.35, 2.9 * near]],
    [9, [0.7 * near, -0.66, 2.3 * near], "both"],
    [beats.blaze, [-0.7, -0.78, 1.8], "both"],
  ]);
  const view = once((t) =>
    look(
      eye(t),
      [0, floor + 1 + 0.35 * power(t) + 0.4 * low * (1 - power(t)), 0],
      mix(0.14, -0.16, power(t)),
      0.46,
      rumble(t, 0.012 + 0.03 * throb(t) + 0.03 * power(t)),
    ),
  );
  return {
    camera: view,
    focus: () => [0, floor + 0.8, 0],
    rise: () => [0, 4, 0],
    fade: 3,
    light: (t) => ({
      ...night,
      // All light comes from behind him.
      sun: unit([-0.55, 0.4, -0.75]),
      sunTint: [0.75, 0.8, 1.3],
      skyTint: [0.5, 0.46, 0.95],
      lamps: [
        {
          at: [-0.5, floor + 0.5, -0.9],
          reach: 1.2 + 3 * throb(t),
          tint: dim(cyan, 0.5 + 1.3 * throb(t)),
        },
        {
          at: [0.7, floor + 0.4, -0.8],
          reach: 1 + 3 * power(t),
          tint: dim(glory, 1.8 * power(t) + 0.4 * throb(t)),
        },
        { at: rival.part(t, "chest"), reach: 5, tint: dim(crimson, 0.8) },
      ],
    }),
    actors: (t) => [
      {
        role: "hero",
        body: hero.body,
        face: "fierce",
        burn: Math.max(0, wobble(t * 12, 7)) * power(t),
        lift: 0.02 + 0.05 * power(t),
        wind: [-2.5 - 2 * power(t), 0.5 + 3 * power(t), -2],
        glow: dim(cyan, 0.06 + 0.1 * throb(t)),
        aura: { tint: dim(cyan, 0.05 + 0.16 * throb(t)), wide: 0.014 + 0.03 * throb(t) },
      },
      {
        role: "rival",
        body: rival.body,
        face: "smirk",
        wind: [2, 1, 0],
        glow: dim(crimson, 0.3),
        aura: { tint: dim(crimson, 0.3), wide: 0.2 },
      },
    ],
    back: (t) => {
      wasteland(b, t, crater, dim(cyan, 0.25 + 0.7 * throb(t)), dim(cyan, 0.05 * throb(t)));
      b.shadow("hero", hero.body(t), [-0.4, floor + 2.5, -2.4], floor, gloom);
      dregs(b, t);
      loose(b, t - 8.4);
    },
    front: (t) => {
      b.sparks(260, {
        uFrom: [0, floor, 0],
        uAge: t,
        uMode: 2,
        uSpeed: 0.8,
        uDrag: 5,
        uSpread: 3.2,
        uHot: [2, 3, 4],
        uCool: cyan,
        uSize: 0.011,
        uShutter: 0.05,
      });
      for (const at of beats.throbs) {
        const age = t - at;
        if (age > 0 && age < 0.8)
          b.ring([0, floor + 0.12, 0], [0, 1, 0], 9 * (1 - Math.exp(-age * 5)), {
            uHot: white,
            uCool: cyan,
            uWide: 0.4,
            uPower: Math.exp(-age * 5),
          });
      }
      fx.crackle(
        t,
        3 + Math.round(5 * power(t)),
        0.17,
        (seed) => {
          const a = rand(seed) * 6.28;
          const r = 0.7 + rand(seed + 1) * 1.9;
          return [
            [0, floor + 0.3 + rand(seed + 2) * 0.9, 0],
            [Math.cos(a) * r, floor + 0.1, Math.sin(a) * r],
          ];
        },
        0.012 + 0.012 * power(t),
        cyan,
        0.4,
      );
      // Light breaks out of the ground, more of it with every beat of his heart.
      for (let i = 0; i < 14; i++) {
        const bright =
          ramp(t, 8.55 + i * 0.065, 8.8 + i * 0.065) * (0.6 + 0.4 * wobble(t * 23, i * 9));
        if (bright <= 0) continue;
        const [a, r] = [Math.PI * (1.05 + 0.9 * rand(i * 3.1)), 1.1 + 2.6 * rand(i * 5.7)];
        const foot: V = [Math.cos(a) * r, floor, Math.sin(a) * r];
        const high = 2.5 + 6 * rand(i * 7.7);
        b.line(
          [0, 0.4, 0.75, 1].map((k) => add(foot, mul([Math.cos(a) * 0.12, 1, 0], k * high))),
          (k) => (0.03 + 0.07 * rand(i)) * (1 - k) ** 0.6 * (0.5 + power(t)),
          dim(i % 3 ? cyan : glory, 0.5 * bright),
          0.4,
        );
      }
    },
    film: (t) => ({
      center: seen(view(t), [0, floor + 0.7, 0]),
      blur: 0.05 * throb(t),
      split: 0.004 + 0.012 * throb(t),
      flash: dim(glory, 0.5 * ramp(t, beats.blaze - 0.09, beats.blaze) ** 2),
    }),
  };
};

const sinceBlaze = (t: number) => t - beats.blaze;

/** Everything he has. */
export const blaze = ({ b, fx, low, look, seen }: Scene): Shot => {
  const move = posture([
    [beats.blaze - 0.02, poses.brace],
    [beats.blaze + 0.09, poses.roar, "rest"],
  ]);
  const hero = fighter(
    "hero",
    (t) => ({
      at: [0, floor + 0.88 + 0.5 * smooth(ramp(sinceBlaze(t), 0, 0.5)), 0],
      turn: [0.1, 0, 0],
      pose: move(t),
    }),
    2,
  );
  const view = once((t) => {
    const back = 1 - Math.exp(-sinceBlaze(t) * 7);
    return look(
      [
        mix(-0.5, 0.8, back),
        mix(-0.7, -0.4, back),
        mix(2.1, 2.7, back) + 0.4 * ramp(sinceBlaze(t), 0.1, 0.5),
      ],
      [0, mix(0.1, 0.3, back) + 0.55 * low, 0],
      mix(-0.16, 0.1, back),
      0.5,
      rumble(t, 0.05 + 0.13 * pulse(t, beats.blaze, 0.5)),
    );
  });
  return {
    camera: view,
    focus: () => none,
    rise: () => [0, 11, 0],
    fade: 2.6,
    light: () => ({
      ...night,
      sunTint: dim(night.sunTint, 0.55),
      skyTint: dim(night.skyTint, 0.8),
      lamps: [
        { at: [-1.2, 1.4, -1], reach: 1, tint: dim(glory, 1.1) },
        { at: [1.2, 0.2, -1], reach: 1, tint: dim(glory, 1.1) },
        { at: [0, 1, -8], reach: 40, tint: dim(glory, 0.5) },
      ],
    }),
    actors: () => [
      blazing(hero.body, {
        face: "blaze",
        jaw: 0.02,
        lift: 0.18,
        aura: { tint: dim(glory, 0.4), wide: 0.08 },
        glow: dim(glory, 0.06),
        wind: [-5, 9, -4],
      }),
    ],
    back: (t) => {
      wasteland(
        b,
        t,
        [4.6 + 1.6 * (1 - Math.exp(-sinceBlaze(t) * 9)), -floor],
        dim(glory, 0.7),
        dim(violet, 0.1 + 0.3 * pulse(t, beats.blaze, 0.5)),
      );
      b.shadow("hero", hero.body(t), [-0.5, floor + 8, -3], floor, gloom);
      b.rocks(80, {
        ...stone,
        uFrom: [0, floor, -2],
        uWay: [0, 0.6, -2.4],
        uAge: sinceBlaze(t),
        uSeed: 8,
        uSpeed: 26,
        uFall: 14,
        uSpread: 2.2,
        uSize: [0.6, 0.5, 0.55],
      });
      b.smoke(34, {
        ...dust,
        uMode: 1,
        uFrom: [0, floor + 0.6, 0],
        uAge: sinceBlaze(t),
        uSeed: 6,
        uSpread: 5,
        uSpeed: 26,
        uSize: 1.3,
        uLift: 1,
        uLife: 1.8,
        uHot: dim(glory, 0.15),
      });
    },
    front: (t) => {
      const k = 1 - Math.exp(-sinceBlaze(t) * 12);
      fx.beam(
        t,
        [-1.4, floor - 0.2, -9],
        [-1.4, 90, -9],
        (2.2 + 1.6 * pulse(t, beats.blaze, 0.4)) * k,
        dim(glory, 0.3),
      );
      fx.blast(t, beats.blaze, [-1, 0.4, -7], 7, fire, 0.35);
      for (const delay of [0, 0.09, 0.2, 0.33]) {
        const since = sinceBlaze(t) - delay;
        if (since > 0)
          b.ring([0, floor + 0.5, 0], [0, 1, 0], 34 * (1 - Math.exp(-since * 3)), {
            uHot: white,
            uCool: glory,
            uWide: 0.3,
            uPower: Math.exp(-since * 4),
          });
      }
      b.sparks(420, {
        uFrom: [0, floor, -1],
        uAge: t,
        uMode: 2,
        uSpeed: 2.4,
        uDrag: 12,
        uSpread: 3.4,
        uHot: white,
        uCool: glory,
        uSize: 0.011,
        uShutter: 0.05,
      });
      fx.crackle(
        t,
        9,
        0.14,
        (seed) => {
          const a = rand(seed) * 6.28;
          const [r, y] = [0.8 + rand(seed + 1) * 1.4, rand(seed + 3) * 2.4 - 0.8];
          return [
            [Math.cos(a) * 0.35, rand(seed + 2) * 1.6 - 0.5, -0.2],
            [Math.cos(a) * r, y, Math.sin(a) * r - 0.6],
          ];
        },
        0.018,
        glory,
        0.35,
      );
    },
    film: (t) => ({
      center: seen(view(t), [0, 0.3, 0]),
      lines: 0.35 + 0.5 * pulse(t, beats.blaze, 0.5),
      lineTint: [2.4, 1.9, 1],
      blur: 0.02 + 0.2 * pulse(t, beats.blaze, 0.3),
      split: 0.006 + 0.03 * pulse(t, beats.blaze, 0.4),
      rings: [
        [
          ...seen(view(t), none),
          3.4 * (1 - Math.exp(-sinceBlaze(t) * 4)),
          1.6 * Math.max(0, 1 - sinceBlaze(t) / 0.5) ** 2,
        ],
      ],
      glow: 0.14,
      flash: dim(glory, 0.4 * pulse(t, beats.blaze, 0.15)),
    }),
  };
};

type Near = {
  role: Role;
  from: number;
  to: number;
  pose: Pose;
  face: (t: number) => Actor["face"];
  tint: RGB;
  /** Where the camera starts and ends, seen from the head. */
  path: readonly [V, V];
  lens: number;
  /** Where it looks, seen from the head. */
  aside?: V;
  jaw?: number;
  calm?: number;
  more?: (t: number, who: ReturnType<typeof fighter>) => void;
};

/** Nothing but a face, and what burns around it. */
export const near = (
  { b, fx, look }: Scene,
  {
    role,
    from,
    to,
    pose,
    face,
    tint,
    path: [start, end],
    lens,
    aside = none,
    jaw = 0,
    calm = 1,
    more,
  }: Near,
): Shot => {
  const who = fighter(role, () => ({ at: [0, 20, 0], turn: none, pose }), 1.4);
  const head = (t: number) => add(who.part(t, "head"), [0, 0.02, 0.02]);
  const k = (t: number) => ramp(t, from, to);
  const view = once((t) =>
    look(
      add(head(from), lerp(start, end, 1 - (1 - k(t)) ** 2)),
      add(head(from), aside),
      mix(0.12, -0.05, k(t)) * (role === "hero" ? 1 : -1),
      lens,
      rumble(t, 0.022 * calm),
    ),
  );
  const flare = role === "hero" ? shine : dim(crimson, 0.4);
  return {
    camera: view,
    focus: head,
    rise: (t) => [1.6 * calm * Math.sin(t * 7), 2.6 * calm, 0],
    fade: 3,
    light: () => ({
      ...night,
      sunTint: [0.9, 0.8, 0.85],
      lamps: [
        { at: add(head(from), [-0.5, -0.35, 0.2]), reach: 0.16, tint: dim(tint, 1.1) },
        { at: add(head(from), [0.6, 0.2, -0.2]), reach: 0.2, tint: dim(tint, 1.2) },
      ],
    }),
    actors: (t) => [
      {
        ...(role === "hero" ? blazing(who.body) : { role, body: who.body, glow: dim(tint, 0.1) }),
        face: face(t),
        jaw,
        lift: 0.05,
        wind: [-3, 3 * calm, -2],
        aura: { tint: dim(tint, 0.26), wide: 0.02 + 0.03 * calm },
      },
    ],
    back: (t) =>
      b.sky({
        ...storm,
        uCover: 0.8,
        uStorm: 0.5,
        uDrift: [t * 0.1, 0, 0],
        uRush: [0, 1, 0.5],
        uFlare: dim(flare, 0.12 * calm),
      }),
    front: (t) => {
      b.sparks(200, {
        uFrom: add(head(from), [0, -0.5, 0]),
        uAge: t,
        uMode: 2,
        uSpeed: 1.4,
        uDrag: 1.6,
        uSpread: 0.8,
        uHot: white,
        uCool: tint,
        uSize: 0.005,
        uShutter: 0.04,
      });
      fx.crackle(
        t,
        5,
        0.12,
        (seed) => {
          const a = rand(seed) * 6.28;
          const at = add(head(from), [Math.cos(a) * 0.32, Math.sin(a) * 0.36, -0.05]);
          return [at, add(at, [(rand(seed + 1) - 0.5) * 0.6, (rand(seed + 2) - 0.3) * 0.6, 0.05])];
        },
        0.006,
        tint,
        0.4,
      );
      more?.(t, who);
    },
    film: (t) => ({
      lines: 0.25 + 0.4 * calm,
      lineTint: dim(tint, 0.8),
      blur: 0.05 * pulse(t, from, 0.2),
      split: 0.005 + 0.02 * pulse(t, from, 0.2),
    }),
  };
};
