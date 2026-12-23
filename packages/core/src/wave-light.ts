import { beats, frontAt, reachOf, type Box, type Size } from "./wave.ts";

/** What this needs of WebGL 2: the browser's and the one of `expo-gl` both have it. */
type Gl<Shader, Program, Texture, Place> = {
  readonly [
    k in
      | "VERTEX_SHADER"
      | "FRAGMENT_SHADER"
      | "TEXTURE_2D"
      | "TEXTURE_MIN_FILTER"
      | "TEXTURE_MAG_FILTER"
      | "LINEAR"
      | "RGBA"
      | "UNSIGNED_BYTE"
      | "BLEND"
      | "ONE"
      | "ONE_MINUS_SRC_ALPHA"
      | "FUNC_ADD"
      | "MAX"
      | "COLOR_BUFFER_BIT"
      | "TRIANGLES"
      | "TRIANGLE_STRIP"
  ]: number;
} & {
  createShader(type: number): Shader | null;
  shaderSource(shader: Shader, source: string): void;
  compileShader(shader: Shader): void;
  createProgram(): Program | null;
  attachShader(program: Program, shader: Shader): void;
  linkProgram(program: Program): void;
  useProgram(program: Program): void;
  getUniformLocation(program: Program, name: string): Place | null;
  uniform4f(at: Place | null, x: number, y: number, z: number, w: number): void;
  createTexture(): Texture;
  bindTexture(target: number, texture: Texture): void;
  texParameteri(target: number, name: number, value: number): void;
  texImage2D(
    target: number,
    level: number,
    kept: number,
    w: number,
    h: number,
    border: number,
    format: number,
    type: number,
    from: Uint8Array,
  ): void;
  enable(what: number): void;
  blendFunc(from: number, to: number): void;
  blendEquation(how: number): void;
  viewport(x: number, y: number, w: number, h: number): void;
  clearColor(r: number, g: number, b: number, a: number): void;
  clear(what: number): void;
  drawArrays(mode: number, first: number, count: number): void;
  drawArraysInstanced(mode: number, first: number, count: number, times: number): void;
};

/** For so long after the blow the picture is a drawing. */
const drawn = 0.045;

/** Places are in points from the button, y down. */
const head = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uGrain;
/* The middle of the button and half its size; the size of the screen, that of a pixel, and how far
   the wave has to go; the time, how long ago the blow was, and how far the wave has come. */
uniform vec4 uButton, uScreen, uNow;
#define uSize uScreen.xy
#define uPixel uScreen.z
#define uReach uScreen.w
#define uTime uNow.x
#define uSince uNow.y
#define uFront uNow.z
const float hit = ${beats.hit.toFixed(3)}, calm = ${beats.calm.toFixed(3)}, end = ${beats.end.toFixed(3)}, circle = 6.2831853;
const vec3 ink = vec3(.01, .05, .3);

vec4 pick(int x, int y) { return texelFetch(uGrain, ivec2(x, y) & 127, 0); }
vec2 to(float turn) { return vec2(cos(turn * circle), sin(turn * circle)); }
/* Where the lightning comes from: the far edge of the screen, a little aside. */
vec2 sky() {
  return vec2(uSize.x * (uButton.x < uSize.x * .6 ? .2 : -.2), uButton.y > uSize.y * .3 ? -uButton.y - 30. : uSize.y - uButton.y + 30.);
}
/* How much of the lightning is left, and of the wave. */
float bolts() { return uSince > 0. ? 1. - smoothstep(.1, .24, uSince) : 0.; }
float wave() { return uSince > 0. ? 1. - smoothstep(.37, .5, uSince) : 0.; }
/* The drawing is ink on white paper. */
bool drawn() { return uSince > 0. && uSince < ${drawn}; }
/* Light covers what is behind it as far as it shines. */
vec4 shining(vec3 c) { c = 1. - exp(-c); return vec4(c, max(c.r, max(c.g, c.b))); }
vec4 place(vec2 p) { p += uButton.xy; return vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., 0., 1.); }
const vec4 nowhere = vec4(9., 9., 9., 1.);
`;

const whole = `${head}
void main() {
  gl_Position = vec4(vec2(gl_VertexID << 1 & 2, gl_VertexID & 2) * 2. - 1., 0., 1.);
}`;

/** The strike, the wave and what glows behind it, over the whole screen. */
const light = `${head}
out vec4 color;

