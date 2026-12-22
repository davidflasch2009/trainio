uniform sampler2D uNoise;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFront;
uniform vec3 uSun;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHot;
uniform float uFire;
uniform vec3 uFlames[4];
uniform float uTime;
uniform vec4 uLamps[4];
uniform vec3 uLampTints[4];
in vec2 uv;
in vec3 at;
flat in vec3 chance;
flat in float gone;
flat in float inner;
flat in vec4 lobes[10];
out vec4 color;

void main() {
  if (dot(uv, uv) > 1.) discard;
  float spin = chance.x * 6.28 + uTime * (chance.y - .5) * .7;
  vec2 q = turn(spin) * uv;
  vec2 p = q * .16 + chance.yz * 3. + uTime * .02;
  q += (texture(uNoise, p).rg - .5) * .3 + (texture(uNoise, p * 4.).rg - .5) * .07;
  float curled = texture(uNoise, q * .3 + chance.xy).b + .45 * texture(uNoise, q * .72 + chance.yz).b;
  vec2 slope = vec2(dFdx(curled), dFdy(curled)) / max(abs(dFdx(uv.x)), 1e-5);
  /* A heap of round billows. The highest one shows, and it turns away towards its rim. */
  float top = -1., next = -1.;
  vec2 lean = vec2(0.);
  for (int i = 0; i < 10; i++) {
    vec2 d = q - lobes[i].xy;
    float size = lobes[i].z, h = size * size - dot(d, d);
    if (h <= 0.) continue;
    h = sqrt(h) + lobes[i].w;
    next = max(next, min(h, top));
    if (h > top) {
      top = h;
      lean = d / size;
    }
  }
  /* Every billow is made of small ones. */
  top += (curled - 1.05) * .3;
  if (top < 0.) discard;
  lean = turn(-spin) * (lean * .8 + q * .3) - slope * .1;
  float face = sqrt(max(.04, 1. - min(1., dot(lean, lean))));
  vec3 n = normalize(uRight * lean.x + uUp * lean.y - uFront * face);
  float day = dot(n, uSun), fold = smoothstep(.07, 0., top - next);
  vec3 c = mix(uShade, uLit, smoothstep(.0, .07, day - fold * .12));
  c = mix(c, uLit * 1.3, smoothstep(.62, .68, day) * .7);
  c = mix(c, uShade * .62, smoothstep(.34, .42, fold * .16 - day));
  if (uFire > 0.) {
    /* It glows from within: what turns away from the eye is colder, and what is left is smoke. */
    float heat = uFire * (.78 - 2.3 * gone) + inner * .7 + (face - .8) * 1.7 + (curled - 1.05) * .25 - fold * .3;
    vec3 f = mix(c, uFlames[3], smoothstep(.0, .04, heat));
    f = mix(f, uFlames[2], smoothstep(.3, .34, heat));
    f = mix(f, uFlames[1], smoothstep(.7, .75, heat));
    f = mix(f, uFlames[0], smoothstep(1.1, 1.18, heat));
    c = f * (.8 + .3 * face);
  } else c += uHot * exp(-gone * 7.) * (1.1 - length(q) * .6);
  for (int i = 0; i < 4; i++) {
    vec3 to = uLamps[i].xyz - at;
    float reach = length(to), near = uLamps[i].w / (uLamps[i].w + reach * reach);
    c += uLampTints[i] * near * (.12 + smoothstep(.1, .2, dot(n, to / reach))) * (uLit * .7 + .1);
  }
  color = vec4(c, 0.);
}
