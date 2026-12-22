import { beats } from "./beats.ts";
import { bones, type Pose } from "./body.ts";
import { dim, mix, pulse, ramp, rand, smooth, wobble, type Key, type RGB } from "./ease.ts";
import { crimson, cyan, fire, gold, rumble, violet, white } from "./effects.ts";
import { embody } from "./fighters.ts";
import { blazing, floor, gloom, glory, loose, wasteland } from "./land.ts";
import { hex } from "./looks.ts";
import { flip, poses } from "./poses.ts";
import {
  dust,
  facing,
  fighter,
  night,
  none,
  number,
  once,
  page,
  path,
  posture,
  screen,
  stamped,
  stone,
  storm,
  type Scene,
  type P,
  type Shot,
} from "./scene.ts";
import { add, cross, lerp, mul, posed, size, sub, unit, type V } from "./vec.ts";

/** Deep blue, so that gold burns on it. */
const abyss = {
  ...storm,
  uLow: hex("#1c1a63"),
  uHaze: hex("#45309c"),
  uCloudLit: hex("#5c5fd0"),
  uCloudDark: hex("#0c0b30"),
  uRidge: 0,
};

/** How bright his way still is, from where he is to where he was. */
const alight = (k: number) => (1 - k) ** 1.3 * Math.min(1, k * 14);

/** Faster than the eye: only his light shows the way he took, a star of 5 points. */
export const blitz = ({ b, fx, look, seen }: Scene): Shot => {
  const middle: V = [0, 34, 0];
  const wide = 1.75;
  const corner = (i: number): V => {
    const a = 2.2 + i * Math.PI * 0.8;
    return [Math.cos(a) * wide, Math.sin(a) * wide, Math.sin(a * 1.7) * 1.2];
  };
  const turns = beats.hits.map((at) => at - 0.094);
  const { launch } = beats;
  const strikes = [
    poses.punch,
    flip.kick,
    flip.punch,
    poses.kick,
    poses.hook,
    flip.thrust,
  ] as const;
  const way = path([
    [beats.blitz, add(middle, [-2.4, -3, 1.4])],
    ...beats.hits.flatMap((at, i): Key<V>[] => {
      const [from, to] = [corner(i), corner(i + 1)];
      return [
        [turns[i] ?? at, add(middle, from), i ? "out" : "line"],
        [at, add(middle, lerp(from, to, 0.44)), "in"],
        [at + 0.045, add(middle, lerp(from, to, 0.5)), "line"],
      ];
    }),
    [launch - 0.17, add(middle, corner(6)), "out"],
    [launch, add(middle, [0.1, -0.75, 0.25]), "in"],
    [launch + 0.4, add(middle, [0.1, -0.5, 0.25]), "out"],
  ]);
  const move = posture([
    [beats.blitz, poses.dash],
    ...beats.hits.flatMap((at, i): Key<Pose>[] => {
      const blow = strikes[i] ?? poses.punch;
      return [
        [turns[i] ?? at, poses.dash, "both"],
        [at, blow, "in"],
        [at + 0.05, blow],
      ];
    }),
    [launch - 0.15, poses.coil, "both"],
    [launch, poses.axeUp, "hit"],
    [launch + 0.12, poses.axeUp],
    [beats.charge, poses.guard, "both"],
  ]);
  const struck = (t: number): V =>
    beats.hits.reduce((sum, at, i) => {
      const age = t - at;
      if (age < 0) return sum;
      const push = unit(sub(corner(i + 1), corner(i)));
      return add(sum, mul(push, 0.55 * (1 - Math.exp(-age * 16)) * Math.exp(-age * 4)));
    }, none);
  const thrown = (t: number) => Math.max(0, t - launch);
  const rival = fighter("rival", (t) => ({
    at: add(add(middle, struck(t)), [0, 34 * thrown(t) ** 0.8, -14 * thrown(t)]),
    turn: [
      2.4 + number(beats.hits.map((at, i) => [at + 0.1, i * 1.9, "rest"] as const))(t),
      thrown(t) ? -1.1 : -0.15,
      0.3 * Math.sin(t * 9),
    ],
    pose: beaten(t),
  }));
  const beaten = posture([
    [beats.blitz, poses.guard],
    ...beats.hits.flatMap((at, i): Key<Pose>[] => [
      [
        at,
        [poses.guard, flip.reel, poses.fold, poses.reel, flip.reel, poses.fold][i] ?? poses.reel,
        "both",
      ],
      [
        at + 0.09,
        [poses.reel, poses.fold, flip.reel, poses.fold, poses.reel, flip.reel][i] ?? poses.reel,
        "rest",
      ],
    ]),
    [launch, poses.fold, "both"],
    [launch + 0.12, poses.limp, "rest"],
  ]);
  const hero = fighter("hero", (t) => {
    const at = way(t);
    const flight = sub(way(t + 0.012), way(t - 0.012));
    const target = sub(rival.part(t, "chest"), add(at, [0, 0.2, 0]));
    const close = Math.max(
      0,
      ...beats.hits.map((hit) => Math.exp(-(((t - hit - 0.015) / 0.05) ** 2))),
    );
    const up = ramp(t, launch - 0.1, launch - 0.02);
    const ahead = lerp(lerp(unit(flight), unit(target), Math.max(close, up)), [0.3, 0, -1], up);
    return { at, turn: facing(size(ahead) > 0.01 ? ahead : [0, 0, 1]), pose: move(t) };
  });
  const fight = fx.exchange([
    ...beats.hits.map((at, i) => ({
      at,
      where: lerp(rival.part(at, "chest"), hero.part(at, "chest"), 0.35),
      way: unit(sub(corner(i + 1), corner(i))),
      tint: glory,
      force: 0.95,
    })),
    { at: launch, where: rival.part(launch, "belly"), way: [0, 1, -0.2], tint: glory, force: 2 },
  ]);
  const view = once((t) => {
    const a = 0.1 + (t - beats.blitz) * 0.8;
    const after = smooth(ramp(t, launch + 0.03, launch + 0.28));
    const far = mix(mix(4.2, 3.1, ramp(t, beats.blitz, launch)), 5.2, after);
    const eye = add(middle, [Math.sin(a) * far, mix(0.3, -2.6, after), Math.cos(a) * far]);
    return look(
      eye,
      lerp(add(middle, mul(struck(t), 0.5)), rival.part(t, "hips"), after * 0.42),
      mix(-0.3, 0.35, ramp(t, beats.blitz, launch)) * (1 - after),
      0.5,
      add(fight.jolt(t, 0.1), rumble(t, 0.02)),
    );
  });
  return {
    camera: view,
    focus: () => middle,
    rise: () => [0, 1.5, 0],
    fade: 3.4,
    light: (t) => ({
      ...night,
      lamps: [
        ...fight.lamps(t).slice(0, 3),
        { at: hero.part(t, "chest"), reach: 1, tint: dim(glory, 1.2) },
      ],
    }),
    actors: (t) => [
      blazing(hero.body, {
        face: "blaze",
        trail: { count: 4, every: 0.012, tint: dim(glory, 0.3) },
        smear: 1.2,
      }),
      {
        role: "rival",
        body: rival.body,
        face: "shock",
        wind: [0, 1, 0],
        glow: stamped(t, launch) ? white : dim(crimson, 0.1),
        aura: { tint: dim(crimson, 0.1), wide: 0.014 },
      },
    ],
    back: (t) => {
      if (stamped(t, launch)) return;
      b.sky({
        ...abyss,
        uStorm: 0.8,
        uDrift: [t * 0.15, 0, t * 0.1],
        uFlare: dim(violet, 0.08 + 0.3 * pulse(t, launch, 0.4)),
      });
    },
    drift: (t) => {
      b.line(
        Array.from({ length: 7 }, (_, i) => way(t - 0.036 + i * 0.006)),
        () => 0.12,
        dim(glory, 0.55),
        0.3,
      );
    },
    front: (t) => {
      if (stamped(t, launch)) return;
      const trace = Array.from({ length: 48 }, (_, i) => way(Math.max(beats.blitz, t - i * 0.006)));
      b.line(trace, (k) => 0.19 * alight(k), dim(glory, 0.5), 0, 1.2);
      b.line(trace, (k) => 0.06 * alight(k), white, 1, 0.8);
      fx.crackle(
        t,
        7,
        0.12,
        (seed) => {
          const at = way(t - rand(seed) * 0.4);
          return [at, add(at, [rand(seed + 1) - 0.5, rand(seed + 2) - 0.5, rand(seed + 3) - 0.5])];
        },
        0.018,
        glory,
      );
      fx.tail(t, (s) => rival.part(Math.max(launch, s), "hips"), 0.25, 0.3, crimson);
      // High up he goes off like a firework.
      const burst = rival.part(launch + 0.16, "hips");
      const age = t - launch - 0.16;
      fx.blast(t, launch + 0.16, burst, 8, fire, 0.5);
      if (age > 0)
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4;
          const far = (5 + 9 * rand(i + 70)) * (1 - Math.exp(-age * 14));
          const to = add(burst, [Math.cos(a) * far, Math.sin(a) * far, 0]);
          b.line(
            [0.12, 0.5, 1].map((k) => lerp(burst, to, k)),
            (k) => 0.34 * Math.exp(-age * 7) * (1 - k) * (0.3 + k * 1.8),
            i % 3 ? glory : white,
          );
        }
      fight.show(t);
    },
    film: (t) => {
      const film = fight.film(t, (p) => seen(view(t), p));
      return {
        ...film,
        lines: Math.max(0.2, film.lines ?? 0),
        lineTint: [2.4, 1.9, 1.1],
        ...(stamped(t, launch) ? { ...page, dark: [0.16, 0.05, 0] } : {}),
      };
    },
  };
};

