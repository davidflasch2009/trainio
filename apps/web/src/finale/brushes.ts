import { drawings, type Drawing } from "./drawings.ts";
import { rand, type P, type RGB } from "./ease.ts";
import { figure, figures, type Figure } from "./figures.ts";
import { picture, program, target } from "./gl.ts";
import cubeFrag from "./shaders/cube.frag?raw";
import cubeVert from "./shaders/cube.vert?raw";
import decalFrag from "./shaders/decal.frag?raw";
import figureFrag from "./shaders/figure.frag?raw";
import noiseFrag from "./shaders/noise.frag?raw";
import quadVert from "./shaders/quad.vert?raw";
import sparkFrag from "./shaders/spark.frag?raw";
import sparkVert from "./shaders/spark.vert?raw";
import spriteFrag from "./shaders/sprite.frag?raw";
import spriteVert from "./shaders/sprite.vert?raw";
import strokeFrag from "./shaders/stroke.frag?raw";
import strokeVert from "./shaders/stroke.vert?raw";
import worldFrag from "./shaders/world.frag?raw";

export type Values = Record<string, number | P | RGB>;
type Place = { at: P; scale: number; angle?: number; flip?: 1 | -1; pivot?: P };

/** The tools every scene is painted with. Colours above 1 glow. */
export function createBrushes(gl: WebGL2RenderingContext, format: number) {
  const draw = {
    noise: program(gl, quadVert, noiseFrag),
    figure: program(gl, quadVert, figureFrag),
    world: program(gl, quadVert, worldFrag),
    sprite: program(gl, spriteVert, spriteFrag),
    decal: program(gl, spriteVert, decalFrag),
    spark: program(gl, sparkVert, sparkFrag),
    cube: program(gl, cubeVert, cubeFrag),
    stroke: program(gl, strokeVert, strokeFrag),
  };
  const noise = target(gl, 256, 256, format, gl.REPEAT);
  const cast = new Map<Figure, { texture: WebGLTexture; pivot: P }>();
  const cels = new Map<Drawing, { texture: WebGLTexture; shape: P }>();
  let size: P = [1, 1];

  /** Paints the noise, the figures and the drawings piece by piece, so that the page stays
   *  smooth meanwhile. */
  function* prepare() {
    while (!Object.values(draw).every((p) => p.ready())) yield;
    noise.bind();
    draw.noise.use({});
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    yield;
    for (const name of figures) {
      const f = figure(name);
      const to = target(gl, f.size, f.size, gl.RGBA8);
      for (const [i, tile] of f.tiles.entries()) {
        to.bind();
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(...tile.box);
        draw.figure.use(tile.values);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.SCISSOR_TEST);
        if (i % 6 === 5) yield;
      }
      cast.set(name, { texture: to.texture, pivot: f.pivot });
      yield;
    }
    for (const [name, paint] of drawings) {
      const cel = paint();
      cels.set(name, { texture: picture(gl, cel), shape: [cel.width / cel.height, 1] });
      yield;
    }
  }

  const strokes = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(strokes);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [i, [length, offset]] of [
    [3, 0],
    [4, 12],
  ].entries()) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, length ?? 0, gl.FLOAT, false, 28, offset ?? 0);
  }
  gl.bindVertexArray(null);

  let wet: number[] = [];
  /** A bright band along a path; `core` is how white its middle burns. Shows with `flush`. */
  const line = (path: readonly P[], width: (k: number) => number, [r, g, b]: RGB, core = 1) => {
    const rows = path.map((p, i) => {
      const from = path[i - 1] ?? p;
      const to = path[i + 1] ?? p;
      const w = width(i / (path.length - 1)) / (Math.hypot(to[0] - from[0], to[1] - from[1]) || 1);
      const n: P = [(from[1] - to[1]) * w, (to[0] - from[0]) * w];
      return [
        [p[0] + n[0], p[1] + n[1], 1, r, g, b, core],
        [p[0] - n[0], p[1] - n[1], -1, r, g, b, core],
      ] as const;
    });
    for (const [i, row] of rows.entries()) {
      const next = rows[i + 1];
      if (next) wet.push(...row[0], ...row[1], ...next[0], ...next[0], ...row[1], ...next[1]);
    }
  };
  /** Lightning as it is drawn: a few long strokes that kink hard from side to side, with forks. */
  const bolt = (from: P, angle: number, length: number, seed: number, width: number, tint: RGB) => {
    // Thinner than a pixel it would only flicker.
    if (width < 0.005) return;
    const kinks = 6;
    const path: P[] = [from];
    let [x, y] = from;
    for (let i = 1; i <= kinks; i++) {
      const a = angle + (i % 2 ? 1 : -1) * (0.25 + rand(seed + i * 3.7) * 0.75);
      const step = (length / kinks) * (0.5 + rand(seed + i * 9.1) * 1.1);
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      path.push([x, y]);
      if (i > 1 && i < kinks && width > 0.012 && rand(seed + i * 5.3) > 0.55)
        bolt(
          [x, y],
          angle + (rand(seed + i) - 0.5) * 2.6,
          length * 0.4,
          seed + i * 13,
          width * 0.55,
          tint,
        );
    }
    line(path, (k) => width * (1 - k * 0.9) * (0.7 + rand(seed + k * 7) * 0.7), tint);
  };
  const flush = () => {
    if (!wet.length) return;
    gl.bindVertexArray(strokes);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wet), gl.DYNAMIC_DRAW);
    draw.stroke.use({ uRes: size });
    gl.drawArrays(gl.TRIANGLES, 0, wet.length / 7);
    gl.bindVertexArray(null);
    wet = [];
  };

  const sparks = (
    count: number,
    age: number,
    from: P,
    seed: number,
    values: { uHot: RGB; uCool: RGB } & Values,
  ) => {
    if (age <= 0) return;
    draw.spark.use({
      uRes: size,
      uFrom: from,
      uAge: age,
      uSeed: seed,
      uMode: 0,
      uSpeed: 4,
      uDrag: 2.6,
      uFall: 0.7,
      uLife: 1,
      uSize: 0.0075,
      uHole: 0,
      ...values,
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  };
  const cubes = (
    count: number,
    age: number,
    from: P,
    seed: number,
    values: { uLit: RGB; uMid: RGB; uDark: RGB; uLine: RGB } & Values,
  ) => {
    draw.cube.use({
      uRes: size,
      uFrom: from,
      uAge: age,
      uSeed: seed,
      uSpeed: 3,
      uRise: 0,
      uSize: 0.045,
      ...values,
    });
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
  };
  /** A fighter; `at` is where his blow lands, unless `pivot` says otherwise. */
  const actor = (
    name: Figure,
    { at, scale, angle = 0, flip = 1, pivot }: Place,
    values: Values = {},
  ) => {
    const who = cast.get(name);
    if (!who) return;
    draw.sprite.use({
      uFigure: who.texture,
      uRes: size,
      uPlace: [...at, scale, angle],
      uPivot: pivot ?? who.pivot,
      uShape: [1, 1],
      uFlip: flip,
      uGhost: 0,
      uFade: 0,
      uMelt: 0,
      uBlaze: 0,
      uEdge: 0.3,
      uLightA: at,
      uLightB: [at[0] - flip * 3, at[1] + 1.5],
      uRimA: [4, 3.8, 3.4],
      uRimB: [0.25, 1.9, 3.6],
      uDark: [0.004, 0.002, 0.02],
      uMid: [0.05, 0.035, 0.2],
      uEyes: [4, 3.8, 3.4],
      ...values,
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
  };
  /** A drawing, `scale` is half its height; `uBand` cuts it to a stripe through a point. */
  const cel = (name: Drawing, { at, scale, angle = 0, flip = 1 }: Place, values: Values = {}) => {
    const what = cels.get(name);
    if (!what) return;
    draw.decal.use({
      uPicture: what.texture,
      uRes: size,
      uPlace: [...at, scale, angle],
      uPivot: [0.5, 0.5],
      uShape: what.shape,
      uFlip: flip,
      uTint: [1, 1, 1],
      uBand: [0, 0, 0],
      uTilt: 0,
      ...values,
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
  };
  const world = (shot: number, center: P, values: Values) => {
    draw.world.use({
      uNoise: noise.texture,
      uRes: size,
      uCenter: center,
      uShot: shot,
      uTime: 0,
      uSince: 0,
      uLevel: 0,
      uSeed: 0,
      uIris: 0,
      uBack: [0, 0, 0],
      uBurst: [0, 0, 0],
      uShade: [0, 0, 0],
      ...values,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    prepare,
    resize: (w: number, h: number) => {
      size = [w, h];
    },
    noise: noise.texture,
    line,
    bolt,
    flush,
    sparks,
    cubes,
    actor,
    cel,
    world,
  };
}
export type Brushes = ReturnType<typeof createBrushes>;
