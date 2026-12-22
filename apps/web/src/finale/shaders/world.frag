uniform sampler2D uNoise;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uShot;
uniform float uTime;
uniform float uSince;
uniform float uLevel;
uniform float uSeed;
uniform float uIris;
uniform vec3 uBack;
uniform vec3 uBurst;
uniform vec3 uShade;
out vec4 color;

vec4 tex(vec2 p) { return texture(uNoise, p); }
float band(float e, float at) {
  float w = fwidth(e) * .75 + 1e-5;
  return smoothstep(at - w, at + w, e);
}

/* Lines that point at the middle, thin at the tip: the drawn focus lines of a manga page. */
float wedges(vec2 q, float n, float seed, float inner, float fill) {
  float r = length(q), a = atan(q.y, q.x) / (2. * PI) + .5, v = 0.;
  for (float k = 0.; k < 2.; k++) {
    float m = floor(n * (1. + k * .63)), c = a * m, f = abs(fract(c) - .5);
    vec3 h = rnd(floor(c), seed + k * 17., 3.);
    float start = inner * (.7 + 1.3 * h.y);
    float w = step(1. - fill, h.x) * (.1 + .4 * h.z) * smoothstep(start, start + 1.7, r);
    float px = m / PI / (r * min(uRes.x, uRes.y));
    v = max(v, clamp((w - f) / px + .5, 0., 1.) * step(.001, w));
  }
  return v;
}

/* A flash as it is cut from paper: long and short tips, redrawn with every seed. */
float star(vec2 q, float n, float seed, float size) {
  float c = (atan(q.y, q.x) / (2. * PI) + .5) * n, f = abs(fract(c) - .5) * 2.;
  vec3 h = rnd(floor(c), seed, 1.);
  return mix(size * (.55 + 1.1 * h.x * h.x), size * (.3 + .1 * h.y), pow(f, .75)) - length(q);
}

vec3 heat(float e) {
  vec3 c = vec3(.012, .004, .05);
  c = mix(c, vec3(.07, .012, .3), band(e, .12));
  c = mix(c, vec3(.5, .012, .46), band(e, .27));
  c = mix(c, vec3(1.35, .07, .12), band(e, .43));
  c = mix(c, vec3(1.9, .5, .02), band(e, .59));
  c = mix(c, vec3(2.4, 1.5, .22), band(e, .77));
  return mix(c, vec3(4.2, 3.9, 3.2), band(e, .98));
}

vec4 over(vec4 top, vec4 below) { return top + below * (1. - top.a); }

/* The blow itself, over the app: lines of ink and a flash cut from paper around the button. */
vec4 strike(vec2 q) {
  float seed = floor(uTime * 12.);
  float lines = wedges(q, 56., seed, .42, uShade.r > 0. ? .26 : .52);
  vec4 c = vec4(uShade, 1.) * lines * smoothstep(.1, .5, uSince);
  c = over(vec4(0., 0., 0., 1.) * band(star(q, 19., seed, .8 * uSince) + .045, 0.), c);
  c = over(vec4(4., 4., 4., 1.) * band(star(q, 19., seed, .8 * uSince), 0.), c);
  return c * step(.01, uSince);
}

vec4 inhale(vec2 q) {
  float r = length(q), a = atan(q.y, q.x) / (2. * PI), l = log(r + .02);
  float rough = tex(vec2(a * 5., l * .5 + uTime * .9)).r * .7 + tex(vec2(a * 14., l + uTime * 1.7)).r * .3;
  float hole = uIris * (.55 + rough * .9);
  float shut = 1. - step(.01, uIris);
  float dark = max(shut, band(r - hole, 0.));
  float rim = exp(-abs(r - hole) * 26.) * (1. - shut);
  vec3 glow = mix(vec3(.1, .9, 1.6), vec3(1.7, .12, .9), smoothstep(-.3, .3, sin(a * 2. * PI * 2. + uTime * 9.)));

  vec2 flow = vec2(a * 4. + l * .42, l * .16 + uTime * .55);
  float n = tex(flow * vec2(1., .5)).r + (tex(flow * vec2(4., .5) + .3).r - .5) * .4;
  float fine = .03 + fwidth(n);
  float strands = (smoothstep(fine, 0., abs(n - .5)) + .6 * smoothstep(fine, 0., abs(n - .42))) * .03 / fine;
  float pull = smoothstep(uSeed, .1, r) * uLevel;
  float core = .13 * uLevel;
  float ring = exp(-abs(r - core) * 70.) * uLevel;
  vec3 c = vec3(.006, .003, .02);
  c += (strands * pull * 1.7 + tex(flow * .7).g * pull * pull * .1) * glow;
  c += glow * .018 * uLevel / (abs(r - core) + .02);
  c += ring * vec3(4., 3.8, 3.4);
  c *= mix(1., smoothstep(core * .72, core, r), step(.001, core));
  vec3 lit = glow * rim * 3. + uShade * .005 / (r * r + .02) * (1. - dark);
  return over(strike(q) * (1. - dark), vec4(c * dark + lit, dark));
}