const blood: RGB = [2.4, 0.012, 0.04];
const ruin = {
  uKind: 0,
  uHot: [4, 1.5, 1],
  uCool: blood,
  uDeep: [0.02, 0, 0.02],
  uCore: -0.7,
} as const;

/** What the rival gathers above him. */
export const doom = ({ b, fx, look, seen }: Scene): Shot => {
  const [from, to] = [beats.charge, beats.answer];
  const k = (s: number) => ramp(s, from, to);
  const place: V = [0, 80, 0];
  const move = posture([
    [from - 0.1, poses.limp],
    [from + 0.16, poses.heave, "out"],
  ]);
  const rival = fighter(
    "rival",
    (s) => ({
      at: add(place, [0, 0.05 * Math.sin(s * 9), 0]),
      turn: [0.15, 0.12, 0],
      pose: move(s),
    }),
    2,
  );
  const swell = (s: number) => 0.2 + 2.5 * k(s) ** 1.3;
  const ball = (s: number): V => add(place, [0, 1.25 + swell(s) * 1.06, 0]);
  const view = once((s) =>
    look(
      add(place, lerp([1.3, -0.9, 2.9], [1.8, -1.6, 5.6], smooth(k(s)))),
      add(place, [0, mix(0.5, 1.75, smooth(k(s))), 0]),
      mix(0.2, -0.1, k(s)),
      0.52,
      rumble(s, 0.02 + 0.05 * k(s)),
    ),
  );
  return {
    camera: view,
    focus: () => place,
    rise: () => [0, 7, 0],
    fade: 3,
    light: (s) => ({
      ...night,
      sunTint: [0.5, 0.4, 0.6],
      lamps: [
        { at: ball(s), reach: 2 + swell(s) * 3, tint: dim(crimson, 1.2) },
        { at: add(place, [-1.4, -1, -1]), reach: 1.4, tint: dim(violet, 1) },
      ],
    }),
    actors: () => [
      {
        role: "rival",
        body: rival.body,
        face: "rage",
        jaw: 0.012,
        lift: 0.06,
        wind: [2, 8, -3],
        glow: dim(crimson, 0.14),
        aura: { tint: dim(crimson, 0.24), wide: 0.05 },
      },
    ],
    back: (s) =>
      b.sky({
        ...storm,
        uHaze: hex("#6a1020"),
        uCloudLit: hex("#7c1a30"),
        uStorm: 2.2,
        uCover: 0.95,
        uDrift: [s * 0.05, 0, 0],
        uFlare: dim(blood, 0.05 + 0.1 * k(s)),
      }),
    front: (s) => {
      b.sparks(220, {
        uFrom: ball(s),
        uAge: s,
        uMode: 1,
        uSpread: 7,
        uSpeed: 1.6,
        uHot: [3.6, 1.6, 1.4],
        uCool: crimson,
        uSize: 0.016,
        uShutter: 0.05,
      });
      b.orb(ball(s), swell(s), ruin);
      for (let i = 0; i < 3; i++) {
        const x = (s - from) / 0.24 + i / 3;
        const age = x - Math.floor(x);
        b.ring(ball(s), [Math.sin(i * 2), 1, Math.cos(i * 2)], swell(s) * (2.6 - 1.5 * age), {
          uHot: white,
          uCool: crimson,
          uWide: 0.12,
          uPower: age * 0.8,
        });
      }
      fx.crackle(
        s,
        9,
        0.15,
        (seed) => {
          const a = rand(seed) * 6.28;
          const r = swell(s) * (1.8 + rand(seed + 1) * 1.4);
          return [
            add(ball(s), [Math.cos(a) * swell(s), Math.sin(a) * swell(s), 0.2]),
            add(ball(s), [Math.cos(a + 0.5) * r, Math.sin(a + 0.5) * r, 0]),
          ];
        },
        0.045,
        crimson,
        0.2,
      );
    },
    film: (s) => ({
      center: seen(view(s), ball(s)),
      lines: 0.3 + 0.3 * k(s),
      lineTint: [2.4, 0.6, 1],
      split: 0.006 + 0.01 * k(s),
    }),
  };
};

