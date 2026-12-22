import { beats } from "./beats.ts";
import { bones, type Pose } from "./body.ts";
import { dim, mix, pulse, ramp, rand, smooth, wobble } from "./ease.ts";
import { crimson, cyan, fire, frost, gold, rumble, violet, white } from "./effects.ts";
import { embody, type Role } from "./fighters.ts";
import { flip, poses } from "./poses.ts";
import {
  breath,
  dusk,
  evening,
  facing,
  fighter,
  night,
  none,
  number,
  once,
  page,
  path,
  posture,
  stamped,
  type Scene,
  type Shot,
} from "./scene.ts";
import { add, cross, lerp, mul, posed, put, sub, unit, type V } from "./vec.ts";

const lit = (t: number) => pulse(t, beats.strike, 0.9);

/** The hero comes down on the button out of nowhere, and the app goes up in flames. */
export const strike = ({ b, fx, button, look }: Scene): Shot => {
  const [far, lens] = [4.8, 0.42];
  const [bx, by] = button;
  const at: V = [-bx * far * lens, -by * far * lens, 0];
  const eye: V = [at[0], at[1], far];
  const way = unit([bx > 0.1 ? 0.3 : -0.3, by < 0.3 ? -0.62 : 0.62, -1]);
  const turn = facing(way);
  const held = embody(posed(none, turn), poses.lance).frames[bones.handR]?.o ?? none;
  const move = posture([
    [-0.1, poses.cock],
    [beats.strike, poses.lance, "in"],
  ]);
  const hero = fighter("hero", (t) => ({
    at: sub(mul(way, -5 * (1 - ramp(t, -0.07, beats.strike) ** 2)), mul(held, 1.07)),
    turn,
    pose: move(t),
  }));
  return {
    over: true,
    still: true,
    camera: (t) => look(eye, at, 0, lens, rumble(t, 0.12 * pulse(t, beats.strike, 0.4))),
    focus: () => none,
    light: (t) => ({
      ...night,
      sunTint: [0.14, 0.14, 0.3],
      skyTint: [0.06, 0.06, 0.2],
      lamps: [
        { at: [0, 0, 0.1], reach: 1.4, tint: dim(cyan, 0.8 * lit(t)) },
        { at: [way[0] * -2 + 1.4, way[1] * -2, 0.4], reach: 1, tint: dim(crimson, 0.5 * lit(t)) },
      ],
    }),
    actors: () => [{ role: "hero", body: hero.body, face: "roar", wind: mul(way, -9) }],
    back: () => {},
    front: (t) => {
      const age = t - beats.strike;
      const out: V = [0, 0, 1];
      if (age < 0) {
        b.ring(none, out, 0.08 - age * 22, { uHot: white, uCool: cyan, uWide: 0.5 });
        return;
      }
      b.smoke(60, {
        uMode: 4,
        uFrom: [0, 0, -0.9],
        uTo: [4.8, 4.8, 0.5],
        uAge: age,
        uSpeed: 5,
        uSize: 1.35,
        uLife: 0.9,
        uFire: 1,
        uFlames: frost.flat(),
        uLit: dim(violet, 0.05),
        uShade: dim(violet, 0.01),
      });
      for (const i of [0, 1])
        b.ring(none, out, 6 * (1 - Math.exp(-(age - i * 0.09) * 3.4)), {
          uHot: white,
          uCool: i ? gold : cyan,
          uWide: 0.22,
          uPower: 0.8 * Math.exp(-(age - i * 0.09) * 5),
        });
      b.orb(none, 0.2 + age * 1.3, {
        uKind: 0,
        uHot: white,
        uCool: cyan,
        uDeep: violet,
        uPower: pulse(t, beats.strike, 0.5),
      });
      for (const [seed, tint, speed] of [
        [1, cyan, 11],
        [2, gold, 8],
        [3, crimson, 9],
      ] as const)
        b.sparks(260, {
          uFrom: none,
          uAge: age,
          uSeed: seed,
          uWay: out,
          uHot: white,
          uCool: tint,
          uSpeed: speed,
          uDrag: 3,
          uLife: 0.8,
          uSize: 0.014,
        });
      for (let i = 0; i < 16; i++) {
        const a = (i + rand(i) * 0.8) * 0.393;
        const k = ramp(age, 0, 0.1 + rand(i + 4) * 0.12);
        const reach = 1.2 + rand(i * 3) * 2.4;
        const ray = (r: number): V => [Math.cos(a) * r, Math.sin(a) * r, 0.03];
        b.line(
          [ray(reach * k * 0.25), ray(reach * k * 0.7), ray(reach * k)],
          (x) => 0.1 * (1 - x) * pulse(t, beats.strike, 0.5),
          [cyan, crimson, gold, white][i % 4] ?? white,
        );
      }
      fx.crackle(
        t,
        9,
        0.16,
        (seed) => {
          const a = rand(seed) * 6.28;
          const r = 1 + rand(seed + 1) * 2;
          return [none, [Math.cos(a) * r, Math.sin(a) * r, 0.1]];
        },
        0.03,
        cyan,
      );
    },
    film: (t) => {
      const age = Math.max(0, t - beats.strike);
      return {
        center: button,
        crack: ramp(age, 0, 0.03) * (1 - ramp(age, 0.14, 0.32)),
        glow: 0.14,
        flash: dim([1, 1, 1], t < beats.strike ? 0 : 0.7 * Math.exp(-age * 34)),
        blur: 0.22 * Math.exp(-age * 12),
        split: 0.05 * Math.exp(-age * 8),
        lines: t < beats.strike ? 0 : 0.9 * Math.exp(-age * 5),
        night: smooth(ramp(t, 0.36, beats.dark)),
      };
    },
  };
};

