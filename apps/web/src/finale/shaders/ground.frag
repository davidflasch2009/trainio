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
  vec3 n = normalize(normal + vec3(a.g - .5, 0., b.g - .5) * .55);
  float day = dot(n, uSun) + (b.r - .5) * .22;
  vec3 c = mix(uShade, uLit, cel(day, .3) * .55 + cel(day, .4) * .45);
  c = mix(c, uShade * .55, cel(-day, -.12));
  c *= .82 + .3 * cel(a.b, .55);
  float far = length(at - uEye);
  /* Cracks run out from where something hit; they glow while it is hot. */
  float from = length(at.xz - uCrater.xy), fine = smoothstep(70., 12., far);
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