/** What the hero holds against it. */
export const answer = ({ b, fx, low, look, seen }: Scene): Shot => {
  const [from, to] = [beats.answer, beats.fire];
  const k = (t: number) => ramp(t, from, to);
  const hero = fighter(
    "hero",
    () => ({ at: [0, floor + 0.72, 0], turn: none, pose: poses.cup }),
    2,
  );
  const hands = (t: number) =>
    add(lerp(hero.part(t, "handR"), hero.part(t, "handL"), 0.5), [0.06, 0.02, 0.08]);
  const view = once((t) =>
    look(
      lerp([1.6, floor + 0.35, 2.9], [0.7, floor + 0.5, 1.95], smooth(k(t))),
      lerp([0, floor + 0.9 + 0.5 * low, 0], [-0.12, floor + 0.95 + 0.2 * low, 0], smooth(k(t))),
      mix(-0.12, 0.16, k(t)),
      0.46,
      rumble(t, 0.02 + 0.05 * k(t)),
    ),
  );
  return {
    camera: view,
    focus: () => [0, floor + 0.8, 0],
    rise: () => [0, 6, 0],
    fade: 2.8,
    light: (t) => ({
      ...night,
      sunTint: dim(night.sunTint, 0.6),
      lamps: [
        { at: hands(t), reach: 0.3 + 0.9 * k(t), tint: dim(cyan, 1 + k(t)) },
        { at: [0.8, floor + 1.2, -0.9], reach: 1.4, tint: dim(glory, 1.1) },
      ],
    }),
    actors: () => [
      blazing(hero.body, { face: "burning", aura: { tint: dim(glory, 0.24), wide: 0.05 } }),
    ],
    back: (t) => {
      wasteland(b, t, [6.2, -floor], dim(cyan, 0.5 + 0.8 * k(t)), dim(crimson, 0.14));
      b.shadow("hero", hero.body(t), add(hands(t), [-0.6, 2, -1.7]), floor, gloom);
      loose(b, t - from + 0.9);
    },
    front: (t) => {
      const at = hands(t);
      b.sparks(420, {
        uFrom: at,
        uAge: t,
        uMode: 1,
        uSpread: 2.4,
        uSpeed: 2,
        uHot: white,
        uCool: cyan,
        uSize: 0.01,
        uShutter: 0.05,
      });
      b.orb(at, 0.05 + 0.17 * k(t) + 0.012 * wobble(t * 22, 6), {
        uKind: 0,
        uHot: white,
        uCool: cyan,
        uDeep: [0.05, 0.3, 1.6],
      });
      for (let i = 0; i < 8; i++) {
        const a = 3.4 + 1.5 * Math.sin(i * 2.4 + t * 1.7);
        const reach = (0.8 + 1.6 * rand(i)) * (0.4 + k(t)) * (0.8 + 0.3 * wobble(t * 11, i * 7));
        b.line(
          [
            at,
            add(
              at,
              add(mul(view(t).right, Math.cos(a) * reach), mul(view(t).up, Math.sin(a) * reach)),
            ),
          ],
          (x) => 0.02 * (1 - x) * (0.4 + k(t)),
          i % 2 ? cyan : white,
        );
      }
      fx.crackle(
        t,
        9,
        0.12,
        (seed) => [
          at,
          add(at, [
            -0.2 - rand(seed) * 1.4,
            (rand(seed + 1) - 0.7) * 1.6,
            (rand(seed + 2) - 0.3) * 1.4,
          ]),
        ],
        0.014,
        cyan,
        0.4,
      );
    },
    film: (t) => ({
      center: seen(view(t), hands(t)),
      lines: 0.25 + 0.5 * k(t),
      lineTint: [1, 1.9, 2.6],
      split: 0.006 + 0.014 * k(t),
      blur: 0.02 * k(t),
      flash: dim([1, 2, 3], 0.5 * ramp(t, to - 0.08, to) ** 2),
    }),
  };
};

/** When the hero's light reaches the rival. */
export const swallow = 15.95;

/** Where the 2 forces meet, from 0 at the hero to 1 at the rival. */
const front = number([
  [beats.fire, 0],
  [beats.meet, 0.68, "line"],
  [14.75, 0.5, "out"],
  [15.19, 0.34, "both"],
  [15.56, 0.4, "both"],
  [beats.surge, 0.46, "both"],
  [swallow, 0.86, "in"],
]);
const reach = 58;
const doomed = 6;

