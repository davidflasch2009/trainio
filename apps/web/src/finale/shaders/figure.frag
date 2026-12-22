uniform vec4 uA[80];
uniform vec4 uB[80];
uniform vec4 uK[40];
uniform float uCount;
uniform vec3 uEye;
uniform mat3 uView;
uniform float uFocal;
uniform float uSize;
out vec4 color;

float cone(vec3 p, vec4 a, vec4 b) {
  vec3 ba = b.xyz - a.xyz;
  float l2 = dot(ba, ba), rr = a.w - b.w, a2 = l2 - rr * rr, il2 = 1. / l2;
  vec3 pa = p - a.xyz;
  float y = dot(pa, ba), z = y - l2;
  vec3 v = pa * l2 - ba * y;
  float x2 = dot(v, v), y2 = y * y * l2, z2 = z * z * l2, k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - b.w;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - a.w;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - a.w;
}

vec2 map(vec3 p) {
  float d = 1e3, near = 1e3, tone = 0.;
  for (int i = 0; i < int(uCount); i++) {
    vec4 pair = uK[i >> 1];
    vec2 paint = (i & 1) == 0 ? pair.xy : pair.zw;
    float e = cone(p, uA[i], uB[i]), k = paint.x;
    if (e < near) near = e, tone = paint.y;
    float h = max(k - abs(d - e), 0.) / k;
    d = min(d, e) - h * h * k * .25;
  }
  return vec2(d, tone);
}

void main() {
  vec2 q = gl_FragCoord.xy / uSize * 2. - 1.;
  vec3 ray = normalize(uView * vec3(q, uFocal));
  float pixel = 2. / uSize / uFocal;
  float t = .02, last = 1e3, closest = 1e3, ink = 0.;
  bool hit = false;
  vec2 m;
  for (int i = 0; i < 90; i++) {
    m = map(uEye + ray * t);
    float w = m.x / (t * pixel);
    closest = min(closest, w);
    if (m.x < last) last = m.x;
    else if (last < pixel * t * 2.2 && m.x > last + pixel * t * .5) ink = 1.;
    if (w < .5) { hit = true; break; }
    t += m.x * .92;
    if (t > 9.) break;
  }
  if (!hit) {
    color = vec4(.5, .5, 0., clamp(1. - closest, 0., 1.));
    return;
  }
  vec3 p = uEye + ray * t;
  vec2 e = vec2(1., -1.) * max(pixel * t, .0015);
  vec3 n = normalize(
    e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x +
    e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
  n = n * uView;
  color = vec4(n.xy * .5 + .5, mix(m.y, .04, ink), 1.);
}
