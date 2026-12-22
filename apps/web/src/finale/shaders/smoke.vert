uniform mat4 uCamera;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uEye;
uniform float uMode;
uniform float uAge;
uniform float uSeed;
uniform float uLife;
uniform float uSpeed;
uniform float uSize;
uniform float uSpread;
uniform float uLift;
uniform vec3 uFrom;
uniform vec3 uTo;
uniform float uSpan;
uniform float uLow;
out vec2 uv;
out vec3 at;
flat out vec3 chance;
flat out float gone;
/* How close to the middle of a ball of fire it is. */
flat out float inner;
/* Where each billow sits, how big it is and how far it stands out. */
flat out vec4 lobes[10];

void main() {
  float wide;
  float id = float(gl_InstanceID);
  vec3 h = rnd(id, uSeed, 21.), k = rnd(id, uSeed, 22.);
  chance = k;
  inner = 1. - sqrt(h.z);
  float a = h.x * 2. * PI, t = uAge, r;
  vec3 base;
  if (uMode < .5) {
    /* A ball of dust that bursts. */
    vec3 dir = normalize(vec3(cos(a), h.y * 1.5 - .45, sin(a)));
    r = uSpeed * (.3 + h.z) * (1. - exp(-t * 3.4)) / 3.4;
    base = uFrom + dir * (r + uSpread * k.x) + vec3(0., uLift * t, 0.);
  } else if (uMode < 1.5) {
    /* A wall of dust that runs along the ground. */
    r = uSpread + uSpeed * (.75 + .3 * h.z) * (1. - exp(-t * 2.)) / 2.;
    base = uFrom + vec3(cos(a) * r, uSize * (.2 + h.y * .9) + uLift * t * h.y, sin(a) * r);
  } else if (uMode > 3.5) {
    /* A ball that swells as far as `uTo` along each axis; with `uLow` at 0 it is a dome. */
    float y = mix(uLow, 1., h.y), s = sqrt(1. - y * y);
    base = uFrom + vec3(cos(a) * s, y, sin(a) * s) * uTo * (1. - .85 * inner) * (1. - exp(-t * uSpeed)) + vec3(0., uLift * t, 0.);
  } else if (uMode > 2.5) {
    /* Clouds that race past along `uTo`. */
    float s = fract(h.z + t * uSpeed * (.7 + .5 * h.y));
    vec3 side = normalize(cross(uTo, vec3(.31, .9, .2)));
    base = uFrom + (side * cos(a) + cross(side, uTo) * sin(a)) * uSpread * (.45 + k.x) + uTo * (s - .5) * uSpan;
    t = 1.;
    gone = 1. - .75 * smoothstep(0., .22, s) * smoothstep(1., .9, s);
  } else {
    /* What something fast leaves behind it. */
    t = uAge - h.z * uSpan;
    base = mix(uFrom, uTo, h.z) + (vec3(cos(a), h.y - .4, sin(a))) * (uSpread * k.x + uSpeed * (1. - exp(-max(0., t) * 3.)) / 3.);
  }
  if (abs(uMode - 3.) > .5) gone = t / (uLife * (.55 + .6 * k.y));
  wide = uSize * (.45 + k.z * .9) * (.35 + 1.1 * (1. - exp(-max(0., t) * 5.)));
  /* Right before the lens it would be nothing but a flat patch. */
  wide *= smoothstep(.5, 2.2, distance(base, uEye) / wide);
  for (int i = 0; i < 10; i++) {
    vec3 l = rnd(id, uSeed + float(i) * 7.3, 23.);
    /* One in the middle, 5 around it and small ones at the rim. */
    vec3 kind = i < 1 ? vec3(0., .56, .08) : i < 6 ? vec3(.38 + .16 * l.y, .28 + .14 * l.z, .2 * l.x) : vec3(.58 + .16 * l.y, .12 + .13 * l.z, .26 * l.x);
    float turned = float(i) * (i < 6 ? 1.257 : 1.7) + l.x * 1.2;
    float left = 1. - smoothstep(l.z * .55, .55 + l.z * .45, gone);
    lobes[i] = vec4(vec2(cos(turned), sin(turned)) * kind.x, kind.y * left, kind.z);
  }
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  at = base + (uRight * uv.x + uUp * uv.y) * wide;
  gl_Position = t > 0. && gone < 1. ? uCamera * vec4(at, 1.) : vec4(9., 9., 9., 1.);
}