vec4 soft(vec2 x) { vec2 i = floor(x), f = x - i; return texture(uGrain, (i + f * f * (3. - 2. * f) + .5) / 128.); }

/* A line of light, white-hot in the middle and blue around it. */
vec3 beam(float d, float w) {
  float wide = exp(-d / (w * 13.)), near = wide * wide * wide * wide;
  return vec3(2.2, 2.8, 2.9) * smoothstep(w, 0., d) + vec3(.2, .64, 1.2) * near + vec3(.015, .1, .55) * wide;
}

/* Lines that point at the blow, as a manga draws them. */
float rays(vec2 at, float far, int row, float from) {
  float many = floor(46. + uReach * .13), i = (atan(at.y, at.x) / circle + .5) * many, wide = far * circle / many;
  vec4 r = pick(int(i), row);
  float start = from * (.5 + 1.4 * r.x);
  float w = clamp((far - start) / (start + 160.), 0., 1.) * (.06 + .4 * r.y) * wide;
  return clamp((w - abs(fract(i) - .5) * wide) / uPixel + .5, 0., 1.) * min(1., w / uPixel) * step(.25, r.z);
}

void main() {
  vec2 at = vec2(gl_FragCoord.x * uPixel, uSize.y - gl_FragCoord.y * uPixel) - uButton.xy;
  float s = uSince, far = length(at), strike = bolts(), power = wave();
  if (drawn()) {
    float lines = max(rays(at, far, 91, 120.), smoothstep(.55, 1.1, far / uReach) * .85);
    color = vec4(mix(vec3(.93, .98, 1.), ink, lines), 1.);
    return;
  }
  color = vec4(0.);
  if (s > 0. && power <= 0.) return;

  /* The button gathers light until it is hit, and burns on for a while. */
  float load = min(uTime / hit, 1.), heat = s > 0. ? exp(-s * 9.) * power : load * load;
  vec3 glow = vec3(0.);
  if (heat > 0.) {
    float corner = min(uButton.z, uButton.w) * .7;
    vec2 q = abs(at) - uButton.zw + corner;
    float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner;
    glow = (beam(abs(edge), 1.6 + 1.6 * heat) + vec3(.07, .45, 1.2) * exp(-max(edge, 0.) / (16. + 46. * heat))) * heat;
  }
  if (s <= 0.) glow += beam(abs(far - 330. * pow(1. - load, 1.6)), 2.4) * load * .5;

  if (strike > 0.) {
    vec2 from = sky();
    vec3 blow = vec3(.03, .2, 1.1) * exp(-length(at - from * clamp(dot(at, from) / dot(from, from), 0., 1.)) / 64.);
    blow += mix(vec3(.03, .38, 1.8), vec3(.9, 1.5, 1.8), smoothstep(.2, 1.2, far / uReach)) * rays(at, far - s * 1500., 90, 60. + s * 900.) * strike;
    /* The flare of a lens, and the flash. */
    blow += vec3(.86, 1.9, 2.9) * exp(-abs(at.y) / 3. - abs(at.x) / (260. + 700. * s));
    blow += vec3(.05, .28, 1.2) * exp(-abs(at.y) / 30. - abs(at.x) / 420.);
    blow += (vec3(3., 3.6, 3.6) * exp(-far / 80.) + vec3(.06, .43, 1.9) * exp(-far / uReach * 2.)) * exp(-s * 15.);
    glow += blow * strike;
  }

  /* The app lies in the dark until the wave has passed. */
  float dark = .74 * smoothstep(0., hit, uTime);
  if (s > 0.) {
    vec2 dir = at / max(far, 1.);
    vec4 rough = soft(dir * 7. + 40. + s * 9.);
    /* How far ahead of the wave: it is thin and hot in front, with a dome of light behind. */
    float x = far - uFront + ((rough.x - .5) * 9. + (soft(dir * uFront / 24. + s * 30.).y - .5) * 6.) * min(1., uFront / 260.);
    vec3 surge = beam(abs(x), mix(6., 3., uFront / uReach)) * (.7 + .7 * rough.y) + vec3(.12, .55, 1.2) * exp(min(x / 44., -x / 12.));
    if (x < 0.) {
      float dome = far / uFront, trail = soft(dir * 30. + far / 210. - s * 5.).x;
      surge += vec3(.04, .25, 1.15) * dome * dome * dome * dome * dome * (.3 + 1.6 * trail * trail);
      /* A softer one runs after it, and the blow has whirled something up. */
      float echo = max(0., 1. - abs(x + 70. + 150. * s) / 26.);
      float mist = soft(at / 170. - dir * s * 1.6).x * .6 + soft(at / 70. - dir * s * 3. + 30.).y * .4;
      surge += vec3(.03, .2, .6) * echo * echo + vec3(.05, .25, 1.27) * smoothstep(.4, .8, mist) * max(0., 1. + x / 700.) * exp(-s * 3.);
    }
    glow += surge * power;
    dark *= smoothstep(-230., 0., x) * power;
  }

  color = shining(glow);
  float dither = (pick(int(gl_FragCoord.x), int(gl_FragCoord.y)).x - .5) / 255.;
  color += vec4(vec3(.004, .014, .05) * dark + dither, dark) * (1. - color.a);
}`;

/** Lightning: every instance is a straight piece of a kinked line. The 1st one strikes, 3 branch
 *  off it, 8 run along the ground to where the wave is, and the others flash up behind the wave. */
const pieces = 30;
const lightning = 26;
const zigzag = `${head}
const int pieces = ${pieces};
out vec2 at;
out float core;
flat out float reach;
flat out float size;
flat out float power;