const spark = (t: number) => ramp(t, 0.72, beats.boom) ** 3;

/** Dark, and in it 2 who wait for each other. */
export const hush = ({ b, fx, tall, look }: Scene): Shot => {
  const [side, up] = tall ? [0.5, 0.82] : [1.25, 0.12];
  const strikes = beats.boom + 0.12;
  const reach = (t: number) => 1 - 0.22 * ramp(t, beats.hush - 0.2, strikes) ** 2;
  const heroMoves = posture([
    [beats.dark, poses.guard],
    [strikes - 0.06, poses.cock, "both"],
  ]);
  const rivalMoves = posture([
    [beats.dark, poses.brace],
    [strikes, flip.coil, "both"],
  ]);
  const hero = fighter("hero", (t) => ({
    at: [-side * reach(t), -up * reach(t), 0],
    turn: [Math.PI / 2 - 0.3, 0, 0],
    pose: heroMoves(t),
  }));
  const rival = fighter("rival", (t) => ({
    at: [side * reach(t), up * reach(t), -0.3],
    turn: [-Math.PI / 2 + 0.3, 0, 0],
    pose: rivalMoves(t),
  }));
  return {
    camera: (t) => {
      const k = ramp(t, beats.dark, beats.boom);
      return look(
        [mix(-1.5, 0.7, k), mix(0.7, -0.2, k), mix(4.2, 2.8, k ** 1.5)],
        none,
        mix(0.16, -0.12, k),
        0.46,
        rumble(t, 0.03 * spark(t)),
      );
    },
    focus: () => none,
    light: (t) => ({
      ...night,
      sunTint: [0.02, 0.02, 0.05],
      skyTint: [0.05, 0.04, 0.12],
      lamps: [
        { at: [-side - 0.9, 0.3 - up, -0.9], reach: 1.4, tint: dim(cyan, 1.1) },
        { at: [side + 0.9, up + 0.5, -1.3], reach: 1.4, tint: dim(crimson, 1.1) },
        { at: [0, 0, 0.1], reach: 0.5 + 3 * spark(t), tint: dim(white, 2 * spark(t)) },
      ],
    }),
    actors: () => [
      {
        role: "hero",
        body: hero.body,
        face: "fierce",
        wind: [-1.5, 0.6, 0],
        glow: dim(cyan, 0.12),
        aura: { tint: dim(cyan, 0.07), wide: 0.014 },
      },
      {
        role: "rival",
        body: rival.body,
        face: "smirk",
        wind: [1.5, 0.6, 0],
        glow: dim(crimson, 0.12),
        aura: { tint: dim(crimson, 0.07), wide: 0.014 },
      },
    ],
    back: () => {},
    front: (t) => {
      b.sparks(280, {
        uFrom: none,
        uAge: t,
        uMode: 1,
        uSpread: 2.6,
        uSpeed: 1.3,
        uHot: cyan,
        uCool: crimson,
        uSize: 0.011,
        uShutter: 0.04,
      });
      b.orb(none, 0.02 + 0.3 * spark(t), {
        uKind: 0,
        uHot: white,
        uCool: gold,
        uDeep: crimson,
        uPower: 0.4 + spark(t),
      });
      for (const [who, at, tint] of [
        [hero, 0.6, cyan],
        [rival, 0.75, crimson],
      ] as const) {
        const head = who.body(t).frames[bones.head];
        if (!head) continue;
        const eye = put(head, [0, 0, 0.13]);
        const flare = pulse(t, at, 0.5);
        b.line(
          [-1, 0, 1].map((x) => add(eye, [x * 0.5 * flare, 0, 0])),
          (k) => 0.016 * flare * (1 - Math.abs(k * 2 - 1)),
          tint,
        );
      }
      fx.crackle(
        t,
        4,
        0.13,
        (seed) => [none, [(rand(seed) - 0.5) * 1.4, (rand(seed + 1) - 0.5) * 1.6, 0]],
        0.012 * spark(t),
        gold,
      );
    },
    film: (t) => ({
      night: 1 - ramp(t, beats.dark, beats.dark + 0.12),
      flash: dim(white, 0.7 * ramp(t, beats.boom - 0.05, beats.boom) ** 2),
    }),
  };
};