vec3 blast(vec2 q) {
  float r = length(q), a = atan(q.y, q.x) / (2. * PI), l = log(r + .05);
  float t = uSince, size = max(2.9, uLevel) * (1. - exp(-t * 7.));
  float drawn = floor(t * 12.) / 12.;
  vec2 flow = vec2(a * 5., l * .28 - t * .75);
  float tongues = tex(flow).r * .6 + tex(flow * vec2(3., 1.6) + drawn * .37).r * .4;
  vec2 z = q * .3 / (.35 + t * 1.5);
  float puffs = tex(z + .13).b * .62 + tex(z * 2.3 + .5 + drawn * .02).b * .38;
  float e = (size - r) * .26 + .26 + (tongues - .5) * 2.1 + (puffs - .62) * .9;
  e += .15 / (r + .1) * exp(-t * 2.) - t * .5;
  vec3 c = heat(e);
  float lines = wedges(q, 90., floor(t * 12.) + uSeed, .55, .3) * exp(-t * 1.5);
  return mix(c, vec3(3., 2.6, 2.), lines * .7);
}

vec3 flight(vec2 q) {
  float r = length(q), a = atan(q.y, q.x) / (2. * PI), l = log(r + .03);
  vec2 flow = vec2(a * 3. + l * .1, l * .3 - uTime * .55);
  float e = tex(flow).r * .62 + tex(flow * vec2(2., 2.4) + .41).r * .38 + (r - .8) * .08;
  vec3 c = vec3(.004, .003, .022);
  c = mix(c, vec3(.018, .01, .1), band(e, .44));
  c = mix(c, vec3(.04, .02, .27), band(e, .53));
  c = mix(c, vec3(.1, .06, .62), band(e, .61));
  c = mix(c, vec3(.1, .7, 1.7), band(e, .69));
  c += vec3(.22, .4, 1.) * wedges(q, 70., floor(uTime * 12.), .5, .14);
  return c * smoothstep(-.1, .7, r) + vec3(.05, .02, .2) / (r + .25) * .3;
}

vec3 panel(vec2 q) {
  float r = length(q), seed = floor(uTime * 12.) + uSeed * 31.;
  vec3 c = uBack;
  vec2 g = turn(.5) * q * 15.;
  c = mix(c, uShade, band(clamp(r * .5 - .15, 0., .62) - length(fract(g) - .5), 0.) * .85);
  c = mix(c, uShade * .25, wedges(q, 64., seed, .75, .42));
  float size = mix(1.2, .62, uSince);
  c = mix(c, uBurst, band(star(q, 26., seed, 1.3 * size), 0.));
  c = mix(c, vec3(1.7, 1.5, 1.), band(star(q, 22., seed + 5., .95 * size), 0.));
  return mix(c, vec3(2.6), band(star(q, 17., seed + 9., .66 * size), 0.));
}