/* Kinks of 3 sizes, and none at the ends. */
float kink(int bolt, int k, int tick) {
  int row = bolt * 5 + tick * 31;
  float wide = mix(pick(k / 7, row).x, pick(k / 7 + 1, row).x, float(k % 7) / 7.);
  float fine = mix(pick(k / 3 + 20, row).y, pick(k / 3 + 21, row).y, float(k % 3) / 3.);
  return (wide + fine * .6 + pick(k + 40, row).z * .14 - .87) * min(1., float(min(k, pieces - k)) / float(pieces) * 6.);
}
vec2 along(vec2 a, vec2 b, float t, float aside) {
  vec2 way = b - a;
  return mix(a, b, t) + vec2(-way.y, way.x) / max(length(way), 1.) * aside;
}
vec2 point(int bolt, int k, int tick, vec4 r) {
  float t = float(k) / float(pieces), aside = kink(bolt, k, tick);
  if (bolt == 0) return along(sky(), vec2(0.), t, aside * 200.);
  if (bolt < 4) {
    int from = 2 + int(r.x * 9.);
    vec2 a = along(sky(), vec2(0.), float(from) / float(pieces), kink(0, from, tick) * 200.);
    return along(a, a + vec2((r.y - .5) * 420., (90. + 200. * r.z) * -sign(sky().y)), t, aside * 120.);
  }
  if (bolt < 12) return along(vec2(0.), to((float(bolt) + .8 * r.x) / 8.) * uFront * (.75 + .3 * r.y), t, aside * min(110., uFront * .4));
  return to(r.x + (t - .5) * (.08 + .16 * r.y)) * max(0., uFront - 14. - 70. * r.z * r.z + aside * min(90., uFront * .25));
}

