uniform mat4 uCamera;
uniform vec2 uHalf;
uniform vec2 uRes;
uniform vec3 uFrom;
uniform vec3 uTo;
uniform vec3 uWay;
uniform float uMode;
uniform float uAge;
uniform float uSeed;
uniform float uSpeed;
uniform float uDrag;
uniform float uFall;
uniform float uLife;
uniform float uSize;
uniform float uSpread;
uniform float uShutter;
uniform vec3 uHot;
uniform vec3 uCool;
out vec2 uv;
out vec3 tint;
out float soft;

vec3 h, k;

vec3 where(float t) {
  float a = h.x * 2. * PI, z = h.y * 2. - 1.;
  vec3 dir = vec3(vec2(cos(a), sin(a)) * sqrt(1. - z * z), z);
  vec3 drift = vec3(sin(t * 5. + k.y * 40.), cos(t * 4. + k.x * 40.), sin(t * 6. + k.z * 40.));
  if (uMode < .5) {
    /* Struck out of a point, into a cone if it has a way to go. */
    dir = normalize(dir + uWay);
    float v = uSpeed * (.08 + 1.5 * h.z * h.z);
    return uFrom + dir * (uSpread * k.y + v * (1. - exp(-uDrag * t)) / uDrag) - vec3(0., uFall * t * t * (.4 + k.y), 0.) + drift * .09 * min(t * 1.5, 1.);
  }
  if (uMode < 1.5) {
    /* Drawn into a point. */
    float s = fract(h.z + t * uSpeed), r = uSpread * (1. - s * s) * (.4 + .9 * k.y);
    a += (1. - s) * 2.4;
    return uFrom + vec3(vec2(cos(a), sin(a)) * sqrt(1. - z * z), z).xzy * r;
  }
  if (uMode < 2.5) {
    /* Carried up around a point. */
    float s = fract(h.z + t * uSpeed * (.4 + .8 * h.y)), r = uSpread * sqrt(k.y);
    a += s * 2.;
    return uFrom + vec3(cos(a) * r, (s * s * .7 + s * .3) * uDrag, sin(a) * r) + drift * .08;
  }
  if (uMode < 3.5) {
    /* Racing past along the way. */
    float s = fract(h.z + t * uSpeed * (.6 + h.y * .8));
    vec3 side = normalize(cross(uWay, vec3(.31, .9, .2))), top = cross(side, uWay);
    return uFrom + (side * cos(a) + top * sin(a)) * uSpread * (.25 + k.y) + uWay * (s - .5) * uDrag;
  }
  /* Thrown off along a line. */
  float s = fract(h.z + t * uSpeed * (.7 + .6 * k.x)), on = fract(k.y + t * .6);
  vec3 along = normalize(uTo - uFrom);
  dir = normalize(dir - along * dot(dir, along) + along * .5);
  return mix(uFrom, uTo, on) + dir * uSpread * s * (.4 + k.z) + drift * .05;
}

void main() {
  float id = float(gl_InstanceID);
  h = rnd(id, uSeed, 1.);
  k = rnd(id, uSeed, 2.);
  bool once = uMode < .5;
  float life = uLife * (.25 + k.x), gone = once ? uAge / life : 0.;
  vec3 there = where(uAge), was = where(max(0., uAge - uShutter));
  if (!once && distance(there, was) > uSpread * 1.2 + uDrag * .3) gone = 2.;
  vec4 a = uCamera * vec4(there, 1.), b = uCamera * vec4(was, 1.);
  bool out_ = gone >= 1. || uAge <= 0. || a.w < .12 || b.w < .12;
  vec2 to = a.xy / a.w * uHalf, from = b.xy / b.w * uHalf;
  soft = step(.972, k.z);
  vec2 along = to - from;
  float far = length(along);
  along = far > 1e-4 ? along / far : vec2(0., 1.);
  float size = uSize / a.w * (.4 + 1.9 * k.y * k.y) * (1. - gone * .6) * mix(1., 7., soft);
  /* Thinner than a pixel it would fall apart into dots: it gets paler instead. */
  float least = 2. / min(uRes.x, uRes.y), faint = min(1., size / least);
  size = min(max(size, least), .12);
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  float reach = mix(far * .5 + size * 1.5, size, soft);
  vec2 p = (to + from) * .5 + along * uv.y * reach + vec2(-along.y, along.x) * uv.x * size;
  float flicker = .7 + .3 * sin(uAge * 45. + k.x * 90.);
  float phase = once ? gone : k.x;
  tint = mix(uHot, uCool, smoothstep(.08, .75, phase)) * flicker * faint * mix(1., .06, soft) * (once ? 1. - gone * gone : 1.);
  gl_Position = out_ ? vec4(9., 9., 9., 1.) : vec4(p / uHalf, a.z / a.w, 1.);
}
