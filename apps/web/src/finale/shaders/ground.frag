uniform sampler2D uNoise;
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHaze;
uniform vec3 uHeat;
uniform vec4 uCrater;
uniform float uFar;
uniform float uTime;
uniform vec4 uLamps[4];
uniform vec3 uLampTints[4];
in vec3 at;
in vec3 normal;
out vec4 color;

float cel(float e, float to) {
  float w = fwidth(e) * .8 + .01;
  return smoothstep(to - w, to + w, e);
}

void main() {
  vec4 a = texture(uNoise, at.xz * .043), b = texture(uNoise, at.xz * .21 + .4);
  /* Waves of sand: long strokes across the plain, as a brush would lay them. */
  float waves = texture(uNoise, vec2(at.x * .014 + at.z * .004, at.z * .062 - at.x * .02)).r + (b.r - .5) * .16;
  float far = length(at - uEye), from = length(at.xz - uCrater.xy);
  float rough = mix(.12, .6, smoothstep(15., 70., far));
  /* A great blast combs the whole plain. */
  float combed = smoothstep(12., 30., uCrater.z);
  float comb = texture(uNoise, vec2(atan(at.x - uCrater.x, at.z - uCrater.y) * 9., from * .003 - uTime * .2)).r;
  waves = mix(waves, comb + (b.r - .5) * .05, combed);
  vec3 n = normalize(normal + vec3(a.g - .5, 0., b.g - .5) * rough * (1. - .8 * combed));
  float day = dot(n, uSun);
  vec3 dim = mix(uShade, uLit, .42);
  vec3 c = mix(dim, uLit, cel(waves, .47));
  c = mix(c, uLit * 1.18, cel(waves, .6) * .7);
  c = mix(c, dim * .8, cel(-day, -.3) * .8);
  c = mix(c, uShade, cel(-day, -.12));
  float crest = abs(fract(waves * 11. + b.g * .3) - .5);
  c = mix(c, dim * .75, smoothstep(fwidth(waves) * 11. + .012, 0., crest) * smoothstep(40., 8., far) * .8);
  /* Cracks run out from where something hit; they glow while it is hot. */
  float fine = smoothstep(70., 12., far);
  float crack = abs(a.r - .5) + abs(b.r - .5) * .12;
  float wide = .004 + .03 * exp(-from * .22) * min(1., uCrater.z);
  float gap = smoothstep(wide + .006, wide, crack) * fine;
  c = mix(c, uShade * .12, gap);
  c += uHeat * gap * exp(-from * .16) * (1.4 + .5 * sin(uTime * 13. + from * 2.));
  c += uHeat * .16 * exp(-from * .5);
  for (int i = 0; i < 4; i++) {
    vec3 to = uLamps[i].xyz - at;
    float reach = length(to), near = uLamps[i].w / (uLamps[i].w + reach * reach);
    c += uLampTints[i] * near * (.18 + .8 * cel(dot(n, to / reach), .35)) * (uLit + .06);
  }
  color = vec4(mix(c, uHaze, smoothstep(uFar * .25, uFar, far)), 0.);
}
