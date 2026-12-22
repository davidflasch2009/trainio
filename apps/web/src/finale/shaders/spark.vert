uniform vec2 uRes;
uniform vec2 uFrom;
uniform float uMode;
uniform float uAge;
uniform float uSeed;
uniform float uSpeed;
uniform float uDrag;
uniform float uFall;
uniform float uLife;
uniform float uSize;
uniform float uHole;
uniform vec3 uHot;
uniform vec3 uCool;
out vec2 uv;
out vec3 tint;
out float soft;

vec3 h, k;

vec2 where(float t) {
  float a = h.x * 2. * PI;
  vec2 dir = vec2(cos(a), sin(a));
  if (uMode < .5) {
    float v = uSpeed * (.1 + 1.6 * h.y * h.y);
    vec2 drift = vec2(sin(t * 7. + k.y * 40.), cos(t * 6. + k.x * 40.)) * .07 * min(t * 1.5, 1.);
    return uFrom + dir * (uHole * (.7 + .6 * k.y) + v * (1. - exp(-uDrag * t)) / uDrag) - vec2(0., uFall * t * t * (.4 + k.y)) + drift;
  }
  if (uMode < 1.5) {
    float s = fract(h.z + t * uSpeed), r = uHole * (1. - s * s * s);
    a += (1. - r / uHole) * 2.;
    return uFrom + vec2(cos(a), sin(a)) * r;
  }
  if (uMode < 2.5) {
    float s = fract(h.z + t * uSpeed * (.5 + h.y));
    return uFrom + vec2((h.x - .5) * 2.6 * (1. + s * .3) + sin(t * 4. + k.y * 30.) * .05, -1.3 + s * s * 3.8);
  }
  float s = fract(h.z + t * uSpeed * (.6 + h.y));
  return uFrom + dir * .04 * exp(s * 4.4);
}

void main() {
  float id = float(gl_InstanceID);
  h = rnd(id, uSeed, 1.);
  k = rnd(id, uSeed, 2.);
  float life = uLife * (.3 + k.x), gone = uMode < .5 ? uAge / life : 0.;
  vec2 to = where(uAge), from = where(max(0., uAge - .024));
  if (uMode > .5 && distance(to, from) > .9) gone = 2.;
  soft = step(.965, k.z);
  vec2 along = to - from;
  float far = length(along);
  along = far > 1e-4 ? along / far : vec2(0., 1.);
  float size = uSize * (.45 + 1.8 * k.y * k.y) * (1. - gone * .5) * mix(1., 9., soft);
  if (uMode > .5) size *= smoothstep(0., .5, distance(to, uFrom));
  // Thinner than a pixel it would fall apart into dots: it gets paler instead.
  float least = 2.5 / min(uRes.x, uRes.y), faint = min(1., size / least);
  size = max(size, least);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  uv = corner;
  float reach = mix(far * .5 + size * 1.5, size, soft);
  vec2 p = (to + from) * .5 + along * corner.y * reach + vec2(-along.y, along.x) * corner.x * size;
  float flicker = .65 + .35 * sin(uAge * 60. + k.x * 90.);
  tint = mix(uHot, uCool, smoothstep(.1, .8, max(gone, uMode > .5 ? k.x : 0.))) * flicker * faint * mix(1., .07, soft);
  gl_Position = gone < 1. && uAge > 0. ? vec4(p * min(uRes.x, uRes.y) / uRes, 0., 1.) : vec4(9., 9., 9., 1.);
}
