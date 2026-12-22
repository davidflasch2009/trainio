import { beats } from "./beats.ts";
import { createBrushes } from "./brushes.ts";
import { rand, ramp } from "./ease.ts";
import { program, target } from "./gl.ts";
import { screen, type Film, type P, type Shot } from "./scene.ts";
import { direct } from "./shots.ts";
import downFrag from "./shaders/down.frag?raw";
import filmFrag from "./shaders/film.frag?raw";
import flameFrag from "./shaders/flame.frag?raw";
import flowFrag from "./shaders/flow.frag?raw";
import quadVert from "./shaders/quad.vert?raw";
import shardFrag from "./shaders/shard.frag?raw";
import shardVert from "./shaders/shard.vert?raw";
import smoothFrag from "./shaders/smooth.frag?raw";
import streakFrag from "./shaders/streak.frag?raw";
import upFrag from "./shaders/up.frag?raw";
import { add, dot, mul, sub, type Camera, type V } from "./vec.ts";

const plain: Film = {
  center: [0, 0],
  rings: [],
  blur: 0,
  split: 0.004,
  glow: 0.24,
  flash: [0, 0, 0],
  lines: 0,
  lineTint: [1.6, 1.7, 2],
  ink: 0,
  inkAt: 0.5,
  paper: [1, 1, 1],
  dark: [0, 0, 0],
  night: 0,
  crack: 0,
};
/** How long the shutter stays open for the background. */
const shutter = 0.018;

/** Where the camera saw a flat piece of the world, facing it at `focus`, a moment ago. */
function back(now: Camera, was: Camera, focus: V) {
  const far = Math.max(0.5, dot(sub(focus, now.eye), now.front));
  const seen = ([x, y, z]: V, w: number) =>
    [0, 1, 3].map(
      (row) =>
        (was.matrix[row] ?? 0) * x +
        (was.matrix[row + 4] ?? 0) * y +
        (was.matrix[row + 8] ?? 0) * z +
        (was.matrix[row + 12] ?? 0) * w,
    );
  return [
    ...seen(mul(now.right, far * now.lens * now.half[0]), 0),
    ...seen(mul(now.up, far * now.lens * now.half[1]), 0),
    ...seen(add(now.eye, mul(now.front, far)), 1),
  ];
}