/** Everything he has left leaves his hands. */
export const release = ({ b, fx, low, upward, look, seen }: Scene): Shot => {
  const hero = fighter(
    "hero",
    (t) => ({
      at: [0, floor + 0.72, -0.5 * (1 - Math.exp(-(t - beats.fire) * 6))],
      turn: none,
      pose: posture([
        [beats.fire - 0.05, poses.cup],
        [beats.fire + 0.05, poses.aim, "hit"],
      ])(t),
    }),
    3,
  );
  const hands = (t: number) =>
    add(lerp(hero.part(t, "handR"), hero.part(t, "handL"), 0.5), mul(upward, 0.18));
  const view = once((t) => {
    const back = 1 - Math.exp(-(t - beats.fire) * 5);
    return look(
      [mix(1.5, 2.5, back), floor + mix(0.7, 0.95, back), mix(2.2, 2.9, back)],
      [0, floor + mix(1.3, 1.75, back) + 0.5 * low, mix(0.2, 0.45, back)],
      mix(0.1, -0.2, back),
      0.52,
      rumble(t, 0.05 + 0.1 * pulse(t, beats.fire, 0.4)),
    );
  });
  return {
    camera: view,
    focus: () => [0, floor + 1, 0],
    rise: () => mul(upward, -9),
    fade: 3,
    light: (t) => ({
      ...night,
      sunTint: dim(night.sunTint, 0.5),
      lamps: [
        { at: hands(t), reach: 1.2, tint: dim(cyan, 1) },
        { at: add(hands(t), mul(upward, 5)), reach: 14, tint: dim(cyan, 0.6) },
        { at: [-0.8, floor + 1, -1.4], reach: 1.4, tint: dim(glory, 1) },
      ],
    }),
    actors: () => [
      blazing(hero.body, {
        face: "blaze",
        jaw: 0.02,
        wind: mul(upward, -14),
        aura: { tint: dim(glory, 0.26), wide: 0.07 },
      }),
    ],
    back: (t) => {
      const age = t - beats.fire;
      wasteland(b, t, [6.2, -floor], dim(cyan, 1.4), dim(cyan, 0.16));
      b.shadow("hero", hero.body(t), add(hands(t), [-0.4, 1.6, -1.6]), floor, gloom);
      b.smoke(34, {
        ...dust,
        uMode: 1,
        uFrom: [0, floor + 0.6, 0],
        uAge: age,
        uSeed: 16,
        uSpread: 2,
        uSpeed: 26,
        uSize: 1.3,
        uLift: 1,
        uLife: 1.8,
        uHot: dim(cyan, 0.3),
      });
      b.rocks(60, {
        ...stone,
        uFrom: [-1.2, floor, -1.8],
        uWay: [-1.6, 0.5, -1.8],
        uAge: age,
        uSeed: 18,
        uSpeed: 22,
        uFall: 16,
        uSpread: 1.6,
        uSize: [0.5, 0.42, 0.46],
      });
    },
    front: (t) => {
      const age = t - beats.fire;
      const from = hands(t);
      fx.beam(t, from, add(from, mul(upward, 1 + 170 * age)), 0.3 + 0.05 * wobble(t * 18, 3), cyan);
      b.orb(from, 0.24 + 0.2 * pulse(t, beats.fire, 0.4), {
        uKind: 0,
        uHot: white,
        uCool: cyan,
        uDeep: [0.05, 0.3, 1.6],
        uPower: 0.7,
      });
      for (let i = 0; i < 6; i++) {
        const x = age * 3.4 - i / 6;
        if (x <= 0) continue;
        const k = x - Math.floor(x);
        b.ring(add(from, mul(upward, 0.4 + k * 14)), upward, 0.7 + k * 3.6, {
          uHot: white,
          uCool: cyan,
          uWide: 0.35,
          uPower: (1 - k) ** 2,
        });
      }
      b.sparks(420, {
        uFrom: from,
        uTo: add(from, mul(upward, 16)),
        uAge: t,
        uMode: 4,
        uSpread: 2.6,
        uSpeed: 3,
        uHot: white,
        uCool: cyan,
        uSize: 0.016,
        uShutter: 0.04,
      });
      fx.crackle(
        t,
        8,
        0.12,
        (seed) => {
          const a = rand(seed) * 6.28;
          return [
            from,
            add(from, [Math.cos(a) * 2.4, Math.sin(a) * 1.6 - 0.4, rand(seed + 1) - 0.8]),
          ];
        },
        0.035,
        cyan,
      );
    },
    film: (t) => ({
      center: seen(view(t), hands(t)),
      lines: 0.35 + 0.5 * pulse(t, beats.fire, 0.4),
      lineTint: [1, 2, 2.8],
      blur: 0.02 + 0.2 * pulse(t, beats.fire, 0.25),
      split: 0.01 + 0.03 * pulse(t, beats.fire, 0.4),
      glow: 0.15,
      flash: dim([1.4, 2.6, 3.4], 0.35 * pulse(t, beats.fire, 0.09)),
    }),
  };
};

const strong = (t: number) => 1 + 1.3 * smooth(ramp(t, beats.surge - 0.06, beats.surge + 0.1));

