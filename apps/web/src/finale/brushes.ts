import type { Body, Role } from "./fighters.ts";
import { createCast, lag, memory } from "./fighters.ts";
import { faces, letterings, type Face, type Lettering } from "./faces.ts";
import { rand, type RGB } from "./ease.ts";
import { picture, program, target } from "./gl.ts";
import { looks } from "./looks.ts";
import { boulder, pillar, plain } from "./scenery.ts";
import fighterFrag from "./shaders/fighter.frag?raw";
import fighterVert from "./shaders/fighter.vert?raw";
import groundFrag from "./shaders/ground.frag?raw";
import groundVert from "./shaders/ground.vert?raw";
import letterFrag from "./shaders/letter.frag?raw";
import letterVert from "./shaders/letter.vert?raw";
import noiseFrag from "./shaders/noise.frag?raw";
import orbFrag from "./shaders/orb.frag?raw";
import orbVert from "./shaders/orb.vert?raw";
import quadVert from "./shaders/quad.vert?raw";
import ringFrag from "./shaders/ring.frag?raw";
import ringVert from "./shaders/ring.vert?raw";
import rockFrag from "./shaders/rock.frag?raw";
import rockVert from "./shaders/rock.vert?raw";
import skyFrag from "./shaders/sky.frag?raw";
import smokeFrag from "./shaders/smoke.frag?raw";
import smokeVert from "./shaders/smoke.vert?raw";
import sparkFrag from "./shaders/spark.frag?raw";
import sparkVert from "./shaders/spark.vert?raw";
import strokeFrag from "./shaders/stroke.frag?raw";
import strokeVert from "./shaders/stroke.vert?raw";
import { bones } from "./body.ts";
import { add, cross, dot, mul, size as lengthOf, sub, unit, type Camera, type V } from "./vec.ts";

type Values = Record<string, number | readonly number[]>;
/** A light that something throws on everything around it: `reach` is how far, squared. */
export type Lamp = { at: V; reach: number; tint: RGB };
export type Light = { sun: V; sunTint: RGB; skyTint: RGB; haze: RGB; far: number; lamps: Lamp[] };
export type Actor = {
  role: Role;
  /** Where he is and how he stands at any moment, also the ones gone by. */
  body: (t: number) => Body;
  face: Face;
  jaw?: number;
  /** How far his hair burns, and what lifts it. */
  burn?: number;
  lift?: number;
  glow?: RGB;
  wind?: V;
  smear?: number;
  /** How much of him is gone already: from 0 to 1. */
  gone?: number;
  /** Shapes of light he leaves behind: how many, how far apart, and their colour. */
  trail?: { count: number; every: number; tint: RGB };
  /** What he gives off into the air. */
  aura?: { tint: RGB; wide: number };
  /** What moves along with the camera: only what he does besides that leaves traces. */
  ride?: (t: number) => V;
};

