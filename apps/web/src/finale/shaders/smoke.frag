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
flat in vec4 lobes[10];
out vec4 color;

/* Every billow is made of small ones. */
float curl(vec2 p) {
  return texture(uNoise, p * .3 + chance.xy).b + .45 * texture(uNoise, p * .72 + chance.yz).b;
}

void main() {
  float spin = chance.x * 6.28 + uTime * (chance.y - .5) * .7;
  vec2 q = turn(spin) * uv;
  vec2 p = q * .16 + chance.yz * 3. + uTime * .02;
  q += (texture(uNoise, p).rg - .5) * .3 + (texture(uNoise, p * 4.).rg - .5) * .07;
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
  float curled = curl(q);
  top += (curled - 1.05) * .3;
  if (top < 0.) discard;
  lean = lean * .8 + q * .3 + (curled - vec2(curl(q + vec2(.03, 0.)), curl(q + vec2(0., .03)))) * 3.4;
  lean = turn(-spin) * lean;
  vec3 n = normalize(uRight * lean.x + uUp * lean.y - uFront * sqrt(max(.04, 1. - min(1., dot(lean, lean)))));
  float day = dot(n, uSun), fold = smoothstep(.07, 0., top - next);
  vec3 c = mix(uShade, uLit, smoothstep(.0, .07, day - fold * .12));
  c = mix(c, uLit * 1.3, smoothstep(.62, .68, day) * .7);
  c = mix(c, uShade * .62, smoothstep(.34, .42, fold * .16 - day));
  c += uHot * exp(-gone * 7.) * (1.1 - length(q) * .6);
  for (int i = 0; i < 4; i++) {
    vec3 to = uLamps[i].xyz - at;
    float reach = length(to), near = uLamps[i].w / (uLamps[i].w + reach * reach);
    c += uLampTints[i] * near * (.12 + smoothstep(.1, .2, dot(n, to / reach))) * (uLit * .7 + .1);
  }
  color = vec4(c, 0.);
}