/** Force against force, as big as the sky. `side` is where the camera hangs. */
export const struggle = (
  { b, fx, tall, upward, look, seen }: Scene,
  from: number,
  to: number,
  side: 1 | -1,
): Shot => {
  const hero = fighter(
    "hero",
    () => ({ at: [0, floor + 0.72, 0], turn: none, pose: poses.aim }),
    2,
  );
  const clashAt = (t: number) => add([0, floor + 1.6, 0], mul(upward, reach * front(t)));
  const ball = (t: number) => add(clashAt(t), mul(upward, doomed * 0.9));
  const rival = fighter(
    "rival",
    (t) => ({
      at: add(ball(t), mul(upward, doomed + 1.5)),
      turn: facing(mul(upward, -1)),
      pose: poses.fire,
    }),
    2,
  );
  const view = once((t) => {
    const k = ramp(t, from, to);
    const a = side * mix(1.5, 1.05, k);
    const middle = mul(upward, reach * 0.47);
    const far = (tall ? 33 : 36) * mix(1.08, 0.94, smooth(k));
    return look(
      add(middle, [Math.sin(a) * far, mix(-6, 2, k), Math.cos(a) * far]),
      middle,
      side * mix(0.08, -0.06, k),
      0.5,
      rumble(t, 0.02 + 0.05 * ramp(t, beats.surge - 0.1, beats.surge)),
    );
  });
  const [aside, over] = [unit(cross(upward, [1, 0, 0])), [1, 0, 0] as V];
  return {
    camera: view,
    focus: clashAt,
    rise: () => [0, 14, 0],
    fade: 2.4,
    light: (t) => ({
      ...night,
      far: 260,
      sunTint: dim(night.sunTint, 0.6),
      lamps: [
        { at: clashAt(t), reach: 160 * strong(t), tint: dim(cyan, 0.6 * strong(t)) },
        { at: ball(t), reach: 200, tint: dim(crimson, 0.9) },
        { at: [0, 2, 0], reach: 16, tint: dim(cyan, 1) },
      ],
    }),
    actors: () => [
      blazing(hero.body, { aura: { tint: dim(glory, 0.4), wide: 0.5 }, wind: mul(upward, -14) }),
      {
        role: "rival",
        body: rival.body,
        face: "rage",
        wind: mul(upward, 9),
        glow: dim(crimson, 0.4),
        aura: { tint: dim(crimson, 0.4), wide: 0.5 },
      },
    ],
    back: (t) => {
      wasteland(
        b,
        t,
        [7 + 5 * strong(t), 1.6 * strong(t)],
        dim(cyan, 1.6 * strong(t)),
        dim(cyan, 0.08 * strong(t)),
        [side * 34, 33],
      );
      b.rocks(70, {
        ...stone,
        uMode: 2,
        uFrom: none,
        uAge: t - beats.fire + 0.5,
        uSeed: 20,
        uSpeed: 6,
        uSpread: 24,
        uFloor: -0.5,
        uSize: [1.5, 1.3, 1.4],
      });
      b.smoke(30, {
        uLit: hex("#a8716a"),
        uShade: hex("#6a4460"),
        uMode: 1,
        uFrom: [0, 0.5, 0],
        uAge: (t - from) * 0.8 + 0.12,
        uSeed: 21,
        uSpread: 5,
        uSpeed: 34,
        uSize: 2.6,
        uLift: 2,
        uLife: 1.6,
        uHot: dim(cyan, 0.2),
      });
    },
    front: (t) => {
      const at = clashAt(t);
      const much = strong(t);
      fx.beam(t, [0, floor + 1.6, 0.4], at, 1.15 * much * (1 + 0.1 * wobble(t * 20, 4)), cyan);
      b.orb(ball(t), doomed * (1 + 0.04 * wobble(t * 17, 9)), ruin);
      // What does not get through runs off around the ball.
      for (let i = 0; i < 11; i++) {
        const a = i * 0.571 + 0.3 * Math.sin(t * 5 + i);
        const out = add(mul(aside, Math.cos(a)), mul(over, Math.sin(a)));
        const bow = 1.5 + 0.7 * wobble(t * 8, i * 11);
        b.line(
          Array.from({ length: 9 }, (_, j) => {
            const turned = (j / 8) * bow;
            const r = doomed * (1.05 + 0.5 * (j / 8) ** 2);
            return add(
              at,
              add(mul(out, Math.sin(turned) * r), mul(upward, (1 - Math.cos(turned)) * r - 0.6)),
            );
          }),
          (x) => 0.8 * much * (1 - x) ** 0.8,
          i % 3 ? cyan : white,
          0.6,
          1.2,
        );
      }
      b.orb(at, 1.3 * much * (1 + 0.15 * wobble(t * 23, 2)), {
        uKind: 0,
        uHot: white,
        uCool: cyan,
        uDeep: cyan,
        uPower: 0.7,
      });
      const k = (t / 0.3) % 1;
      b.ring(at, upward, 3 + 20 * k, {
        uHot: white,
        uCool: cyan,
        uWide: 0.4,
        uPower: (1 - k) ** 2 * 0.8,
      });
      // The land behind goes up in flames.
      for (const [when, away, z, big] of [
        [14.48, 14, 15, 9],
        [14.64, 22, -12, 12],
        [14.82, 30, 5, 15],
        [15, 13, -17, 10],
        [15.5, 15, 14, 10],
        [15.62, 23, -11, 13],
        [15.74, 31, 6, 16],
        [15.84, 14, -18, 11],
      ] as const)
        fx.blast(t, when, [-side * away, 0.5, z], big, fire, 1.5);
      for (let i = 0; i < 3; i++) {
        const x = t / 0.3 + i / 3;
        b.sparks(200, {
          uFrom: at,
          uAge: (x - Math.floor(x)) * 0.6 + 0.02,
          uSeed: Math.floor(x) * 3 + i,
          uWay: mul(upward, -0.5),
          uHot: white,
          uCool: i % 2 ? crimson : cyan,
          uSpeed: 60,
          uDrag: 2,
          uFall: 12,
          uLife: 0.8,
          uSize: 0.16,
          uShutter: 0.03,
        });
      }
      fx.crackle(
        t,
        9,
        0.16,
        (seed) => {
          const a = rand(seed) * 6.28;
          const far = add(mul(aside, Math.cos(a) * 17), mul(over, Math.sin(a) * 17));
          return [at, add(at, add(far, mul(upward, (rand(seed + 1) - 0.6) * 16)))];
        },
        0.28,
        cyan,
        0.35,
      );
    },
    film: (t) => ({
      center: seen(view(t), clashAt(t)),
      lines: 0.12 + 0.3 * ramp(t, beats.surge, beats.surge + 0.2),
      split: 0.008 + 0.01 * strong(t),
      glow: 0.17,
      blur: 0.03 * (strong(t) - 1),
      flash: dim([1.4, 2.6, 3.4], 0.5 * ramp(t, swallow - 0.08, swallow) ** 2),
    }),
  };
};

