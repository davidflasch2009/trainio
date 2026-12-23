uniform mat4 uCamera;
uniform float uMode;
uniform float uAge;
uniform float uSeed;
uniform vec3 uFrom;
uniform vec3 uWay;
uniform vec3 uSize;
uniform float uSpeed;
uniform float uFall;
uniform float uSpread;
uniform float uFloor;
uniform vec3 uEye;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aNormal;
out vec3 at;
out vec3 normal;
flat out float shadeOf;

mat3 spin(vec3 n, float a) {
  float s = sin(a), c = cos(a), o = 1. - c;
  return mat3(
    o * n.x * n.x + c, o * n.x * n.y + n.z * s, o * n.z * n.x - n.y * s,
    o * n.x * n.y - n.z * s, o * n.y * n.y + c, o * n.y * n.z + n.x * s,
    o * n.z * n.x + n.y * s, o * n.y * n.z - n.x * s, o * n.z * n.z + c);
}

void main() {
  float id = float(gl_InstanceID);
  vec3 h = rnd(id, uSeed, 11.), k = rnd(id, uSeed, 12.), l = rnd(id, uSeed, 13.);
  shadeOf = h.z;
  vec3 base = uFrom, size = uSize;
  mat3 m = mat3(1.);
  float t = uAge;
  /* A spire may topple over: by the angle `uAge` around `uWay`. */
  if (uMode < .5 && t > 0.) m = spin(uWay, t);
  if (uMode > .5) {
    size *= .22 + 1.5 * k.x * k.x * k.x;
    m = spin(normalize(h - .5), k.y * 6.28 + t * (1. + 6. * l.x) * (l.y > .5 ? 1. : -1.));
    float a = h.x * 2. * PI;
    if (uMode < 1.5) {
      /* Thrown out by a blow, into the air or along `uWay`. */
      vec3 dir = normalize(vec3(cos(a) * uSpread, .25 + h.y * 1.1, sin(a) * uSpread) + uWay);
      float v = uSpeed * (.25 + .9 * h.z);
      base += dir * v * (1. - exp(-t * 1.1)) / 1.1 - vec3(0., uFall * t * t * .5, 0.);
      base += vec3(cos(a), 0., sin(a)) * uSpread * .4 * l.z;
      if (base.y < uFloor) base.y = uFloor + abs(sin(t * 7. + k.z * 6.)) * .12 * exp(-t);
      size *= smoothstep(0., .04, t);
    } else if (uMode < 2.5) {
      /* Lifted from the ground by nothing but strength. */
      float r = uSpread * sqrt(.05 + h.y), up = max(0., t - k.y * .7);
      base += vec3(cos(a + t * .15) * r, uFloor + uSpeed * (up * up * .7 + up * .2) * (.4 + h.z) + sin(t * 2.4 + k.z * 9.) * .08, sin(a + t * .15) * r);
      size *= smoothstep(0., .25, up);
    } else {
      /* Racing past. */
      float s = fract(h.z + t * uSpeed * (.6 + .8 * h.y));
      vec3 side = normalize(cross(uWay, vec3(.31, .9, .2))), top = cross(side, uWay);
      base += (side * cos(a) + top * sin(a)) * uSpread * (.35 + h.y) + uWay * (s - .5) * uSpread * 7.;
    }
  }
  if (uMode > .5) size *= smoothstep(.8, 2.6, distance(base, uEye));
  at = m * (aAt * size) + base;
  normal = normalize(m * (aNormal / size));
  gl_Position = uCamera * vec4(at, 1.);
}