void main() {
  int bolt = gl_InstanceID / pieces, k = gl_InstanceID % pieces, tick = int(uTime * 24.);
  float t = float(k + (gl_VertexID & 1)) / float(pieces);
  vec4 r = pick(bolt, bolt > 3 && bolt < 12 ? 5 : tick * 7);
  vec2 a = point(bolt, k, tick, r), b = point(bolt, k + 1, tick, r), way = b - a;
  size = length(way);
  way /= max(size, .01);
  power = bolt < 12 ? bolts() * (bolt < 4 ? .6 + .4 * step(.3, pick(tick, 3).x) : 1.) : wave() * step(.3, r.w);
  float w = (bolt == 0 ? 4.4 : 2.6) * (.4 + .6 * power);
  reach = w * (bolt == 0 ? 7. : 4.6);
  core = w * (.7 + .5 * pick(k + (gl_VertexID & 1), bolt).w) * (bolt == 0 ? 1. : bolt < 12 ? 1. - .7 * t : min(1., 6. * min(t, 1. - t) + .3));
  at = vec2(mix(-reach, size + reach, float(gl_VertexID & 1)), (float(gl_VertexID >> 1) * 2. - 1.) * reach);
  gl_Position = power > 0. ? place(a + way * at.x + vec2(-way.y, way.x) * at.y) : nowhere;
}`;

const zap = `${head}
in vec2 at;
in float core;
flat in float reach;
flat in float size;
flat in float power;
out vec4 color;
void main() {
  float d = length(vec2(max(0., max(-at.x, at.x - size)), at.y));
  if (drawn()) color = vec4(ink, 1.) * clamp((core - d) / uPixel + .5, 0., 1.);
  /* White-hot at first, and blue when it dies down. */
  else color = shining((vec3(1.1, 1.3, 1.3) * smoothstep(core, 0., d) * 3. * power * power + vec3(.12, .6, 1.4) * exp(-d / core * .5) * smoothstep(reach, reach * .3, d) * 1.4) * power);
}`;

/** Sparks and splinters: they fly in until the blow and out from it. */
const splinters = 44;
const bits = `${head}
out vec2 uv;
out vec3 tint;
out float left;
flat out float slow;
flat out float glass;

vec2 where(vec4 a, vec4 b, float t) {
  vec2 dir = to(a.x), rim = dir * min(uButton.z / max(abs(dir.x), .01), uButton.w / max(abs(dir.y), .01));
  if (t < hit) {
    float k = clamp(t / hit * (1. + b.x * .5), 0., 1.);
    return rim * .9 + dir * (40. + 330. * a.y) * (1. - k * k * k);
  }
  float s = t - hit, drag = 2.4 + 3.4 * b.y, v = 190. + uReach * (.5 + 5. * a.y * a.y);
  return rim * .3 * a.z + dir * v * (1. - exp(-drag * s)) / drag + vec2(0., 620. * b.z * s * s);
}