/** The light takes the rival with it. */
export const swallowed = ({ b, look }: Scene): Shot => {
  const k = (t: number) => ramp(t, swallow, beats.silence);
  const place: V = [0, 70, 0];
  const move = posture([
    [swallow - 0.02, poses.fire],
    [swallow + 0.13, poses.perish, "out"],
  ]);
  const rival = fighter(
    "rival",
    (t) => ({
      at: add(place, [0, 0.35 * k(t), 0]),
      turn: [0.6 - 0.45 * k(t), -0.05 - 0.2 * k(t), 0.12 - 0.3 * k(t)],
      pose: move(t),
    }),
    3,
  );
  const view = once((t) =>
    look(
      add(place, [0.5, -0.5, 2.7 + 0.7 * k(t)]),
      add(place, [0, 0.25, 0]),
      mix(0.24, 0.1, k(t)),
      0.46,
      rumble(t, 0.09),
    ),
  );
  return {
    camera: view,
    focus: () => place,
    rise: () => [0, 16, 0],
    light: () => ({
      ...night,
      sunTint: [0.02, 0.02, 0.03],
      skyTint: [0.02, 0.02, 0.04],
      lamps: [],
    }),
    actors: (t) => [
      {
        role: "rival",
        body: rival.body,
        face: "shock",
        wind: [3, 15, -6],
        smear: 0,
        gone: 1.3 * k(t) ** 1.6 - 0.15,
        aura: { tint: dim(cyan, 0.3), wide: 0.05 },
      },
    ],
    back: () => {},
    front: (t) => {
      b.orb(add(place, [0, mix(-6.5, -0.6, k(t)), -2.6]), 4.6, {
        uKind: 0,
        uHot: white,
        uCool: cyan,
        uDeep: [0.4, 1.6, 3.4],
      });
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 0.62 + 0.2 * Math.sin(t * 13 + i * 3);
        b.line(
          [
            add(place, [x * 1.4, -7, -1.8]),
            add(place, [x, 0, -1.8]),
            add(place, [x * 0.8, 9, -1.8]),
          ],
          () => 0.3 * (0.4 + k(t)) * (0.7 + 0.5 * wobble(t * 19, i * 7)),
          i % 2 ? cyan : white,
          1,
          2,
        );
      }
      b.sparks(420, {
        uFrom: add(place, [0, 1, 0]),
        uAge: t,
        uMode: 3,
        uWay: [0, 1, 0],
        uHot: white,
        uCool: cyan,
        uSpeed: 4,
        uDrag: 14,
        uSpread: 3,
        uSize: 0.024,
        uShutter: 0.03,
      });
    },
    film: (t) => ({
      lines: 0.3,
      lineTint: [1.2, 2.2, 3],
      split: 0.012,
      glow: 0.012,
      ink: 0.94 * smooth(ramp(t, swallow + 0.02, swallow + 0.09)),
      inkAt: 0.76,
      paper: [1, 1, 1],
      dark: [0.02, 0.03, 0.12],
      flash: dim([1, 1, 1], 5 * ramp(t, beats.silence - 0.06, beats.silence) ** 2),
    }),
  };
};

const sinking = (t: number) => ramp(t, beats.silence, beats.nova);

/** Not a sound, only a point. */
export const silence = ({ b, look }: Scene): Shot => {
  return {
    still: true,
    camera: (t) => look([0, 0, 4], none, 0, 0.46, rumble(t, 0.02 * sinking(t) ** 4)),
    focus: () => none,
    light: () => night,
    actors: () => [],
    back: () => {},
    front: (t) => {
      const shut = 1 - sinking(t);
      b.orb(none, 0.035 + 2.6 * shut ** 7, {
        uKind: 0,
        uHot: white,
        uCool: cyan,
        uDeep: violet,
        uPower: 0.7 + 0.3 * sinking(t),
      });
      b.line(
        [[-2.4 * shut ** 2 - 0.4, 0, 0], none, [2.4 * shut ** 2 + 0.4, 0, 0]],
        (x) => 0.014 * (1 - Math.abs(x * 2 - 1)),
        white,
      );
      b.sparks(300, {
        uFrom: none,
        uAge: t,
        uMode: 1,
        uSpread: 2.6,
        uSpeed: 2.6,
        uHot: white,
        uCool: cyan,
        uSize: 0.009,
        uShutter: 0.05,
      });
    },
    film: (t) => ({ flash: dim([1, 1, 1], 5 * Math.exp(-(t - beats.silence) * 60)) }),
  };
};

const sinceNova = (t: number) => t - beats.nova;
/** How far the fire has come: at one blow, then faster and faster until it swallows everything. */
const wide = (t: number) => {
  const x = sinceNova(t);
  return 52 * (1 - Math.exp(-x * 6)) + 135 * x ** 3;
};
/** The last rocks still standing: where, how big and when the fire gets there. */
const mesas = (
  [
    [-34, 26, 15, 46],
    [27, 38, 12, 58],
    [-13, 62, 9, 34],
    [44, 66, 14, 66],
    [-46, 74, 13, 60],
    [-3, 97, 7, 38],
    [39, 104, 6, 27],
  ] as const
).map(([x, z, thick, high]) => {
  let hit = beats.nova;
  while (wide(hit) * 1.14 < Math.hypot(x, z)) hit += 0.004;
  return { at: [x, z] as const, size: [thick, high, thick] as const, hit };
});