/** Apart, together and apart again on every crossing. */
const swing = (t: number) => Math.sin(((t - beats.chase + 0.1875) / 0.375) * Math.PI);

/** 2 lights shoot out of the sky, wind around each other and meet 3 times. */
export const chase = ({ b, fx, tall, look, seen }: Scene): Shot => {
  const way = unit([0.2, 0.1, 1]);
  const side = unit(cross([0, 1, 0], way));
  const top = cross(way, side);
  const from = (p: V, [x, y, z]: V) => add(p, add(add(mul(side, x), mul(top, y)), mul(way, z)));
  const middle = (t: number): V => add([0, 60, 0], mul(way, 42 * (t - beats.boom)));
  const [c0, c1, c2] = beats.crossings;
  const moves = (first: 1 | -1) =>
    posture([
      [c0 - 0.17, poses.dash],
      [c0, first > 0 ? poses.lance : flip.lance, "in"],
      [c0 + 0.06, first > 0 ? poses.lance : flip.lance],
      [c1 - 0.15, poses.dash, "both"],
      [c1, first > 0 ? flip.kick : poses.kick, "in"],
      [c1 + 0.06, first > 0 ? flip.kick : poses.kick],
      [c2 - 0.15, poses.dash, "both"],
      [c2, first > 0 ? poses.punch : flip.hook, "in"],
      [c2 + 0.06, first > 0 ? poses.punch : flip.hook],
      [beats.melee, poses.dash, "both"],
    ]);
  const apart = tall ? 0.75 : 1.2;
  const comet = (role: Role, first: 1 | -1) => {
    const move = moves(first);
    const at = (t: number): V => {
      const a = 0.4 + (t - beats.boom) * 2.6;
      const r = first * (0.3 + apart * Math.abs(swing(t))) * Math.sign(swing(t) || 1);
      return from(middle(t), [Math.cos(a) * r, Math.sin(a) * r, 0]);
    };
    return fighter(role, (t) => {
      const near = Math.exp(-(swing(t) ** 2) * 9);
      const inward = unit(sub(middle(t), at(t)));
      const ahead = unit(lerp(way, inward, near * 0.8));
      return { at: at(t), turn: facing(ahead, first * (t - beats.boom) * 3), pose: move(t) };
    });
  };
  const hero = comet("hero", 1);
  const rival = comet("rival", -1);
  const fight = fx.exchange(
    [c0, c1, c2].map((at, i) => ({
      at,
      where: middle(at),
      way: from(none, [Math.cos(i * 2), Math.sin(i * 2), 0]),
      tint: i % 2 ? crimson : cyan,
      force: 1.35,
    })),
  );
  const place = path([
    [beats.boom, [4, -3, 34]],
    [beats.chase, [1.2, -1, 4.1], "out"],
    [c1, [2.6, 0.4, 2.7], "both"],
    [beats.melee, [-1.8, -0.7, 3.2], "both"],
  ]);
  const view = once((t) =>
    look(
      from(middle(t), place(t)),
      from(middle(t), [0, 0, 0.2]),
      number([
        [beats.boom, 0.5],
        [c0, -0.35, "both"],
        [beats.melee, 0.5, "both"],
      ])(t),
      0.5,
      add(fight.jolt(t), rumble(t, 0.05 * pulse(t, beats.boom, 1))),
    ),
  );
  return {
    camera: view,
    focus: middle,
    rise: () => mul(way, -14),
    fade: 4,
    light: (t) => ({ ...evening, lamps: fight.lamps(t).slice(0, 4) }),
    actors: () => [
      {
        role: "hero",
        body: hero.body,
        face: "roar",
        wind: mul(way, -16),
        aura: { tint: dim(cyan, 0.2), wide: 0.05 },
        trail: { count: 3, every: 0.016, tint: dim(cyan, 0.25) },
        ride: middle,
      },
      {
        role: "rival",
        body: rival.body,
        face: "smirk",
        wind: mul(way, -16),
        aura: { tint: dim(crimson, 0.2), wide: 0.05 },
        trail: { count: 3, every: 0.016, tint: dim(crimson, 0.25) },
        ride: middle,
      },
    ],
    back: (t) => {
      b.sky({
        ...dusk,
        uCover: 0.8,
        uDrift: [t * 0.06, 0, t * 0.36],
        uRush: [way[0], way[2], 0.72],
      });
      b.smoke(16, {
        uMode: 3,
        uAge: t,
        uFrom: middle(t),
        uTo: mul(way, -1),
        uSpread: 15,
        uSpan: 110,
        uSpeed: 0.9,
        uSize: 3.6,
        uLit: dusk.uCloudLit,
        uShade: dusk.uCloudDark,
      });
    },
    drift: (t) => {
      for (const [who, tint] of [
        [hero, cyan],
        [rival, crimson],
      ] as const)
        b.line(
          Array.from({ length: 5 }, (_, i) =>
            add(who.part(t - i * 0.006, "hips"), sub(middle(t), middle(t - i * 0.006))),
          ),
          () => 0.16,
          dim(tint, 0.4),
          0.4,
        );
    },
    front: (t) => {
      fx.blast(t, beats.boom - 0.06, [0, 60, 0], 24, fire, 0.8);
      b.ring([0, 60, 0], [0.15, 1, 0.1], 90 * (1 - Math.exp(-(t - beats.boom) * 2.4)), {
        uHot: white,
        uCool: gold,
        uWide: 0.2,
        uPower: Math.exp(-(t - beats.boom) * 2.5),
      });
      b.sparks(420, {
        uFrom: middle(t),
        uAge: t,
        uMode: 3,
        uSeed: 7,
        uWay: mul(way, -1),
        uHot: [1.8, 1.5, 1.3],
        uCool: [0.7, 0.5, 1.2],
        uSpeed: 2.2,
        uDrag: 40,
        uSpread: 5,
        uSize: 0.014,
        uShutter: 0.02,
      });
      fx.tail(t, (s) => hero.part(s, "hips"), 0.36, 0.2, cyan);
      fx.tail(t, (s) => rival.part(s, "hips"), 0.36, 0.2, crimson);
      fight.show(t);
    },
    film: (t) => ({
      lines: 0.3,
      ...fight.film(t, (p) => seen(view(t), p)),
      flash: dim(white, 0.5 * pulse(t, beats.boom, 0.18)),
    }),
  };
};

