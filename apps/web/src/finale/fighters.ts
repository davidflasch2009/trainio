import { bones, build, openness, paints, skinning, solve, type Pose, type Role } from "./body.ts";

import { shape, type Shape } from "./gl.ts";
import { mesh } from "./sculpt.ts";
import {
  add,
  cross,
  dot,
  lerp,
  mul,
  nest,
  put,
  size,
  sub,
  turned,
  unit,
  type Frame,
  type V,
} from "./vec.ts";

export type { Role };
/** A fighter at one moment, in the world. */
export type Body = { frames: readonly Frame[]; open: readonly [right: number, left: number] };
export const embody = (root: Frame, pose: Pose): Body => ({
  frames: solve(pose).map((f) => nest(root, f)),
  open: openness(pose),
});

type Band = {
  bone: keyof typeof bones;
  at: V;
  /** Which way it leaves the body and which way it lies flat. */
  way: V;
  flat: V;
  length: number;
  wide: readonly [root: number, tip: number];
  /** How much the wind takes it, and how far up the body it may fly. */
  light: number;
  most: number;
};
const bands: Record<Role, readonly Band[]> = {
  hero: [
    {
      bone: "chest",
      at: [0.04, 0.36, -0.11],
      way: [0.25, 0.1, -1],
      flat: [0, 1, 0.3],
      length: 1.65,
      wide: [0.05, 0.1],
      light: 1,
      most: 0.5,
    },
    {
      bone: "chest",
      at: [-0.03, 0.35, -0.11],
      way: [-0.35, 0, -1],
      flat: [0, 1, 0.3],
      length: 1.25,
      wide: [0.045, 0.085],
      light: 0.9,
      most: 0.2,
    },
    {
      bone: "hips",
      at: [0.125, 0.08, 0.04],
      way: [0.8, -1, 0.1],
      flat: [1, 0, 0],
      length: 0.62,
      wide: [0.03, 0.05],
      light: 0.7,
      most: 0.1,
    },
    {
      bone: "hips",
      at: [0.12, 0.08, 0.06],
      way: [0.9, -1, 0.4],
      flat: [1, 0, 0],
      length: 0.48,
      wide: [0.03, 0.045],
      light: 0.65,
      most: 0.3,
    },
  ],
  rival: ([-1.95, -1.1, -0.37, 0.37, 1.1, 1.95] as const).map((a) => ({
    bone: "hips" as const,
    at: [Math.sin(a) * 0.135, 0.1, -Math.cos(a) * 0.115] as const,
    way: [Math.sin(a) * 0.55, -1, -Math.cos(a) * 0.55] as const,
    flat: [Math.sin(a), 0, -Math.cos(a)] as const,
    length: Math.abs(a) > 1.5 ? 0.86 : 1.04,
    wide: [0.062, 0.15] as const,
    light: 0.75,
    most: 0.35 * Math.abs(Math.sin(a)) - 0.3,
  })),
};
const rings = 13;
const sides = 6;
/** Seconds it takes a jerk to run from one ring of a band to the next. */
export const lag = 0.022;
export const memory = rings + 1;

const weave = (list: readonly Band[]) =>
  mesh(
    list.length * rings * sides,
    list.flatMap((_, b) =>
      Array.from({ length: rings - 1 }, (_r, i) =>
        Array.from({ length: sides }, (_s, j) => {
          const [a, c] = [(b * rings + i) * sides + j, (b * rings + i) * sides + ((j + 1) % sides)];
          return [a, c, c + sides, a, c + sides, a + sides];
        }).flat(),
      ).flat(),
    ),
  );
const profile = [
  [-1, 0],
  [-0.55, 1],
  [0.55, 1],
  [1, 0],
  [0.55, -1],
  [-0.55, -1],
] as const;

/** Lays scarves and coat tails along the way their fighter took: `past` is where he was, a `lag`
 *  apart each. */