/** Then the horizon goes. */
export const nova = ({ b, fx, low, look, seen }: Scene): Shot => {
  const heart: V = [0, 16, 0];
  const view = once((t) => {
    const x = sinceNova(t);
    const back = 1 - Math.exp(-x * 1.7);
    return look(
      [mix(18, 34, back), mix(6, 12, back), mix(105, 178, back)],
      [0, mix(24, 44, back) + mix(10, 30, back) * low, 0],
      mix(0.05, -0.12, back),
      0.52,
      rumble(t, 0.02 + 0.09 * pulse(t, beats.nova + 0.05, 1) + 0.07 * ramp(x, 0.4, 1) ** 2),
    );
  });
  return {
    camera: view,
    focus: () => heart,
    light: (t) => ({
      ...night,
      far: 520,
      // The fire is the only sun left.
      sun: unit([0.15, 0.5, -1]),
      sunTint: dim(night.sunTint, 0.7),
      lamps: [
        { at: [0, 40, 0], reach: 5200 * (1 - Math.exp(-sinceNova(t) * 4)), tint: [3, 1.7, 0.7] },
        { at: [60, 90, 120], reach: 9000, tint: [0.16, 0.14, 0.4] },
      ],
    }),
    actors: () => [],
    still: true,
    back: (t) => {
      const x = sinceNova(t);
      const r = wide(t);
      wasteland(b, t, [40, 5], dim(gold, 2), dim(fire[2], 0.12 + 0.3 * Math.exp(-x * 3)));
      for (const [i, { at, size: big, hit }] of mesas.entries()) {
        const age = Math.max(0, t - hit);
        const out = unit([at[0], 0, at[1]]);
        b.spire([at[0] + out[0] * 14 * age, -3 - 26 * age * age, at[1] + out[2] * 14 * age], big, {
          ...stone,
          uAge: 1.1 * age,
          uWay: [out[2], 0, -out[0]],
        });
        if (!age) continue;
        for (const part of [0.25, 0.7])
          b.rocks(24, {
            ...stone,
            uFrom: [at[0], big[1] * part, at[1]],
            uWay: mul(out, 0.9),
            uAge: age,
            uSeed: 60 + i + part,
            uSpeed: 130,
            uFall: 60,
            uSpread: 2.6,
            uFloor: -20,
            uSize: [5, 4, 4.6],
          });
      }
      b.smoke(70, {
        uMode: 4,
        uFrom: [0, -4, 0],
        uTo: [r, r * 0.9, r],
        uLow: 0,
        uAge: 0.3 + x,
        uSeed: 5,
        uSpeed: 40,
        uSize: r * 0.26,
        uLift: 0,
        uLife: 6.5,
        uFire: 1.12 + 1.8 * Math.exp(-x * 4),
        uFlames: fire.flat(),
        uLit: dim(fire[3], 0.4),
        uShade: dim(fire[3], 0.1),
      });
      b.smoke(90, {
        uLit: hex("#e0a07a"),
        uShade: hex("#4a2848"),
        uMode: 1,
        uFrom: none,
        uAge: 1 + x,
        uSeed: 90,
        uSpread: r,
        uSpeed: r * 0.35,
        uSize: 3 + r * 0.07,
        uLift: 2,
        uLife: 9,
      });
      // The ground gives way before the fire is there.
      b.rocks(90, {
        ...stone,
        uMode: 2,
        uFrom: [14, 0, 96],
        uAge: Math.max(0, x - 0.16),
        uSeed: 33,
        uSpeed: 30,
        uSpread: 38,
        uFloor: -2,
        uSize: [2.8, 2.2, 2.5],
      });
    },
    front: (t) => {
      const x = sinceNova(t);
      const r = wide(t);
      b.orb(heart, r * 1.5, { uKind: 1, uHot: white, uCool: gold, uPower: Math.exp(-x * 2) });
      for (const [delay, speed, tint] of [
        [0, 3, cyan],
        [0.14, 2.2, gold],
      ] as const)
        b.ring([0, 5, 0], [0.04, 1, 0.03], 330 * (1 - Math.exp(-(x - delay) * speed)), {
          uHot: white,
          uCool: tint,
          uWide: 0.26,
          uPower: Math.exp(-(x - delay) * 1.9),
        });
      fx.beam(t, [0, -4, 0], [0, 420, 0], 13 * Math.exp(-x * 2.4) + 2, dim(cyan, 0.8));
      b.sparks(420, {
        uFrom: heart,
        uAge: x,
        uSeed: 35,
        uHot: white,
        uCool: gold,
        uSpeed: 260,
        uDrag: 1.4,
        uFall: 26,
        uLife: 2,
        uSize: 1.1,
      });
      fx.crackle(
        t,
        8,
        0.2,
        (seed) => {
          const a = rand(seed) * 3.14;
          const at: V = [Math.cos(a) * r, Math.sin(a) * r * 0.9, r * 0.2];
          return [
            at,
            add(at, [Math.cos(a) * 60, Math.sin(a) * 50 + (rand(seed + 1) - 0.5) * 40, 0]),
          ];
        },
        1.5 * Math.exp(-x * 1.2),
        cyan,
        0.4,
      );
    },
    film: (t) => {
      const x = sinceNova(t);
      const at = seen(view(t), heart);
      return {
        center: at,
        blur: 0.05 + 0.2 * Math.exp(-x * 5) + 0.1 * ramp(x, 0.6, 1) ** 2,
        split: 0.008 + 0.04 * Math.exp(-x * 5),
        lines: 0.6 * Math.exp(-x * 2.4) + 0.5 * ramp(x, 0.6, 1),
        rings: [
          [...at, 3.6 * (1 - Math.exp(-x * 2.2)), 1.6 * Math.max(0, 1 - x) ** 2],
          [...at, 3 * (1 - Math.exp(-Math.max(0, x - 0.14) * 2.2)), 1.2 * Math.max(0, 1 - x) ** 2],
        ],
        glow: 0.16,
        flash: add(
          dim([1, 1, 1], 3 * Math.exp(-x * 24)),
          dim([3, 1.7, 0.7], ramp(t, beats.dive - 0.12, beats.dive) ** 2),
        ),
      };
    },
  };
};