/** When one blow is over and the next one begins. */
const between = (from: number, to: number) => mix(from, to, 0.42);

/** The 2 circle each other. */
const circling = (t: number) => 0.7 + (t - beats.melee) * 0.75;
/** From the rival to the hero. */
const axis = (t: number): V => [Math.sin(circling(t)), 0, Math.cos(circling(t))];

/** Man against man high above the clouds, until fist meets fist. */
export const melee = ({ b, fx, tall, look, seen }: Scene): Shot => {
  const [b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, b7 = 0, b8 = 0, b9 = 0] =
    beats.blows;
  const { clash } = beats;
  const pace = breath([beats.melee, ...beats.blows, clash]);
  const heroMoves = posture([
    [beats.melee - 0.2, poses.dash],
    [b0 - 0.05, flip.parry, "out"],
    [b0, flip.parry],
    [between(b0, b1), flip.cock, "out"],
    [b1, flip.punch, "in"],
    [between(b1, b2), poses.cock, "both"],
    [b2, poses.punch, "in"],
    [between(b2, b3), poses.guard, "out"],
    [b3, poses.block, "in"],
    [between(b3, b4), poses.block, "out"],
    [b4, poses.duck, "in"],
    [between(b4, b5), poses.sink, "out"],
    [b5, poses.upper, "in"],
    [between(b5, b6), flip.coil, "both"],
    [b6, flip.kick, "in"],
    [between(b6, b7), poses.guard, "both"],
    [b7, flip.slip, "in"],
    [between(b7, b8), flip.cock, "out"],
    [b8, flip.hook, "in"],
    [between(b8, b9), poses.coil, "both"],
    [b9, poses.thrust, "in"],
    [mix(b9, clash, 0.3), poses.coil, "out"],
    [mix(b9, clash, 0.55), poses.dash, "both"],
    [mix(b9, clash, 0.8), poses.cock, "both"],
    [clash, poses.lance, "in"],
  ]);
  const rivalMoves = posture([
    [beats.melee - 0.2, poses.dash],
    [between(beats.melee, b0), poses.cock, "out"],
    [b0, poses.punch, "in"],
    [between(b0, b1), poses.guard, "out"],
    [b1, poses.block, "in"],
    [between(b1, b2), poses.guard, "both"],
    [b2, poses.slip, "in"],
    [between(b2, b3), poses.coil, "out"],
    [b3, poses.thrust, "in"],
    [between(b3, b4), flip.coil, "both"],
    [b4, flip.kick, "in"],
    [between(b4, b5), poses.guard, "both"],
    [b5, poses.guard],
    [mix(b5, b6, 0.3), poses.reel, "rest"],
    [between(b5, b6) + 0.03, poses.guard, "both"],
    [b6, flip.block, "in"],
    [between(b6, b7), poses.cock, "out"],
    [b7, poses.punch, "in"],
    [between(b7, b8), poses.guard, "both"],
    [b8, poses.guard],
    [mix(b8, b9, 0.34), flip.reel, "rest"],
    [b9 - 0.02, poses.guard, "both"],
    [b9, poses.guard],
    [b9 + 0.07, poses.fold, "rest"],
    [mix(b9, clash, 0.5), poses.dash, "both"],
    [mix(b9, clash, 0.8), poses.cock, "both"],
    [clash, poses.lance, "in"],
  ]);
  /** Sideways, up, and how far from the middle. */
  const heroWay = path([
    [beats.melee - 0.2, [0, 0.3, 3.4]],
    [b0, [0, 0, 0.72], "out"],
    [b1, [0.02, 0.06, 0.66]],
    [b2, [0, 0.12, 0.64]],
    [b3, [0, 0, 0.72]],
    [between(b3, b4), [0, 0, 0.92], "out"],
    [b4, [0, -0.3, 0.66]],
    [between(b4, b5), [0, -0.36, 0.52]],
    [b5, [0, 0.1, 0.5], "in"],
    [between(b5, b6), [0, 0.34, 0.66], "out"],
    [b6, [0, 0.24, 0.66]],
    [b7, [0.1, 0, 0.64]],
    [b8, [0.05, 0.02, 0.5]],
    [b9, [0, 0.1, 0.62]],
    [mix(b9, clash, 0.5), [0, 0.1, 1.9], "out"],
    [clash, [0, 0, 1.17], "in"],
  ]);
  const rivalWay = path([
    [beats.melee - 0.2, [0, -0.3, 3.4]],
    [b0, [0, 0, 0.66], "out"],
    [between(b0, b1), [0, 0, 0.62]],
    [b1, [0, 0.02, 0.68]],
    [between(b1, b2), [0, 0, 0.84], "out"],
    [b2, [0.1, -0.04, 0.72]],
    [b3, [0, 0.06, 0.64], "in"],
    [b4, [0, 0.1, 0.62]],
    [b5, [0, 0, 0.62]],
    [between(b5, b6), [0, 0.34, 0.86], "out"],
    [b6, [0, 0.1, 0.62]],
    [between(b6, b7), [0.1, 0, 0.92], "out"],
    [b7, [0, 0, 0.64], "in"],
    [b8, [0, 0, 0.62]],
    [between(b8, b9), [-0.12, 0, 0.74], "out"],
    [b9, [0, 0, 0.56]],
    [mix(b9, clash, 0.5), [0, 0.25, 3.6], "out"],
    [clash, [0, 0, 1.17], "in"],
  ]);
  const spin = number([
    [between(b5, b6) - 0.06, 0],
    [b6, -Math.PI * 2, "both"],
    [b6 + 0.001, 0],
  ]);
  const lean = number([
    [b4, 0],
    [b5, -0.25, "in"],
    [b6, 0],
  ]);
  const middle: V = [0, 60, 0];
  const stand = (
    role: Role,
    move: (s: number) => Pose,
    way: (s: number) => V,
    side: 1 | -1,
    extra: (s: number) => V,
  ) =>
    fighter(role, (t) => {
      const s = pace(t);
      const a = circling(t);
      const [x, y, far] = way(s);
      const offset = add(mul(axis(t), -side * far), [
        Math.cos(a) * x * side,
        y,
        -Math.sin(a) * x * side,
      ]);
      return {
        at: add(middle, offset),
        turn: add([a + (side === 1 ? 0 : Math.PI), 0, 0], extra(s)),
        pose: move(s),
      };
    });
  const hero = stand("hero", heroMoves, heroWay, 1, (s) => [spin(s), lean(s), 0]);
  const rival = stand("rival", rivalMoves, rivalWay, -1, () => none);
  const fight = fx.exchange(
    (
      [
        [b0, rival, "handR", crimson, 0.6],
        [b1, hero, "handL", cyan, 0.7],
        [b3, rival, "footR", crimson, 0.75],
        [b5, hero, "handR", cyan, 1.05],
        [b6, hero, "footL", cyan, 0.8],
        [b8, hero, "handL", cyan, 1],
        [b9, hero, "footR", cyan, 1.15],
        [clash, hero, "handR", white, 1.7],
      ] as const
    ).map(([at, who, bone, tint, force]) => {
      const where = who.part(at, bone);
      return { at, where, way: unit(sub(where, who.part(at, "chest"))), tint, force };
    }),
  );
  const held = (t: number) => ramp(t, clash, beats.barrage);
  const orbit = number([
    [beats.melee, 0.35],
    [b2, 1.25, "line"],
    [b5, 1.9, "both"],
    [b8, 0.9, "both"],
    [clash, 1.6, "both"],
    [beats.barrage, 1.25, "line"],
  ]);
  const far = number([
    [beats.melee, 4.6],
    [b1, 2.7, "out"],
    [b5, 2.35],
    [b6, 2.9],
    [b9, 2.6],
    [clash - 0.1, tall ? 6.2 : 4.4],
    [clash, 3.4, "in"],
    [beats.barrage, 2.7, "line"],
  ]);
  const high = number([
    [beats.melee, 1.1],
    [b2, -0.5],
    [b5, -0.9],
    [b7, 0.5],
    [clash, -0.2],
    [beats.barrage, -0.6, "line"],
  ]);
  const roll = number([
    [beats.melee, 0.5],
    [b2, -0.42],
    [b5, -0.2],
    [b7, 0.45],
    [clash, tall ? 0.75 : 0.15],
    [beats.barrage, tall ? 0.95 : 0.3, "line"],
  ]);
  const view = once((t) => {
    const a = circling(t) + orbit(t);
    const at = add(middle, [0, 0.12, 0]);
    return look(
      add(at, [Math.sin(a) * far(t), high(t), Math.cos(a) * far(t)]),
      at,
      roll(t),
      0.46,
      add(fight.jolt(t), rumble(t, 0.05 * held(t))),
    );
  });
  return {
    camera: view,
    focus: () => middle,
    rise: () => [0, 3.4, 0],
    fade: 5,
    light: (t) => ({
      ...evening,
      lamps: [
        ...(t >= clash
          ? [{ at: middle, reach: 0.8 + held(t), tint: dim(white, 0.9 + held(t)) }]
          : fight.lamps(t)),
        { at: hero.part(t, "handR"), reach: 0.25, tint: dim(cyan, 0.5) },
        { at: rival.part(t, "handR"), reach: 0.25, tint: dim(crimson, 0.5) },
      ],
    }),
    actors: (t) => [
      {
        role: "hero",
        body: hero.body,
        face: t > b4 ? "roar" : "fierce",
        jaw: t > b4 ? 0.012 : 0,
        wind: add(mul(axis(t), -5), [0, 4, 0]),
        trail: { count: 3, every: 0.014, tint: dim(cyan, 0.2) },
        aura: { tint: dim(cyan, 0.13 + 0.1 * held(t)), wide: 0.016 + 0.02 * held(t) },
      },
      {
        role: "rival",
        body: rival.body,
        face: t >= clash ? "rage" : (t > b5 && t < b6) || t > b8 ? "shock" : "smirk",
        wind: add(mul(axis(t), 5), [0, 4, 0]),
        trail: { count: 3, every: 0.014, tint: dim(crimson, 0.2) },
        aura: { tint: dim(crimson, 0.13 + 0.1 * held(t)), wide: 0.016 + 0.02 * held(t) },
      },
    ],
    back: (t) =>
      b.sky({
        ...dusk,
        uCover: 0.55,
        uDrift: [t * 0.05, 0, t * 0.03],
        uFlare: dim(white, 0.12 * pulse(t, clash, 0.6) + 0.1 * held(t)),
      }),
    drift: (t) => {
      for (const [who, tint] of [
        [hero, cyan],
        [rival, crimson],
      ] as const)
        for (const bone of ["handR", "handL", "footR", "footL"] as const)
          fx.streak(who.body, bones[bone], t, 0.05, dim(tint, 0.34));
    },
    front: (t) => {
      b.sparks(420, {
        uFrom: middle,
        uAge: t,
        uMode: 3,
        uSeed: 7,
        uWay: [0, 1, 0],
        uHot: [1.6, 1.3, 1.2],
        uCool: [0.7, 0.4, 1],
        uSpeed: 1.5,
        uDrag: 16,
        uSpread: 5,
        uSize: 0.01,
        uShutter: 0.02,
      });
      for (const [who, tint] of [
        [hero, cyan],
        [rival, crimson],
      ] as const)
        for (const bone of ["handR", "handL"] as const)
          b.orb(who.part(t, bone), 0.075, {
            uKind: 0,
            uHot: dim(tint, 0.5),
            uCool: tint,
            uDeep: dim(tint, 0.2),
            uPower: 0.32,
          });
      fight.show(t);
      if (t < clash) return;
      const k = held(t);
      b.orb(middle, 0.14 + 0.5 * k * k + 0.03 * wobble(t * 20, 5), {
        uKind: 0,
        uHot: white,
        uCool: k > 0.5 ? gold : cyan,
        uDeep: crimson,
        uPower: 0.8,
      });
      for (let i = 0; i < 4; i++) {
        const x = (t - clash) / 0.16 - i * 0.25;
        const age = x - Math.floor(x);
        if (x > 0)
          b.ring(middle, axis(t), 0.2 + 2.6 * age, {
            uHot: white,
            uCool: i % 2 ? crimson : cyan,
            uWide: 0.3,
            uPower: (1 - age) ** 2 * (0.3 + k * 0.6),
          });
        b.sparks(150, {
          uFrom: middle,
          uAge: x > 0 ? age * 0.16 + 0.02 : 0,
          uSeed: Math.floor(x) * 5 + i,
          uHot: white,
          uCool: i % 2 ? crimson : cyan,
          uSpeed: 12,
          uDrag: 3,
          uLife: 0.4,
          uSize: 0.011,
        });
      }
      fx.crackle(
        t,
        8,
        0.15,
        (seed) => {
          const a = rand(seed) * 6.28;
          const r = 0.8 + rand(seed + 2) * 1.6;
          return [
            middle,
            add(middle, [Math.cos(a) * r, Math.sin(a) * r, (rand(seed + 4) - 0.5) * 2]),
          ];
        },
        0.02 + 0.014 * k,
        k > 0.5 ? gold : cyan,
      );
    },
    film: (t) => {
      const k = held(t);
      const film = fight.film(t, (p) => seen(view(t), p));
      if (t < clash) return film;
      return {
        ...film,
        lines: Math.max(film.lines ?? 0, 0.25 + 0.4 * k),
        split: Math.max(film.split ?? 0, 0.012 * k),
        flash: dim(white, 0.8 * ramp(t, beats.barrage - 0.09, beats.barrage) ** 2),
      };
    },
  };
};