/** The tools every scene is painted with, seen through one camera. Colours above 1 glow. */
export function createBrushes(gl: WebGL2RenderingContext, format: number) {
  const draw = {
    noise: program(gl, quadVert, noiseFrag),
    fighter: program(gl, fighterVert, fighterFrag),
    sky: program(gl, quadVert, skyFrag),
    ground: program(gl, groundVert, groundFrag),
    rock: program(gl, rockVert, rockFrag),
    smoke: program(gl, smokeVert, smokeFrag),
    spark: program(gl, sparkVert, sparkFrag),
    stroke: program(gl, strokeVert, strokeFrag),
    orb: program(gl, orbVert, orbFrag),
    ring: program(gl, ringVert, ringFrag),
    letter: program(gl, letterVert, letterFrag),
  };
  const noise = target(gl, 256, 256, format, gl.REPEAT);
  const cast = createCast(gl);
  const pictures = new Map<Face | Lettering, WebGLTexture>();

  const solid = (data: Float32Array) => {
    const vertices = gl.createVertexArray();
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    gl.bindVertexArray(null);
    return { vertices, count: data.length / 6 };
  };
  const stone = solid(boulder());
  const tower = solid(pillar());
  const land = plain(240);
  const field = gl.createVertexArray();
  gl.bindVertexArray(field);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, land.spots, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, land.faces, gl.STATIC_DRAW);

  const strokes = gl.createVertexArray();
  const paper = gl.createBuffer();
  gl.bindVertexArray(strokes);
  gl.bindBuffer(gl.ARRAY_BUFFER, paper);
  for (const [i, [count, offset]] of (
    [
      [4, 0],
      [4, 16],
      [2, 32],
    ] as const
  ).entries()) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, count, gl.FLOAT, false, 40, offset);
  }
  gl.bindVertexArray(null);

  /** Paints and sculpts everything bit by bit, so that the page stays smooth meanwhile. */
  function* prepare() {
    for (const [name, paint] of [...faces, ...letterings]) {
      pictures.set(name, picture(gl, paint()));
      yield;
    }
    yield* cast.prepare();
  }
  /** Paints the grain that everything rough is made of. */
  const grain = () => {
    noise.bind();
    draw.noise.use({});
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  let cam: Camera | null = null;
  let time = 0;
  let screen: readonly [number, number] = [1, 1];
  let common: Record<string, number | readonly number[] | Float32Array | WebGLTexture> = {};
  /** Everything after this is seen by this camera, in this light. */
  const begin = (camera: Camera, light: Light, t: number, size: readonly [number, number]) => {
    cam = camera;
    time = t;
    screen = size;
    const lamps = light.lamps.slice(0, 4);
    const none = Array.from({ length: 4 - lamps.length }, () => 0);
    common = {
      uCamera: camera.matrix,
      uEye: camera.eye,
      uRight: camera.right,
      uUp: camera.up,
      uFront: camera.front,
      uHalf: camera.half,
      uRes: size,
      uNoise: noise.texture,
      uTime: t,
      uSun: light.sun,
      uSunTint: light.sunTint,
      uSkyTint: light.skyTint,
      uHaze: light.haze,
      uFar: light.far,
      uLamps: new Float32Array([
        ...lamps.flatMap(({ at, reach }) => [...at, reach]),
        ...none.flatMap(() => [0, -999, 0, 0.001]),
      ]),
      uLampTints: new Float32Array([
        ...lamps.flatMap(({ tint }) => tint),
        ...none.flatMap(() => [0, 0, 0]),
      ]),
    };
  };
  const quads = (count: number) => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);

  const sky = (values: Values) => {
    if (!cam) return;
    const { right, up, lens, half } = cam;
    draw.sky.use({
      ...common,
      uStorm: 0,
      uCover: 0.5,
      uRidge: 0,
      uDrift: [0, 0, 0],
      uRush: [0, 0, 0],
      uFlare: [0, 0, 0],
      ...values,
      uRight: mul(right, lens * half[0]),
      uUp: mul(up, lens * half[1]),
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const ground = (values: Values) => {
    draw.ground.use({
      ...common,
      uCrater: [0, 0, 0.01, 0],
      uRough: 7,
      uHeat: [0, 0, 0],
      ...values,
    });
    gl.bindVertexArray(field);
    gl.drawElements(gl.TRIANGLES, land.faces.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  };
  /** Stones; what they do depends on `uMode`: 1 thrown out, 2 lifted, 3 racing past. */
  const rocks = (count: number, values: Values) => {
    draw.rock.use({
      ...common,
      uMode: 1,
      uAge: 0,
      uSeed: 1,
      uWay: [0, 0, 0],
      uSpeed: 8,
      uFall: 12,
      uSpread: 1,
      uFloor: 0,
      ...values,
    });
    gl.bindVertexArray(stone.vertices);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, stone.count, count);
    gl.bindVertexArray(null);
  };
  const spire = (at: V, uSize: V, values: Values) => {
    draw.rock.use({ ...common, uMode: 0, uAge: 0, uWay: [1, 0, 0], uFrom: at, uSize, ...values });
    gl.bindVertexArray(tower.vertices);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, tower.count, 1);
    gl.bindVertexArray(null);
  };
  /** Dust; `uMode` 0 bursts, 1 runs along the ground, 2 hangs where something flew, 3 races past,
   *  4 swells into a ball. With `uFire` it burns. */
  const smoke = (count: number, values: Values) => {
    draw.smoke.use({
      ...common,
      uMode: 0,
      uSeed: 1,
      uLife: 1.2,
      uSpeed: 5,
      uSize: 0.6,
      uSpread: 0.2,
      uLift: 0.3,
      uTo: [0, 0, 0],
      uSpan: 0.3,
      uLow: -1,
      uHot: [0, 0, 0],
      uFire: 0,
      ...values,
    });
    quads(count);
  };
  /** Sparks; `uMode` 0 bursts, 1 is drawn in, 2 rises, 3 races past, 4 is thrown off a line. */
  const sparks = (
    count: number,
    values: { uHot: RGB; uCool: RGB; uFrom: V; uAge: number } & Values,
  ) => {
    if (values.uAge <= 0) return;
    draw.spark.use({
      ...common,
      uTo: [0, 0, 0],
      uWay: [0, 0, 0],
      uMode: 0,
      uSeed: 1,
      uSpeed: 6,
      uDrag: 2.6,
      uFall: 0.7,
      uLife: 1,
      uSize: 0.012,
      uSpread: 0.05,
      uShutter: 0.028,
      ...values,
    });
    quads(count);
  };

  const wet: number[] = [];
  /** A bright band along a path; `core` is how white its middle burns, `raw` how fast ragged energy
   *  races along it. Shows with `flush`. */
  const line = (
    path: readonly V[],
    width: (k: number) => number,
    [r, g, b]: RGB,
    core = 1,
    raw = 0,
  ) => {
    if (!cam) return;
    const { eye, front, right, up, lens } = cam;
    let long = 0;
    const seen = path.map((p, i) => {
      const d = sub(p, eye);
      const deep = dot(d, front);
      if (i) long += lengthOf(sub(p, path[i - 1] ?? p));
      return { x: dot(d, right) / deep / lens, y: dot(d, up) / deep / lens, deep, long };
    });
    const [near, far] = [0.05, 900];
    const least = 2.4 / Math.min(...screen);
    const rows = seen.map((p, i) => {
      const [from, to] = [seen[i - 1] ?? p, seen[i + 1] ?? p];
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const wide = width(i / (path.length - 1)) / p.deep / lens;
      // Thinner than a pixel it would fall apart into dots: it gets paler instead.
      const faint = Math.min(1, Math.max(0, wide / least));
      const w = Math.max(wide, least) / (Math.hypot(dx, dy) || 1);
      const z = (far + near) / (far - near) - (2 * far * near) / (far - near) / p.deep;
      const corner = (s: 1 | -1) => [
        (p.x - dy * w * s) / (cam?.half[0] ?? 1),
        (p.y + dx * w * s) / (cam?.half[1] ?? 1),
        z,
        s,
        r * faint,
        g * faint,
        b * faint,
        core,
        p.long,
        raw,
      ];
      return { left: corner(1), right: corner(-1), deep: p.deep };
    });
    for (const [i, row] of rows.entries()) {
      const next = rows[i + 1];
      if (next && row.deep > 0.15 && next.deep > 0.15)
        wet.push(
          ...row.left,
          ...row.right,
          ...next.left,
          ...next.left,
          ...row.right,
          ...next.right,
        );
    }
  };
  /** Lightning from one point to another. It lives a short life of its own: it shoots out, writhes
   *  and burns out, at its own `phase` from 0 to 1. */
  const bolt = (
    from: V,
    to: V,
    phase: number,
    seed: number,
    width: number,
    tint: RGB,
    wild = 0.3,
  ) => {
    if (!cam || phase <= 0 || phase >= 1) return;
    const long = lengthOf(sub(to, from));
    const along = unit(sub(to, from));
    const side = unit(cross(along, cam.front));
    const out = cross(side, along);
    const kinks = 11;
    const reach = Math.min(1, phase * 3.4);
    const fade = (1 - phase) ** 0.7;
    const path = Array.from({ length: kinks + 1 }, (_, i): V => {
      const k = (i / kinks) * reach;
      const [a, b, c] = [rand(seed + i * 3.7), rand(seed + i * 9.1), rand(seed + i * 5.3)];
      const off = Math.sin(Math.PI * Math.min(1, (i / kinks) * 1.6 + 0.02)) * long * wild;
      const turn = phase * 5 * (c - 0.5);
      return add(
        add(from, mul(along, long * k)),
        add(mul(side, (a - 0.5 + turn * 0.12) * off), mul(out, (b - 0.5 - turn * 0.1) * off)),
      );
    });
    line(
      path,
      (k) => width * (1.1 - k * 0.75) * (0.6 + rand(seed + Math.round(k * kinks)) * 0.8) * fade,
      tint,
    );
    for (const i of [3, 5, 8]) {
      const at = path[i];
      if (!at || rand(seed + i) < 0.4) continue;
      const branch = Array.from({ length: 5 }, (_, j): V => {
        const k = j / 4;
        const [a, b] = [rand(seed + i * 11 + j * 2.3) - 0.5, rand(seed + i * 7 + j * 4.1) - 0.5];
        return add(
          add(at, mul(along, long * 0.24 * k)),
          add(
            mul(side, (rand(seed + i * 2) - 0.5) * long * 0.55 * k + a * long * wild * 0.35 * k),
            mul(out, b * long * wild * 0.5 * k),
          ),
        );
      });
      line(branch, (k) => width * 0.5 * (1 - k) * fade, tint);
    }
  };
  const flush = () => {
    if (!wet.length) return;
    gl.bindVertexArray(strokes);
    gl.bindBuffer(gl.ARRAY_BUFFER, paper);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wet), gl.DYNAMIC_DRAW);
    draw.stroke.use(common);
    gl.drawArrays(gl.TRIANGLES, 0, wet.length / 10);
    gl.bindVertexArray(null);
    wet.length = 0;
  };
  /** A ball: `uKind` 0 is energy, 1 a wall of pressure. */
  const orb = (
    uAt: V,
    uRadius: number,
    values: { uKind: 0 | 1; uHot: RGB; uCool: RGB; uDeep?: RGB } & Values,
  ) => {
    if (uRadius <= 0) return;
    draw.orb.use({
      ...common,
      uAt,
      uRadius,
      uReach: values.uKind ? 1.12 : 2.5,
      uPower: 1,
      uCore: 0.75,
      uDeep: [0, 0, 0],
      ...values,
    });
    quads(1);
  };
  /** A shock wave, flat across `axis`. */
  const ring = (uAt: V, axis: V, uRadius: number, values: { uHot: RGB; uCool: RGB } & Values) => {
    if (uRadius <= 0) return;
    const x = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    draw.ring.use({
      ...common,
      uAt,
      uX: x,
      uY: unit(cross(axis, x)),
      uRadius,
      uWide: 0.3,
      uPower: 1,
      ...values,
    });
    quads(1);
  };

  const wardrobe = new Map<
    Role,
    Record<string, number | readonly number[] | Float32Array | WebGLTexture>
  >();
  const before = ({ body, ride }: Actor, when: number): Body => {
    const was = body(when);
    if (!ride) return was;
    const by = sub(ride(time), ride(when));
    return { ...was, frames: was.frames.map(({ o, x, y, z }) => ({ o: add(o, by), x, y, z })) };
  };
  /** Takes up a fighter's place for this frame: his bones, his clothes and his hair in the wind. */
  const place = (a: Actor) => {
    const past = Array.from({ length: memory }, (_, i) => before(a, time - i * lag));
    const [now] = past;
    const face = pictures.get(a.face);
    if (!now || !face) return;
    const wind = a.wind ?? [0, 0, 0];
    cast.dress(a.role, past, time, wind);
    const head = (i: number) => past[i]?.frames[bones.head]?.o ?? [0, 0, 0];
    const gust = sub(wind, mul(sub(head(0), head(3)), 1 / (lag * 3)));
    const { paints, seam } = looks[a.role];
    wardrobe.set(a.role, {
      ...common,
      uBones: cast.bonesOf(a.role, now, before(a, time - 0.026)),
      uFace: face,
      uJaw: a.jaw ?? 0,
      uBurn: a.burn ?? 0,
      uLift: a.lift ?? 0,
      uGlow: a.glow ?? [0, 0, 0],
      uGust: mul(gust, 0.034 / (1 + lengthOf(gust) * 0.09)),
      uSmear: a.smear ?? 0.8,
      uGone: a.gone ?? 0,
      uSeam: seam,
      uPaints: paints,
      uGhost: 0,
      uFlat: 0,
      uHull: 0,
    });
  };
  const fighter = (a: Actor) => {
    const values = wardrobe.get(a.role);
    if (!values) return;
    const now = a.body(time);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    draw.fighter.use({ ...values, uHull: 0.0052 });
    cast.draw(a.role, now);
    gl.cullFace(gl.BACK);
    draw.fighter.use(values);
    cast.draw(a.role, now);
    gl.disable(gl.CULL_FACE);
  };
  /** What a light at `uFrom` casts of him onto the ground, which has to be there already. */
  const shadow = (role: Role, body: Body, uFrom: V, uFloor: number, uGlow: RGB) => {
    const values = wardrobe.get(role);
    if (!values) return;
    gl.disable(gl.DEPTH_TEST);
    draw.fighter.use({ ...values, uFlat: 2, uFrom, uFloor, uGlow, uSmear: 0 });
    cast.draw(role, body);
    gl.enable(gl.DEPTH_TEST);
  };
  /** Where he was a moment ago, as shapes of light. */
  const ghosts = (a: Actor) => {
    const values = wardrobe.get(a.role);
    if (!values || !a.trail) return;
    const { count, every, tint } = a.trail;
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    for (let i = count; i > 0; i--) {
      const when = time - i * every;
      const was = before(a, when);
      draw.fighter.use({
        ...values,
        uBones: cast.bonesOf(a.role, was, before(a, when - 0.03)),
        uGlow: tint,
        uGhost: (1 - i / (count + 1)) ** 1.5,
        uSmear: 1.4,
      });
      cast.draw(a.role, was, false);
    }
    cast.bonesOf(a.role, a.body(time), before(a, time - 0.026));
    gl.disable(gl.CULL_FACE);
  };
  /** Only his outline, filled with the colour of his strength. */
  const shape = (a: Actor) => {
    const values = wardrobe.get(a.role);
    if (!values || !a.aura) return;
    draw.fighter.use({ ...values, uFlat: 1, uHull: a.aura.wide, uGlow: a.aura.tint, uSmear: 1.5 });
    cast.draw(a.role, a.body(time));
  };
  const letter = (name: Lettering, values: Values) => {
    const what = pictures.get(name);
    if (!what) return;
    draw.letter.use({ ...common, uPicture: what, uTint: [1, 1, 1], ...values });
    quads(1);
  };

  return {
    programs: Object.values(draw),
    prepare,
    grain,
    begin,
    noise: noise.texture,
    sky,
    ground,
    rocks,
    spire,
    smoke,
    sparks,
    line,
    bolt,
    flush,
    orb,
    ring,
    place,
    fighter,
    shadow,
    ghosts,
    shape,
    letter,
  };
}
export type Brushes = ReturnType<typeof createBrushes>;