/** Out of the fire, straight at whoever is watching. */
export const dive = ({ b, fx, half, tall, look }: Scene): Shot => {
  const eye: V = [0, 30, 0];
  const lens = 0.6;
  const { smash } = beats;
  const [px, py] = screen;
  const close = 0.42;
  const goal: V = [px * close * lens, 30 + py * close * lens, -close];
  const way = unit([0.26, -0.4, 1]);
  const turn = facing(way, 0.12);
  const held = embody(posed(none, turn), poses.lance).frames[bones.handR]?.o ?? none;
  const move = posture([
    [smash - 0.16, poses.dash],
    [smash, poses.lance, "in"],
  ]);
  const after = (t: number) => Math.max(0, t - smash);
  /** The fire is right behind him. */
  const heart = add(eye, mul(way, -60));
  const hero = fighter(
    "hero",
    (t) => ({
      at: add(
        sub(goal, mul(held, 1.08)),
        mul(
          way,
          -17 * (1 - ramp(t, beats.dive - 0.06, smash)) ** 1.7 +
            0.02 * (1 - Math.exp(-after(t) * 6)),
        ),
      ),
      turn,
      pose: move(t),
    }),
    1.5,
  );
  const view = once((t) =>
    look(
      eye,
      [0, 30, -1],
      mix(0.3, 0, smooth(ramp(t, beats.dive, smash))),
      lens,
      rumble(
        t,
        0.03 * ramp(t, beats.dive, smash) +
          0.16 * pulse(t, smash, 0.35) +
          0.05 * ramp(t, smash + 0.2, beats.shatter) ** 2,
      ),
    ),
  );
  return {
    camera: view,
    focus: (t) => hero.part(t, "hips"),
    rise: () => mul(way, -20),
    fade: 3,
    light: (t) => ({
      ...night,
      sunTint: [0.9, 0.8, 0.75],
      lamps: [
        { at: add(hero.part(t, "hips"), [-0.8, 0.6, 0.3]), reach: 1.6, tint: dim(cyan, 1) },
        { at: hero.part(t, "chest"), reach: 10, tint: dim(glory, 0.8) },
        { at: heart, reach: 2600, tint: [3, 1.1, 0.3] },
        {
          at: add(goal, [0, 0, 0.1]),
          reach: 0.12,
          tint: dim(white, 1.2 * pulse(t, smash, 0.25)),
        },
      ],
    }),
    actors: () => [
      blazing(hero.body, {
        face: "blaze",
        jaw: 0.016,
        wind: mul(way, -20),
        aura: { tint: dim(glory, 0.34), wide: 0.05 },
        trail: { count: 4, every: 0.014, tint: dim(glory, 0.24) },
      }),
    ],
    back: (t) => {
      if (stamped(t, smash)) return;
      b.sky({
        ...abyss,
        uStorm: 0.6,
        uDrift: [0, 0, t * 0.6],
        uRush: [way[0], way[2], 0.7],
        uFlare: dim(cyan, 0.05),
      });
      const r = 15 + 16 * (1 - Math.exp(-(t - beats.dive) * 2.2));
      b.smoke(56, {
        uMode: 4,
        uFrom: heart,
        uTo: [r, r, r * 0.5],
        uAge: 0.3 + 0.8 * (t - beats.dive),
        uSeed: 41,
        uSpeed: 40,
        uSize: r * 0.3,
        uLift: 0,
        uLife: 4.5,
        uFire: 1.2,
        uFlames: fire.flat(),
        uLit: dim(fire[3], 0.4),
        uShade: dim(fire[3], 0.1),
      });
    },
    front: (t) => {
      if (stamped(t, smash)) return;
      fx.tail(t, (s) => hero.part(s, "hips"), 0.3, 0.5, glory);
      // He is faster than sound, again and again.
      for (const [i, tint] of [glory, cyan, white].entries()) {
        const at = beats.dive + 0.05 + i * 0.14;
        if (t > at)
          b.ring(hero.part(at, "hips"), way, 9 * (1 - Math.exp(-(t - at) * 6)), {
            uHot: white,
            uCool: tint,
            uWide: 0.24,
            uPower: Math.exp(-(t - at) * 8),
          });
      }
      b.sparks(420, {
        uFrom: eye,
        uAge: t,
        uMode: 3,
        uWay: way,
        uHot: white,
        uCool: glory,
        uSpeed: 3,
        uDrag: 30,
        uSpread: 4,
        uSize: 0.012,
        uShutter: 0.02,
      });
      const age = t - smash;
      if (age < 0) return;
      b.sparks(300, {
        uFrom: goal,
        uAge: age,
        uSeed: 77,
        uWay: [0, 0, -0.5],
        uHot: white,
        uCool: glory,
        uSpeed: 3.4,
        uDrag: 3.4,
        uFall: 0.4,
        uLife: 0.7,
        uSize: 0.003,
      });
      b.ring(goal, [0, 0, 1], 1.6 * (1 - Math.exp(-age * 5)), {
        uHot: white,
        uCool: glory,
        uWide: 0.3,
        uPower: Math.exp(-age * 6),
      });
      fx.crackle(
        t,
        5,
        0.16,
        (seed) => {
          const a = rand(seed) * 6.28;
          const out: V = [Math.cos(a), Math.sin(a), 0];
          return [add(goal, mul(out, 0.12)), add(goal, mul(out, 0.5))];
        },
        0.004,
        glory,
      );
      const places: readonly P[] = tall
        ? [
            [-0.5, 1.25],
            [0.1, 0.98],
            [0.62, 1.2],
          ]
        : [
            [0.56 - half[0], 0.42],
            [0.74 - half[0], -0.3],
            [half[0] - 0.5, 0.3],
          ];
      for (const [i, [name, big, at, lean]] of (
        [
          ["do", 0.5, 0.06, 0.16],
          ["n", 0.34, 0.13, -0.08],
          ["mark", 0.4, 0.2, -0.16],
        ] as const
      ).entries()) {
        const [x, y] = places[i] ?? screen;
        const k = ramp(age, at, at + 0.14);
        if (k <= 0) continue;
        const pop = 1 + 2.4 * (1 - k) ** 3 - 0.5 * Math.sin(k * Math.PI) * (1 - k);
        b.letter(name, {
          uPlace: [
            x + wobble(t * 21, big * 90) * 0.012,
            y + wobble(t * 21, big * 70) * 0.012,
            big * pop,
            lean + wobble(t * 13, big * 50) * 0.03,
          ],
        });
      }
    },
    film: (t) => {
      const age = t - smash;
      return {
        center: screen,
        lines: age < 0 ? 0.5 + 0.3 * ramp(t, beats.dive, smash) : 0.12 + 0.7 * Math.exp(-age * 9),
        lineTint: [2.4, 1.9, 1.1],
        blur: age < 0 ? 0.04 + 0.08 * ramp(t, beats.dive, smash) : 0.2 * Math.exp(-age * 10),
        split: 0.008 + (age < 0 ? 0 : 0.05 * Math.exp(-age * 7)),
        rings:
          age < 0
            ? []
            : [[...screen, 3.2 * (1 - Math.exp(-age * 4)), 1.4 * Math.max(0, 1 - age / 0.5) ** 2]],
        glow: 0.13,
        flash: dim([3, 1.7, 0.7], Math.exp(-(t - beats.dive) * 42)),
        ...(stamped(t, smash) ? { ...page, inkAt: 0.72, dark: [0.14, 0.03, 0] } : {}),
      };
    },
  };
};