/** Every fist drives them on. */
const driven = (t: number): V => [0, 60, 1.7 * (t - beats.barrage)];

/** More fists than a man has, until the guard breaks. */
export const barrage = ({ b, fx, tall, look, seen }: Scene): Shot => {
  const { flurry, broken } = beats;
  const every = (broken - beats.barrage) / flurry.length;
  const rival = fighter("rival", (t) => ({
    at: add(driven(t), [0, 0.02, -0.6]),
    turn: none,
    pose: onslaught(t),
  }));
  const onslaught = posture([
    ...flurry.map((at, i) => [at, i % 2 ? flip.punch : poses.punch, "in"] as const),
    [broken, flip.hook, "in"],
    [broken + 0.14, poses.coil, "both"],
    [beats.kick, poses.kick, "hit"],
  ]);
  const guard = posture([
    [beats.barrage, poses.block],
    [broken - 0.02, poses.block],
    [broken + 0.09, flip.reel, "rest"],
    [beats.kick, flip.reel],
    [beats.kick + 0.06, poses.fold, "rest"],
  ]);
  const hero = fighter(
    "hero",
    (t) => {
      const beaten = Math.exp(-(((t - beats.barrage) / every) % 1) * 3) * 0.05;
      const thrown = ramp(t, beats.kick, beats.kick + 0.1) * 1.6;
      return {
        at: add(driven(t), [
          wobble(t * 23, 4) * beaten,
          wobble(t * 23, 9) * beaten,
          0.62 + beaten + thrown,
        ]),
        turn: [Math.PI, -0.1, 0],
        pose: guard(t),
      };
    },
    2.4,
  );
  const chest = (t: number) => hero.part(t, "chest");
  const fight = fx.exchange([
    ...[...flurry, broken].map((at, i) => {
      const off: V = [(rand(i * 3) - 0.5) * 0.5, rand(i * 7) * 0.45, -0.2];
      return {
        at,
        where: add(chest(at), off),
        way: [0, 0, 1] as V,
        tint: crimson,
        force: at < broken ? 0.34 : 1,
      };
    }),
    {
      at: beats.kick,
      where: rival.part(beats.kick, "footR"),
      way: [0, 0, 1],
      tint: white,
      force: 1.8,
    },
  ]);
  const eye = path([
    [beats.barrage, [1.75, 0.35, 1.75]],
    [broken, [1.35, 0.7, 1.5], "line"],
    [beats.kick - 0.05, [2.6, -0.35, 0.4], "both"],
    [beats.kick + 0.1, [2.9, -0.45, 0.6], "line"],
  ]);
  const at = path([
    [beats.barrage, [0, 0.3, 0.05]],
    [broken, [0, 0.36, 0.02], "line"],
    [beats.kick - 0.05, [0, 0.12, 0.05], "both"],
  ]);
  const view = once((t) =>
    look(
      add(driven(t), eye(t)),
      add(driven(t), at(t)),
      number([
        [beats.barrage, 0.22],
        [broken, -0.12, "line"],
        [beats.kick, tall ? -0.55 : -0.2, "both"],
      ])(t),
      0.5,
      add(fight.jolt(t), rumble(t, 0.02)),
    ),
  );
  return {
    camera: view,
    focus: driven,
    rise: () => [0, 1, 5],
    fade: 6,
    light: (t) => ({
      ...evening,
      lamps: [
        ...fight.lamps(t),
        { at: rival.part(t, "chest"), reach: 0.5, tint: dim(crimson, 0.7) },
      ],
    }),
    actors: (t) => [
      {
        role: "rival",
        body: rival.body,
        face: "rage",
        wind: [0, 2, -7],
        trail: { count: 4, every: 0.02, tint: dim(crimson, 0.3) },
        aura: { tint: dim(crimson, 0.16), wide: 0.03 },
        glow: stamped(t, beats.kick) ? white : none,
      },
      {
        role: "hero",
        body: hero.body,
        face: "fierce",
        wind: [0, 2, 9],
        aura: { tint: dim(cyan, 0.05), wide: 0.012 },
      },
    ],
    back: (t) => {
      if (stamped(t, beats.kick)) return;
      b.sky({
        ...dusk,
        uCover: 0.55,
        uDrift: [0, 0, -t * 0.2],
        uRush: [0, 1, 0.75],
        uFlare: dim(crimson, 0.05),
      });
    },
    drift: (t) => {
      for (const bone of ["handR", "handL", "footR"] as const)
        fx.streak(rival.body, bones[bone], t, 0.07, dim(crimson, 0.4));
    },
    front: (t) => {
      if (stamped(t, beats.kick)) return;
      b.sparks(300, {
        uFrom: driven(t),
        uAge: t,
        uMode: 3,
        uWay: [0, 0, 1],
        uHot: [1.8, 1.2, 1.2],
        uCool: crimson,
        uSpeed: 2,
        uDrag: 16,
        uSpread: 3.4,
        uSize: 0.01,
        uShutter: 0.024,
      });
      // Fists that are only light.
      const fists = t < broken ? 20 : 0;
      for (let i = 0; i < fists; i++) {
        const x = (t - beats.barrage) / 0.15 + i / fists;
        const seed = Math.floor(x) * fists + i;
        const k = (x - Math.floor(x)) ** 1.6;
        const shoulder = add(rival.part(t, "chest"), [(i % 2 ? 1 : -1) * 0.26, 0.22, 0.05]);
        const goal = add(chest(t), [(rand(seed) - 0.5) * 1.5, (rand(seed + 5) - 0.42) * 1.5, 0]);
        const fist = lerp(shoulder, goal, k);
        b.line(
          [
            lerp(shoulder, goal, Math.max(0, k - 0.7)),
            lerp(shoulder, goal, Math.max(0, k - 0.3)),
            fist,
          ],
          (u) => 0.075 * u,
          dim(crimson, 0.7),
          0.5,
          0.5,
        );
        b.orb(fist, 0.085, {
          uKind: 0,
          uHot: [3.4, 1.7, 1.9],
          uCool: crimson,
          uDeep: dim(crimson, 0.4),
          uPower: 0.2 + 0.6 * k,
        });
      }
      fight.show(t);
    },
    film: (t) => {
      const film = fight.film(t, (p) => seen(view(t), p));
      return {
        ...film,
        lines: Math.max(film.lines ?? 0, t < broken ? 0.42 : 0.1),
        lineTint: [2.2, 0.8, 1],
        ...(stamped(t, beats.kick) ? { ...page, dark: [0.3, 0, 0.06] } : {}),
      };
    },
  };
};
