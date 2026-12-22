uniform sampler2D uNoise;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFront;
uniform vec3 uSun;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHot;
uniform float uTime;
uniform vec4 uLamps[4];
uniform vec3 uLampTints[4];
in vec2 uv;
in vec3 at;
flat in vec3 chance;
flat in float gone;
flat in float wide;
out vec4 color;

void main() {
  vec2 q = turn(chance.x * 6.28 + uTime * (chance.y - .5) * .7) * uv;
  vec2 p = q * .17 + chance.yz * 3.;
  float puffs = texture(uNoise, p).b, fine = texture(uNoise, p * 2.6 + .3).b;
  float r = length(q);
  float body = 1. - r * (1.06 - puffs * .24) + (puffs - .66) * .8 + (fine - .66) * .34;
  /* It does not fade: it is eaten away from its thin places. */
  float eaten = body - gone * gone * 1.1;
  if (eaten < .05) discard;
  vec2 lean = q * .8 + (vec2(texture(uNoise, p + vec2(.015, 0.)).b, texture(uNoise, p + vec2(0., .015)).b) - puffs) * -5. + (vec2(texture(uNoise, p * 2.6 + vec2(.325, .3)).b, texture(uNoise, p * 2.6 + vec2(.3, .325)).b) - fine) * -1.3;
  lean = turn(-(chance.x * 6.28 + uTime * (chance.y - .5) * .7)) * lean;
  vec3 n = normalize(uRight * lean.x + uUp * lean.y - uFront * sqrt(max(.05, 1. - min(1., dot(lean, lean)))));
  float day = dot(n, uSun);
  vec3 c = mix(uShade, uLit, smoothstep(-.02, .1, day));
  c = mix(c, uLit * 1.35, smoothstep(.55, .63, day) * .6);
  c = mix(c, uShade * .5, smoothstep(.42, .5, -day));
  c = mix(c, uShade * .35, smoothstep(.12, .06, eaten) * .6);
  c += uHot * exp(-gone * 7.) * (1. - r * .6);
  for (int i = 0; i < 4; i++) {
    vec3 to = uLamps[i].xyz - at;
    float reach = length(to), near = uLamps[i].w / (uLamps[i].w + reach * reach);
    c += uLampTints[i] * near * (.12 + smoothstep(.1, .25, dot(n, to / reach))) * (uLit * .7 + .1);
  }
  color = vec4(c, 0.);
}