/* His aura: flames of cut paper on a cracked ground, blue once his hair burns (uSeed). */
vec3 power(vec2 q) {
  q /= uIris;
  float t = uSince, r = length(q), a = atan(q.y, q.x) / (2. * PI);
  float rays = tex(vec2(a * 2. + t * .05, t * .11)).r * .6 + tex(vec2(a * 6. - t * .08, .3 + t * .2)).r * .4;
  vec3 c = mix(vec3(.006, .004, .035), vec3(.03, .012, .17), band(rays, .47));
  c = mix(c, vec3(.1, .02, .36), band(rays + uLevel * .12, .58));
  c = mix(c, vec3(.5, .05, .7), band(rays + uLevel * .14, .7));

  float depth = max(.02, -.86 - q.y), below = step(q.y, -.86);
  vec2 g = vec2(q.x / (depth + .12), .16 / depth);
  float cracks = abs(tex(g * .16 + .2).r - .5), reach = length(vec2(q.x, depth * 3.));
  vec3 land = mix(vec3(.02, .008, .06), vec3(.09, .02, .2), band(tex(g * .3).b, .55));
  land = mix(land, vec3(2.6, 1., .16), (1. - smoothstep(.0, .03 + .03 * uLevel, cracks)) * smoothstep(2.4, .3, reach));
  land += vec3(1.5, .5, .15) * exp(-reach * 2.2) * (.5 + uLevel);
  c = mix(c, land, below);

  float lift = q.y + 1.02, high = clamp(lift / 2.9, 0., 1.);
  vec2 up = vec2(q.x * .5, q.y * .13 - t * .95);
  float n = tex(up).r * .5 + tex(up * vec2(2.7, 2.2) + .37).g * .32 + tex(up * vec2(6., 3.) + .7).r * .18;
  float sway = (tex(vec2(.3, q.y * .22 - t * .7)).r - .5) * high;
  float wide = mix(.92, 1.3, uLevel) * smoothstep(-.02, .45, lift) * (1. - high * .62);
  float e = .8 - pow(abs(q.x + sway * .6) / max(wide, .02), 2.) * .62 + (n - .5) * (1.7 + high) - high * high * mix(.75, .3, uLevel);
  e *= smoothstep(-.03, .02, lift);
  c = mix(c, uSeed > 0. ? vec3(.3, .02, .9) : vec3(.02, .2, 1.1), band(e, .12));
  c = mix(c, uSeed > 0. ? vec3(1.1, .05, 1.3) : vec3(.05, .9, 1.7), band(e, .2));
  c = mix(c, uSeed > 0. ? vec3(.03, .05, .7) : vec3(.7, .03, .8), band(e, .28));
  c = mix(c, uSeed > 0. ? vec3(.02, .28, 1.5) : vec3(1.7, .24, .05), band(e, .42));
  c = mix(c, uSeed > 0. ? vec3(.06, 1.1, 2.2) : vec3(2.3, 1.2, .1), band(e, .64));
  c = mix(c, uSeed > 0. ? vec3(2.2, 3.2, 3.8) : vec3(3.6, 3., 1.7), band(e, .92));
  float lines = wedges(q + vec2(0., .1), 80., floor(uTime * 12.), 1.15 - uLevel * .5, .12 + uLevel * .2);
  return mix(c, vec3(2.6, 2., 1.5), lines * (.35 + uLevel * .6));
}

vec3 rush(vec2 q) {
  float r = length(q), a = atan(q.y, q.x) / (2. * PI), l = log(r + .02);
  vec2 flow = vec2(a * 7., l * .14 - uTime * 1.1);
  float e = tex(flow).r * .6 + tex(flow * vec2(3., 1.) + .2).r * .4 + .22 / (r + .3) - .16;
  vec3 c = vec3(.01, .004, .06);
  c = mix(c, vec3(.07, .015, .42), band(e, .42));
  c = mix(c, vec3(.8, .03, .55), band(e, .54));
  c = mix(c, vec3(2.2, .55, .1), band(e, .66));
  c = mix(c, vec3(4., 3., 1.8), band(e, .8));
  float k = floor(uTime * 8.);
  c = mix(c, vec3(.004, .002, .02), wedges(q, 60., k, .6, .34));
  return mix(c, vec3(2.4, 2.3, 2.2), wedges(q, 84., k + 40., .7, .17 - uLevel * .12));
}

/* A stripe torn open across the dark, speed racing through it. */
vec4 slash(vec2 q) {
  q = turn(-uLevel) * q;
  float x = q.x * .07 - uTime * 1.9 * uSeed;
  float n = tex(vec2(x, q.y * .9 + uSeed * .3)).r * .55 + tex(vec2(x * 2.1, q.y * 3.7)).r * .45;
  vec3 c = mix(uShade, uBack, band(n, .44));
  c = mix(c, uBurst, band(n, .56));
  c = mix(c, vec3(3.6), band(n, .66));
  return vec4(c, 1.) * band(uIris - abs(q.y), 0.);
}

void main() {
  vec2 q = (gl_FragCoord.xy * 2. - uRes) / min(uRes.x, uRes.y) - uCenter;
  if (uShot < .5) color = inhale(q);
  else if (uShot < 1.5) color = vec4(blast(q), 1.);
  else if (uShot < 2.5) color = vec4(flight(q), 1.);
  else if (uShot < 3.5) color = vec4(panel(q), 1.);
  else if (uShot < 4.5) color = vec4(power(q), 1.);
  else if (uShot < 5.5) color = vec4(rush(q), 1.);
  else color = slash(q);
}
