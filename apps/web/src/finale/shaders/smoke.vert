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
out vec2 uv;
out vec3 at;
flat out vec3 chance;
flat out float gone;
flat out float wide;

void main() {
  float id = float(gl_InstanceID);
  vec3 h = rnd(id, uSeed, 21.), k = rnd(id, uSeed, 22.);
  chance = k;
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
  if (uMode < 2.5) gone = t / (uLife * (.55 + .6 * k.y));
  wide = uSize * (.45 + k.z * .9) * (.35 + 1.1 * (1. - exp(-max(0., t) * 5.)));
  /* Right before the lens it would be nothing but a flat patch. */
  wide *= smoothstep(.5, 2.2, distance(base, uEye) / wide);
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  at = base + (uRight * uv.x + uUp * uv.y) * wide;
  gl_Position = t > 0. && gone < 1. ? uCamera * vec4(at, 1.) : vec4(9., 9., 9., 1.);
}
