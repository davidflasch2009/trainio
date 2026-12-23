uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uGone;
uniform float uCrack;
layout(location = 0) in vec4 at;
layout(location = 1) in vec4 edge;
out vec2 from;
out vec3 rim;
out float glint;
flat out vec3 chance;
void main() {
  chance = rnd(edge.w, 3., 5.);
  vec3 h = rnd(edge.w, 8., 5.);
  vec2 mid = at.zw + uCenter, away = at.zw;
  float far = length(away), t = max(0., uGone - far * .07 - chance.x * .06);
  vec3 axis = normalize(chance - .5 + .001);
  float a = t * (2.5 + 7. * h.x) * (h.y > .5 ? 1. : -1.), s = sin(a), c = cos(a);
  vec3 p = vec3(at.xy - at.zw, 0.);
  p = p * c + cross(axis, p) * s + axis * dot(axis, p) * (1. - c);
  vec3 n = vec3(0., 0., 1.) * c + cross(axis, vec3(0., 0., 1.)) * s + axis * axis.z * (1. - c);
  p += vec3(mid + normalize(away + .001) * t * (.5 + 1.7 * h.z) - vec2(0., 3.2 * t * t), t * (.2 + 2.3 * h.y * h.y));
  float w = 1. - p.z * .5;
  rim = edge.xyz;
  glint = pow(abs(dot(n, normalize(vec3(.4, .5, .75)))), 24.) * step(.0001, t);
  /* Every piece shows its part a little aside. */
  from = at.xy + uCenter + (chance.xy - .5) * .11 * uCrack * min(1., far * .9);
  gl_Position = w < .05 ? vec4(9., 9., 9., 1.) : vec4(p.xy * min(uRes.x, uRes.y) / uRes, 0., w);
}
