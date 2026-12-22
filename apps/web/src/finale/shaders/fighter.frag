uniform sampler2D uFace;
uniform sampler2D uNoise;
uniform float uGone;
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uSunTint;
uniform vec3 uSkyTint;
uniform vec4 uLamps[4];
uniform vec3 uLampTints[4];
uniform vec3 uPaints[24];
uniform vec3 uSeam;
uniform vec3 uGlow;
uniform float uBurn;
uniform float uHull;
uniform float uGhost;
uniform float uFlat;
in vec3 at;
in vec3 normal;
in vec3 still;
in float open;
in float sway;
flat in int paint;
out vec4 color;

float cel(float e, float to) {
  float w = fwidth(e) * .8 + .004;
  return smoothstep(to - w, to + w, e);
}

void main() {
  /* From his feet up he falls to pieces, his bands from their ends. */
  bool cloth = sway > 0. && paint == 9;
  if (uGone > 0. && texture(uNoise, still.xy * .9 + still.z * .6).r + (cloth ? -.4 * sway : still.y * .4) < uGone) discard;
  if (uFlat > 0.) {
    color = vec4(uGlow, 2. - uFlat);
    return;
  }
  vec3 lit = uPaints[paint], shade = uPaints[paint + 12];
  float shut = open;
  if (cloth) {
    /* Bands have a lining below. */
    float top = cel(open, .5);
    lit = mix(uPaints[10], lit, top);
    shade = mix(uPaints[22], shade, top);
    shut = 1.;
  }
  if (paint == 3) {
    /* Braid along the opening, around the arms and the collar. */
    vec2 side = vec2(abs(still.x), still.y - .16);
    float braid = side.x - uSeam.x - max(0., side.y) * uSeam.y;
    braid = still.z > .02 ? braid : 1.;
    braid = min(braid, uSeam.z > 0. ? .52 - dot(side - vec2(.2, .27), vec2(.72, -.69)) : length((side - vec2(.24, .25)) * vec2(1., .67)) - .1);
    if (uSeam.z > 0.) braid = min(braid, .42 - side.y);
    float on = 1. - cel(braid, .018);
    lit = mix(lit, uPaints[4], on);
    shade = mix(shade, uPaints[16], on);
  }
  if (uHull > 0.) {
    color = vec4(paint == 2 && uBurn > 0. ? mix(shade * .2, vec3(1.6, .5, .05), uBurn) : shade * .1, 1.);
    return;
  }
  vec3 n = normalize(normal), eye = normalize(uEye - at);
  float edge = 1. - clamp(dot(n, eye), 0., 1.);
  if (uGhost > 0.) {
    color = vec4(uGlow * uGhost * (.25 + 1.6 * edge * edge), 0.);
    return;
  }
  vec3 head = still - vec3(0., .69, .005);
  float day = dot(n, uSun) + (shut - 1.) * .55;
  if (paint == 2) day += .25 * sin(sway * 9. + still.x * 60.) * (1. - sway);
  /* Cloth lies in folds where it bends: at the hips, the knees and above the boots. */
  float fold = 0.;
  if (paint == 5 || paint == 3) {
    vec3 joints = (still.y + vec3(.04, .47, .82)) * vec3(7., 6., 9.), bends = exp(-joints * joints);
    float bent = bends.x + bends.y + bends.z, wave = texture(uNoise, vec2(still.x + still.z * .7, still.y * .45) * 1.1).r;
    day += (wave - .47) * (.5 + bent);
    fold = cel(bent * .09 - abs(fract(still.y * 7. + wave * 7.) - .5), 0.);
  }
  float key = cel(day, .12), deep = cel(-day, .42);
  vec3 c = mix(shade * uSkyTint, lit * uSunTint, key);
  c = mix(c, shade * uSkyTint * .45, deep * .8);
  c = mix(c, shade * uSkyTint * .7, fold * .85);
  if (paint != 1 && paint != 2) c *= mix(.42, 1., cel(shut, .3));
  if (paint == 0 && still.z > .05) {
    /* What a pencil draws on his chest and belly. */
    vec2 s = vec2(abs(still.x), still.y);
    float row = min(min(abs(s.y - .212), abs(s.y - .15)), abs(s.y - .09)) + step(.055, s.x);
    float breast = abs(s.y - .3 - 5. * (s.x - .06) * (s.x - .06)) + step(.12, s.x);
    float line = min(min(row, breast), s.x + step(.4, s.y) + step(s.y, .05)), w = fwidth(line);
    c = mix(c, shade * uSkyTint * .7, smoothstep(.0028 + w, .0028, line) * clamp(.005 / w, 0., 1.) * .8);
  }
  /* A band of light across the hair. */
  if (paint == 2) {
    float band = cel(1. - abs(sway - .3 + .06 * sin(still.x * 90.)) * 7., .5) * cel(day, -.05);
    c = mix(c, lit * 1.9 * uSunTint + .1, band * .7);
    vec3 fire = mix(vec3(2.6, 1.15, .12), vec3(4.2, 3.3, 1.5), cel(day + sway * .3, .2));
    fire = mix(fire, vec3(3., .55, .05), cel(sway, .82) * .7);
    c = mix(c, fire, uBurn);
  }
  if (paint == 8 || paint == 7) {
    float line = abs(fract(still.y * 34. + still.x * 14.) - .5);
    c *= 1. - .35 * cel(line, .42) * float(paint == 8);
  }
  if (paint == 1 && head.z > .0) {
    vec4 drawn = texture(uFace, vec2(.5 + head.x / .24, .5 + (head.y + .02) / .28));
    float seen = smoothstep(.0, .03, head.z);
    vec3 ink = -log(1. - .98 * pow(clamp(drawn.rgb / max(drawn.a, .001), 0., 1.), vec3(2.2))) / 1.3;
    c = mix(c, ink * mix(uSkyTint, uSunTint, .3 + .7 * key), drawn.a * seen);
  }
  /* Every light near him draws its own hard edge. */
  for (int i = 0; i < 4; i++) {
    vec3 to = uLamps[i].xyz - at;
    float far = length(to), near = uLamps[i].w / (uLamps[i].w + far * far);
    float hit = dot(n, to / far);
    c += uLampTints[i] * near * (cel(hit * .55 + edge * .75, .72) * 1.1 + cel(hit, .35) * lit * .7);
  }
  c += uSunTint * lit * cel(edge, .72) * max(0., dot(n, uSun) * .5 + .5) * .6;
  c += uGlow * pow(edge, 2.5);
  color = vec4(c, 1.);
}
