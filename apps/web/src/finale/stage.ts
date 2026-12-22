import { beats } from "./beats.ts";
import { createBrushes } from "./brushes.ts";
import { rand, ramp, type P } from "./ease.ts";
import { program, target } from "./gl.ts";
import { createScenes, rings, screen, shake } from "./scenes.ts";
import downFrag from "./shaders/down.frag?raw";
import finalFrag from "./shaders/final.frag?raw";
import quadVert from "./shaders/quad.vert?raw";
import shardFrag from "./shaders/shard.frag?raw";
import shardVert from "./shaders/shard.vert?raw";
import upFrag from "./shaders/up.frag?raw";

/** Films the scenes: the painted light glows, the picture shakes, tears and breaks like glass. */
export function createStage(gl: WebGL2RenderingContext) {
  const deep =
    gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
  const format = deep ? gl.RGBA16F : gl.RGBA8;
  const brushes = createBrushes(gl, format);
  const paint = createScenes(brushes);
  const down = program(gl, quadVert, downFrag);
  const up = program(gl, quadVert, upFrag);
  const film = program(gl, quadVert, finalFrag);
  const shard = program(gl, shardVert, shardFrag);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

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

  const canvasOf = (w: number, h: number) => ({
    size: [w, h] as const,
    scene: target(gl, w, h, format),
    still: target(gl, w, h, gl.RGBA8),
    blooms: Array.from({ length: 6 }, (_, i) =>
      target(gl, Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), format),
    ),
  });
  let sheets = canvasOf(2, 2);
  const resize = (w: number, h: number) => {
    for (const x of [sheets.scene, sheets.still, ...sheets.blooms]) x.free();
    gl.canvas.width = w;
    gl.canvas.height = h;
    brushes.resize(w, h);
    sheets = canvasOf(w, h);
  };

  const render = (t: number, button: P) => {
    const { size, scene, still, blooms } = sheets;
    const [w, h] = size;
    const short = Math.min(w, h);
    const cracked = t >= beats.smash;
    const broken = t >= beats.shatter;

    gl.enable(gl.BLEND);
    scene.bind();
    gl.clearColor(0, 0, 0, t >= beats.hush && !broken ? 1 : 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const shot = paint(t, button, [w / short, h / short]);

    gl.disable(gl.BLEND);
    let from = scene;
    for (const [i, to] of blooms.entries()) {
      to.bind();
      down.use({ uFrom: from.texture, uFirst: i ? 0 : 1 });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = to;
    }
    gl.enable(gl.BLEND);
    for (const to of blooms.toReversed().slice(1)) {
      to.bind();
      up.use({ uFrom: from.texture });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = to;
    }

    const develop = () => {
      film.use({
        uScene: scene.texture,
        uBloom: from.texture,
        uNoise: brushes.noise,
        uRes: size,
        uTime: t,
        uCenter: shot.center,
        uRings: rings(t, button),
        uShake: shake(t),
        uBlur: shot.blur,
        uSplit: shot.split,
        uGlow: shot.glow,
        uFlash: shot.flash,
        uInk: shot.ink,
        uInkAt: shot.inkAt,
        uInkPaper: shot.paper,
        uInkDark: shot.dark,
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const pane = (values: Record<string, number | P>) => {
      gl.bindVertexArray(pieces);
      shard.use({ uFrame: still.texture, uRes: size, uClear: 0, uGone: 0, ...values });
      gl.drawArrays(gl.TRIANGLES, 0, glass.length / 8);
      gl.bindVertexArray(null);
    };
    if (cracked && !broken) {
      gl.disable(gl.BLEND);
      still.bind();
      develop();
      gl.enable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (cracked)
      pane({
        uCenter: screen,
        uGone: Math.max(0, t - beats.shatter),
        uCrack: ramp(t, beats.smash + 0.02, beats.shatter),
        uReach: ramp(t, beats.smash, beats.smash + 0.22) * 5,
        uFade: 1 - ramp(t, beats.end - 0.45, beats.end - 0.05),
      });
    if (!cracked || broken) develop();
    if (t > beats.strike && t < beats.dark)
      pane({
        uClear: 1,
        uCenter: button,
        uCrack: 1 - ramp(t, 0.3, 0.44),
        uReach: ramp(t, beats.strike, 0.18) * 5,
      });
  };

  /** All that can be done ahead, bit by bit. */
  function* work() {
    yield* brushes.prepare();
    // The driver builds a pipeline at its first draw: do that now, not in the middle of the show.
    resize(32, 64);
    for (const t of [0.02, 0.07, 0.6, 1.2, 2.1, 2.3, 3.6, 4.2, 5.5, 5.8, 6, 6.5]) {
      render(t, [0, 0]);
      yield;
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
