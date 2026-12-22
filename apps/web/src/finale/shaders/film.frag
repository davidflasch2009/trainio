uniform sampler2D uScene;
uniform sampler2D uSoft;
uniform sampler2D uDepth;
uniform sampler2D uBloom;
uniform sampler2D uStreak;
uniform sampler2D uNoise;
uniform vec2 uRes;
uniform vec2 uHalf;
uniform mat4 uWas;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFront;
uniform vec2 uCenter;
uniform vec4 uRings[3];
uniform float uOver;
uniform float uTime;
uniform float uBlur;
uniform float uSplit;
uniform float uGlow;
uniform vec3 uFlash;
uniform float uLines;
uniform float uNight;
uniform vec3 uLineTint;
uniform float uInk;
uniform float uInkAt;
uniform vec3 uInkDark;
uniform vec3 uInkPaper;
in vec2 uv;
out vec4 color;

void main() {
  vec2 s = uv * 2. - 1., p = s * uHalf, bend = vec2(0.);
  float light = 0.;
  for (int i = 0; i < 3; i++) {
    vec4 ring = uRings[i];
    if (ring.w <= 0.) continue;
    vec2 d = p - ring.xy;
    float r = length(d) + 1e-4, x = (r - ring.z) / (.04 + ring.z * .12), g = exp(-x * x) * ring.w;
    /* A small ring would be a lens. */
    g *= smoothstep(.15, .6, ring.z);
    bend -= d / r * g * .13;
    light += g * g * .05 * smoothstep(.3, 1., ring.z);
  }
  vec2 at = ((p + bend) / uHalf + 1.) * .5, mid = (uCenter / uHalf + 1.) * .5, dir = at - mid;
  float away = length(p - uCenter) + 1e-4;
  dir *= smoothstep(.1, 1.2, away) * min(1., 1.7 / away);
  vec4 here = texture(uScene, at);

  /* How far this place has moved while the shutter was open, as only the camera moved. */
  vec2 go = vec2(0.);
  if (uOver < .5) {
    float w = (100.0055 / 1000.) / max(1.000111 - (texture(uDepth, at).r * 2. - 1.), 1e-6);
    vec4 was = uWas * vec4(uEye + (uFront + uRight * (at.x * 2. - 1.) + uUp * (at.y * 2. - 1.)) * w, 1.);
    go = ((at * 2. - 1.) - was.xy / max(was.w, .01)) * .5 * uHalf;
    float fast = length(go);
    go *= min(fast, .16) / max(fast, 1e-4) / uHalf * (1. - here.a);
  }
  float grain = rnd(gl_FragCoord.x, gl_FragCoord.y, floor(uTime * 60.)).x;
  vec2 way = dir * (uBlur + uSplit) + go;
  float far = length(way * uRes);
  vec4 scene = here;
  if (far > 1.5) {
    vec3 total = vec3(0.), sum = vec3(0.);
    float cover = 0., n = clamp(ceil(far / 5.), 3., 11.);
    for (float i = 0.; i < n; i++) {
      float k = (i + grain) / n;
      vec4 c = texture(uSoft, at - dir * (k * uBlur + (k - .5) * uSplit) + go * (.5 - k));
      /* A sharp figure must not smear over what races past behind it. */
      vec3 weight = max(vec3(.02), 1. - abs(k * 3. - vec3(.55, 1.5, 2.45)) * .8 * step(.001, uSplit)) * mix(1., mix(1., .04, c.a), step(uOver + here.a, .5));
      sum += min(c.rgb, 6.) * weight;
      total += weight;
      cover += c.a / n;
    }
    scene = mix(here, vec4(sum / total, cover), smoothstep(1.5, 5., far));
  }
  vec3 c = scene.rgb + texture(uBloom, at).rgb * uGlow + texture(uStreak, at).rgb * uGlow * 1.3 + vec3(1.5, 1.8, 2.3) * light + uFlash;

  /* Sharp wedges that shoot in from the rim, each at its own pace. */
  if (uLines > 0.) {
    vec2 q = p - uCenter;
    float r = length(q), a = atan(q.y, q.x) / (2. * PI) + .5, on = 0.;
    for (float i = 0.; i < 2.; i++) {
      float cells = 61. + i * 50., id = floor(a * cells);
      vec3 h = rnd(id, i, 77.);
      float from = 1.75 - uLines * 1.1 + h.x * 1.1 + .16 * sin(uTime * (9. + h.y * 14.) + h.z * 50.);
      float wide = (.06 + .4 * h.y * h.y) * smoothstep(from, from + 1.6, r);
      on += smoothstep(wide, wide * .35, abs(fract(a * cells) - .5 - (h.z - .5) * .3)) * step(from, r);
    }
    c += uLineTint * min(1., on) * min(1., uLines * 1.5);
  }

  c = pow(1. - exp(-c * 1.3 * (1. - uNight)), vec3(1. / 2.2));
  /* Deeper shadows and fuller colours, as after grading. */
  c = mix(c, c * c * (3. - 2. * c), .5);
  c = max(vec3(0.), mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.16));
  if (uInk > 0.) {
    float l = dot(c, vec3(.35, .5, .15)) + (texture(uNoise, p * .9).r - .5) * .14;
    float w = fwidth(l) * .7 + .004;
    c = mix(c, mix(uInkDark, uInkPaper, smoothstep(uInkAt - w, uInkAt + w, l)), uInk);
  }
  c *= 1. - dot(uv - .5, uv - .5) * .55 * (1. - uInk);
  c += (grain - .5) * .028;
  float a = uOver < .5 ? 1. : clamp(max(max(scene.a, uNight), max(max(c.r, c.g), c.b) - .02), 0., 1.);
  color = vec4(clamp(c, 0., 1.) * step(.001, a), a);
}
