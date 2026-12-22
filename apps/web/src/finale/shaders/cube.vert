uniform vec2 uRes;
uniform vec2 uFrom;
uniform float uAge;
uniform float uSeed;
uniform float uSpeed;
uniform float uRise;
uniform float uSize;
uniform vec3 uLit;
uniform vec3 uMid;
uniform vec3 uDark;
uniform vec3 uLine;
out vec2 uv;
flat out vec3 face;

mat3 spin(vec3 axis, float a) {
  float s = sin(a), c = cos(a), o = 1. - c;
  vec3 n = normalize(axis);
  return mat3(
    o * n.x * n.x + c, o * n.x * n.y + n.z * s, o * n.z * n.x - n.y * s,
    o * n.x * n.y - n.z * s, o * n.y * n.y + c, o * n.y * n.z + n.x * s,
    o * n.z * n.x + n.y * s, o * n.y * n.z - n.x * s, o * n.z * n.z + c);
}

void main() {
  float id = float(gl_InstanceID);
  vec3 h = rnd(id, uSeed, 11.), k = rnd(id, uSeed, 12.);
  int side = gl_VertexID / 6, v = gl_VertexID % 6;
  vec2 c = vec2(v == 1 || v == 2 || v == 4 ? 1. : -1., v == 2 || v == 4 || v == 5 ? 1. : -1.);
  float s = (side & 1) == 0 ? 1. : -1.;
  vec3 n = side < 2 ? vec3(s, 0., 0.) : side < 4 ? vec3(0., s, 0.) : vec3(0., 0., s);
  vec3 p = side < 2 ? vec3(s, c) : side < 4 ? vec3(c.x, s, c.y) : vec3(c, s);
  uv = c;
  float a = h.x * 2. * PI;
  float size = uSize * (.25 + 1.5 * k.x * k.x * k.x);
  mat3 m = spin(h - .5, k.y * 6. + uAge * (2. + 7. * k.z) * (h.z > .5 ? 1. : -1.));
  vec3 base;
  if (uRise > 0.) {
    float t = max(0., uAge - k.y * .5);
    base = vec3(uFrom + vec2((h.x - .5) * 2.7, -1.35 + t * t * uRise * (.5 + h.y) + t * .1), (k.z - .35) * 1.1);
    size *= smoothstep(0., .2, t);
  } else {
    float out_ = uSpeed * (.25 + h.y) * (1. - exp(-uAge * 2.2)) / 2.2;
    base = vec3(uFrom + vec2(cos(a), sin(a)) * (out_ + .05), (h.z * 1.7 - .25) * out_ * .8);
  }
  p = m * (p * size * vec3(1., .6 + k.y * .5, .7 + h.z * .6)) + base;
  n = m * n;
  float w = 1. - p.z * .5;
  vec3 view = normalize(vec3(0., 0., 2.) - p);
  bool hidden = dot(n, view) <= 0. || w < .06 || uAge <= 0.;
  vec3 light = normalize(vec3(uFrom - base.xy, .35));
  float lit = dot(n, light);
  face = lit > .45 ? uLit : lit > -.1 ? uMid : uDark;
  gl_Position = hidden ? vec4(9., 9., 9., 1.) : vec4(p.xy * min(uRes.x, uRes.y) / uRes, 0., w);
}