/** Films the fight: paints a moment of it, lets its lights glow and breaks the picture like glass. */
export function createStage(gl: WebGL2RenderingContext) {
  const deep =
    gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
  const format = deep ? gl.RGBA16F : gl.RGBA8;
  const brushes = createBrushes(gl, format);
  const down = program(gl, quadVert, downFrag);
  const up = program(gl, quadVert, upFrag);
  const streak = program(gl, quadVert, streakFrag);
  const flow = program(gl, quadVert, flowFrag);
  const flame = program(gl, quadVert, flameFrag);
  const film = program(gl, quadVert, filmFrag);
  const even = program(gl, quadVert, smoothFrag);
  const shard = program(gl, shardVert, shardFrag);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  const full = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  const glass = fracture();
  const pieces = gl.createVertexArray();
  gl.bindVertexArray(pieces);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, glass, gl.STATIC_DRAW);
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
  }
  gl.bindVertexArray(null);

  const canvasOf = (w: number, h: number) => {
    const small = (by: number) =>
      [Math.max(2, Math.round(w / by)), Math.max(2, Math.round(h / by))] as const;
    const wash = () => target(gl, ...small(3), format);
    return {
      size: [w, h] as const,
      scene: target(gl, w, h, format, gl.CLAMP_TO_EDGE, true),
      still: target(gl, w, h, gl.RGBA8),
      soft: target(gl, ...small(2), format),
      flows: [wash(), wash()] as const,
      streaks: [target(gl, ...small(8), format), target(gl, ...small(8), format)] as const,
      blooms: Array.from({ length: 6 }, (_, i) => target(gl, ...small(2 ** (i + 1)), format)),
    };
  };
  let sheets = canvasOf(2, 2);
  let shots: { key: string; list: readonly (readonly [until: number, shot: Shot])[] } | null = null;
  const resize = (w: number, h: number) => {
    const { scene, still, soft, flows, streaks, blooms } = sheets;
    for (const x of [scene, still, soft, ...flows, ...streaks, ...blooms]) x.free();
    gl.canvas.width = w;
    gl.canvas.height = h;
    sheets = canvasOf(w, h);
    shots = null;
  };

  let last: { t: number; shot: Shot } | null = null;
  let turn: 0 | 1 = 0;
  /** What glows in the air drifts on from picture to picture. */
  const stir = (shot: Shot, t: number, cam: Camera) => {
    const same = last?.shot === shot && t > last.t && t - last.t < 0.2;
    const since = same && last ? t - last.t : 0;
    const [from, to] = [sheets.flows[turn], sheets.flows[turn ? 0 : 1]];
    turn = turn ? 0 : 1;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    to.bind();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (since) {
      const focus = shot.focus(t);
      const rise = shot.rise?.(t) ?? [0, 2.2, 0];
      const near = 1 / (Math.max(0.5, dot(sub(focus, cam.eye), cam.front)) * cam.lens);
      flow.use({
        uFrom: from.texture,
        uNoise: brushes.noise,
        uBack: back(cam, shot.camera(last?.t ?? t), focus),
        uHalf: cam.half,
        uRise: [dot(rise, cam.right) * near, dot(rise, cam.up) * near],
        uStep: since,
        uTime: t,
        uFade: shot.fade ?? 3.2,
        uCurl: 0.9 * near,
        uGrain: 0.9 / near,
      });
      full();
    }
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    for (const a of shot.actors(t)) brushes.shape(a);
    shot.drift?.(t);
    brushes.flush();
    gl.blendEquation(gl.FUNC_ADD);
    return to;
  };

  const render = (t: number, button: P) => {
    const { size, scene, still, soft, blooms, streaks } = sheets;
    const [w, h] = size;
    const short = Math.min(w, h);
    const half: P = [w / short, h / short];
    const key = `${button.join()} ${half.join()}`;
    if (shots?.key !== key) shots = { key, list: direct(brushes, button, half) };
    const cracked = t >= beats.smash;
    const broken = t >= beats.shatter;
    const shot = shots.list.find(([until]) => t < until)?.[1];

    let shown: Film = plain;
    if (shot) {
      const cam = shot.camera(t);
      brushes.begin(cam, shot.light(t), t, size);
      const actors = shot.actors(t);
      for (const a of actors) brushes.place(a);
      const wash = shot.still ? null : stir(shot, t, cam);
      shown = { ...plain, ...shot.film?.(t) };

      scene.bind();
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      shot.back(t);
      gl.enable(gl.BLEND);
      // Ink knows no glow.
      const drawn = shown.ink === 1;
      if (wash && !drawn) {
        gl.disable(gl.DEPTH_TEST);
        flame.use({
          uFlow: wash.texture,
          uNoise: brushes.noise,
          uHalf: half,
          uTime: t,
        });
        full();
        gl.enable(gl.DEPTH_TEST);
      }
      gl.depthMask(false);
      if (!drawn) for (const a of actors) brushes.ghosts(a);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      for (const a of actors) brushes.fighter(a);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      shot.front(t);
      brushes.flush();
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(true);
      last = { t, shot };

      gl.disable(gl.BLEND);
      soft.bind();
      down.use({ uFrom: scene.texture, uFirst: 0 });
      full();
      let from = scene;
      for (const [i, to] of blooms.entries()) {
        to.bind();
        down.use({ uFrom: from.texture, uFirst: i ? 0 : 1 });
        full();
        from = to;
      }
      const bright = blooms[2] ?? from;
      for (const [i, to] of streaks.entries()) {
        to.bind();
        streak.use({ uFrom: (i ? streaks[0] : bright).texture, uWide: i ? 6 : 1.4 });
        full();
      }
      gl.enable(gl.BLEND);
      for (const to of blooms.toReversed().slice(1)) {
        to.bind();
        up.use({ uFrom: from.texture });
        full();
        from = to;
      }
      gl.disable(gl.BLEND);
      still.bind();
      const was = shot.camera(t - shutter);
      const rings = shown.rings.slice(0, 3).flat();
      film.use({
        uScene: scene.texture,
        uSoft: soft.texture,
        uDepth: scene.depth,
        uBloom: from.texture,
        uStreak: streaks[1].texture,
        uNoise: brushes.noise,
        uRes: size,
        uHalf: half,
        uWas: was.matrix,
        uEye: cam.eye,
        uFront: cam.front,
        uRight: mul(cam.right, cam.lens * half[0]),
        uUp: mul(cam.up, cam.lens * half[1]),
        uOver: Number(Boolean(shot.over)),
        uTime: t,
        uCenter: shown.center,
        uRings: new Float32Array([...rings, ...Array.from({ length: 12 - rings.length }, () => 0)]),
        uBlur: shown.blur,
        uSplit: shown.split,
        uGlow: shown.glow,
        uFlash: shown.flash,
        uLines: shown.lines,
        uLineTint: shown.lineTint,
        uInk: shown.ink,
        uInkAt: shown.inkAt,
        uInkPaper: shown.paper,
        uInkDark: shown.dark,
        uNight: shown.night,
      });
      full();
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    if (shot && !cracked) {
      even.use({ uFrom: still.texture });
      full();
    }
    gl.enable(gl.BLEND);
    const pane = (values: Record<string, number | P>) => {
      gl.bindVertexArray(pieces);
      shard.use({ uFrame: still.texture, uRes: size, uClear: 0, uGone: 0, ...values });
      gl.drawArrays(gl.TRIANGLES, 0, glass.length / 8);
      gl.bindVertexArray(null);
    };
    if (cracked)
      pane({
        uCenter: screen,
        uGone: Math.max(0, t - beats.shatter),
        uCrack: ramp(t, beats.smash + 0.02, beats.shatter),
        uReach: ramp(t, beats.smash, beats.smash + 0.22) * 5,
        uFade: 1 - ramp(t, beats.end - 0.45, beats.end - 0.05),
      });
    if (shown.crack)
      pane({
        uClear: 1,
        uCenter: button,
        uCrack: shown.crack,
        uReach: ramp(t, beats.strike, 0.18) * 5,
      });
    if (broken) last = null;
  };

  /** All that can be done ahead, bit by bit. */
  function* work() {
    // The driver gets one at a time: the page has pictures of its own to show in between.
    const programs = [...brushes.programs, down, up, streak, flow, flame, film, even, shard];
    for (const p of programs) {
      p.make();
      yield "wait" as const;
    }
    yield* brushes.prepare();
    for (const p of programs) {
      while (!p.ready()) yield "wait" as const;
      p.read();
      yield;
    }
    brushes.grain();
    yield "wait" as const;
    // The driver builds a pipeline at its first draw: do that now, not in the middle of the show.
    resize(48, 96);
    for (const at of [0, ...Object.values(beats).filter((beat) => typeof beat === "number")]) {
      render(at + 0.02, [0, 0]);
      yield "wait" as const;
    }
    resize(2, 2);
  }
  return { resize, render, work: work() };
}

/** Glass broken from the middle out: rays and rings, each piece with its own middle and number. */
function fracture() {
  const rays = 19;
  const circles = 8;
  const at = (i: number, j: number): P => {
    const a = ((i + (rand((i % rays) * 7.3 + j * 3.1) - 0.5) * 0.75) / rays) * Math.PI * 2;
    const r = j ? 5 * (j / circles) ** 1.9 * (0.8 + rand((i % rays) * 3.7 + j * 11) * 0.4) : 0;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const data: number[] = [];
  let seed = 1;
  const piece = (corners: readonly [P, P, P]) => {
    const x = (corners[0][0] + corners[1][0] + corners[2][0]) / 3;
    const y = (corners[0][1] + corners[1][1] + corners[2][1]) / 3;
    for (const [i, c] of corners.entries())
      data.push(...c, x, y, Number(i === 0), Number(i === 1), Number(i === 2), seed);
    seed++;
  };
  for (let i = 0; i < rays; i++)
    for (let j = 0; j < circles; j++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (j) piece([a, b, c]);
      piece([a, c, d]);
    }
  return new Float32Array(data);
}