void main() {
  int i = gl_InstanceID;
  vec4 a = pick(i, 100 + (i >> 7)), b = pick(i, 110 + (i >> 7));
  glass = step(float(i), float(${splinters}) - .5);
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  float struck = step(0., uSince), age = uSince / mix(.3, 1.05, b.w * b.w);
  vec2 now = where(a, b, uTime), way = now - where(a, b, max(uTime - .024, struck * hit)), p;
  float far = length(way);
  way = far > .01 ? way / far : vec2(1., 0.);
  left = 1. - smoothstep(.5, 1., age);
  if (glass > .5) {
    float spin = b.x + uSince * (1. + 2.6 * a.w) * (b.y > .5 ? 1. : -1.), facing = cos(spin * 11.);
    facing = (facing < 0. ? -1. : 1.) * max(.22, abs(facing));
    vec2 up = to(spin), q = uv * vec2(2. + 3.4 * a.w, 7. + 17. * a.z * a.z) * mix(.3, 1., left) * struck;
    p = now + vec2(up.y, -up.x) * q.x * facing + up * q.y;
    tint = vec3(pow(abs(facing), 5.), a.y * 1.2 - .6, 0.);
  } else {
    float w = (2.2 + 4.4 * a.w * a.w) * mix(1., .5, clamp(age, 0., 1.)), half_ = far * .5 + w;
    slow = w / half_;
    p = now - way * (far * .5 - uv.y * half_) + vec2(-way.y, way.x) * uv.x * w;
    tint = mix(
      vec3(.3, .95, 1.5) * clamp(uTime / hit, 0., 1.),
      mix(mix(vec3(1.5), vec3(.45, 1.1, 1.5), smoothstep(0., .35, age)), vec3(.08, .4, 1.5), smoothstep(.3, .9, age)) * (.7 + .3 * sin(uTime * 70. + b.x * 50.)),
      struck);
  }
  gl_Position = left > 0. ? place(p) : nowhere;
}`;

const shine = `${head}
in vec2 uv;
in vec3 tint;
in float left;
flat in float slow;
flat in float glass;
out vec4 color;
void main() {
  if (glass > .5) {
    /* A splinter's rim shines, and its face when it turns to the light. */
    float inside = (uv.y > tint.y ? (1. - uv.y) / (1. - tint.y) : (1. + uv.y) / (1. + tint.y)) - abs(uv.x);
    if (inside < 0.) discard;
    float lit = clamp(smoothstep(.4, 0., inside) * .8 + tint.x * (.35 + .65 * step(0., uv.x)), 0., 1.);
    color = drawn() ? vec4(ink, 1.) : vec4(mix(vec3(.02, .2, .8), vec3(.8, .97, 1.), lit), 1.) * mix(.45, 1., lit) * left;
    return;
  }
  /* A slow spark is a dot, a fast one a comet with a thin tail. */
  float along = uv.y * .5 + .5;
  float w = mix(pow(along, .7) * sqrt(1. - pow(along, 9.)), sqrt(max(0., 1. - uv.y * uv.y)), slow);
  float body = max(0., 1. - abs(uv.x) / max(w, .001)) * mix(along, 1., slow);
  color = drawn() ? vec4(ink, 1.) * step(.35, body) : shining(tint * (pow(body, 3.) * 4. + body * body * .7) * left);
}`;

/** 4 numbers by chance in each of 128 × 128 points, the same every time. */
const grain = () => {
  let seed = 7;
  return Uint8Array.from({ length: 128 * 128 * 4 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed >>> 24;
  });
};

/** Prepares `gl` and returns how to paint the light at a time, `w` × `h` points wide and high on
 *  `ratio` pixels each. */
export function painter<Shader, Program, Texture, Place>(gl: Gl<Shader, Program, Texture, Place>) {
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, grain());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  const programs = (
    [
      [whole, light, 0],
      [zigzag, zap, lightning * pieces],
      [bits, shine, 460],
    ] as const
  ).map(([vertex, fragment, quads]) => {
    const program = gl.createProgram();
    if (!program) throw new Error("context lost");
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("context lost");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    let places: (Place | null)[] | undefined;
    const placesOf = () =>
      (places ??= ["uButton", "uScreen", "uNow"].map((x) => gl.getUniformLocation(program, x)));
    return { program, placesOf, quads, bolts: vertex === zigzag };
  });
  return {
    programs: programs.map((p) => p.program),
    paint: (t: number, button: Box, { w, h }: Size, ratio: number) => {
      gl.viewport(0, 0, Math.round(w * ratio), Math.round(h * ratio));
      gl.clear(gl.COLOR_BUFFER_BIT);
      const reach = reachOf(button, { w, h });
      const since = t - beats.hit;
      const [bw, bh] = [button.w / 2, button.h / 2];
      for (const { program, placesOf, quads, bolts } of programs) {
        gl.useProgram(program);
        const [at = null, screen = null, now = null] = placesOf();
        gl.uniform4f(at, button.x + bw, button.y + bh, bw, bh);
        gl.uniform4f(screen, w, h, 1 / ratio, reach);
        gl.uniform4f(now, t, since, frontAt(t, reach), 0);
        // Where the pieces of a line meet, their light must not add up.
        gl.blendEquation(bolts && since > drawn ? gl.MAX : gl.FUNC_ADD);
        if (quads) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, quads);
        else gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
  };
}