function drape(
  list: readonly Band[],
  set: ReturnType<typeof mesh>["set"],
  past: readonly Body[],
  t: number,
  wind: V,
) {
  let i = 0;
  for (const [b, band] of list.entries()) {
    const root = (n: number) => past[Math.min(n, past.length - 1)]?.frames[bones[band.bone]];
    const now = root(0);
    if (!now) return;
    let p = put(now, band.at);
    let way = unit(turned(now, band.way));
    let flat = unit(turned(now, band.flat));
    const step = band.length / (rings - 1);
    const up = turned(now, [0, 1, 0]);
    for (let r = 0; r < rings; r++) {
      const u = r / (rings - 1);
      const side = unit(cross(way, flat));
      flat = cross(side, way);
      // It widens and ends in a point.
      const wide =
        (band.wide[0] + (band.wide[1] - band.wide[0]) * u) *
        (1 - 0.92 * Math.max(0, u * 2 - 1) ** 2);
      for (const [k, [x, y]] of profile.entries())
        set(
          i++,
          add(p, add(mul(side, x * wide), mul(flat, y * 0.007))),
          add(mul(side, x * 0.35), mul(flat, y || 0.01)),
          k > 2 ? 0 : 1,
          [[16, 1]],
          paints.cloth,
          Math.max(u, 0.01),
        );
      const [here, before] = [root(r), root(r + 1)];
      const speed =
        here && before ? mul(sub(put(here, band.at), put(before, band.at)), 1 / lag) : wind;
      const gust = sub(wind, speed);
      const fast = size(gust);
      const pull = mul(gust, (band.light * 0.5) / (1 + fast * 0.12));
      const wave =
        Math.sin(r * 0.95 - t * (9 + fast * 0.8) + b * 1.9) * (0.1 + Math.min(0.55, fast * 0.05));
      const next = add(
        add(pull, [0, -0.55, 0]),
        add(mul(turned(now, band.way), 0.9 * (1 - u) ** 2), mul(flat, wave * (0.4 + u))),
      );
      const free = unit(lerp(way, unit(next), 0.45));
      way = unit(add(free, mul(up, Math.min(0, band.most - dot(free, up)))));
      p = add(p, mul(way, step));
    }
  }
}

/** Both fighters on the card. */
export function createCast(gl: WebGL2RenderingContext) {
  const cast = new Map<
    Role,
    {
      body: Shape;
      fists: readonly Shape[];
      palms: readonly Shape[];
      cloth: Shape;
      weft: ReturnType<typeof weave>;
    }
  >();
  function* prepare() {
    for (const role of ["hero", "rival"] as const) {
      const { body, fists, palms } = yield* build(role);
      const fixed = (m: typeof body) => shape(gl, m, gl.STATIC_DRAW);
      const weft = weave(bands[role]);
      cast.set(role, {
        body: fixed(body),
        fists: fists.map(fixed),
        palms: palms.map(fixed),
        cloth: shape(gl, weft.mesh, gl.DYNAMIC_DRAW),
        weft,
      });
      yield;
    }
  }
  const places = { hero: new Float32Array(102 * 4), rival: new Float32Array(102 * 4) };
  for (const rows of Object.values(places))
    for (const start of [48, 99]) for (const i of [0, 1, 2]) rows[(start + i) * 4 + i] = 1;
  /** The bones as the shader wants them, now and a moment ago. */
  const bonesOf = (role: Role, now: Body, before: Body) => {
    const rows = places[role];
    skinning(now.frames, rows, 0);
    skinning(before.frames, rows, 51 * 4);
    return rows;
  };
  const dress = (role: Role, past: readonly Body[], t: number, wind: V) => {
    const who = cast.get(role);
    if (!who) return;
    drape(bands[role], who.weft.set, past, t, wind);
    who.cloth.renew(who.weft.mesh.corners);
  };
  const draw = (role: Role, { open }: Body, cloth = true) => {
    const who = cast.get(role);
    if (!who) return;
    who.body.draw();
    for (const i of [0, 1] as const) (open[i] > 0.5 ? who.palms : who.fists)[i]?.draw();
    if (cloth) who.cloth.draw();
  };
  return { prepare, bonesOf, dress, draw };
}
