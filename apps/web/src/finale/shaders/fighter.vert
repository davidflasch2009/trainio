uniform mat4 uCamera;
uniform vec4 uBones[102];
uniform vec2 uHalf;
uniform vec2 uRes;
uniform vec3 uGust;
uniform float uTime;
uniform float uLift;
uniform float uSmear;
uniform float uHull;
uniform float uJaw;
uniform float uFlat;
uniform float uFloor;
uniform vec3 uFrom;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec4 aNormal;
layout(location = 2) in vec4 aBones;
layout(location = 3) in vec4 aWeights;
out vec3 at;
out vec3 normal;
out vec3 still;
out float open;
out float sway;
flat out int paint;

/* The way from the rest to where 3 bones carry this corner. */
mat3x4 carried(int first) {
  mat3x4 to = mat3x4(0.);
  for (int i = 0; i < 3; i++) {
    int row = first + int(aBones[i]) * 3;
    to += aWeights[i] * mat3x4(uBones[row], uBones[row + 1], uBones[row + 2]);
  }
  return to / (aWeights.x + aWeights.y + aWeights.z);
}

void main() {
  paint = int(aBones.w);
  still = aAt;
  open = aNormal.w;
  sway = aWeights.w;
  vec3 p = aAt;
  /* The jaw drops while he screams. */
  vec3 head = p - vec3(0., .69, .005);
  p.y -= uJaw * smoothstep(-.035, -.1, head.y) * smoothstep(-.05, .04, head.z) * step(float(paint), 1.5) * step(-.16, head.y);
  mat3x4 now = carried(0);
  at = vec4(p, 1.) * now;
  normal = normalize(vec4(aNormal.xyz, 0.) * now);
  if (paint == 2) {
    float s = sway * sway, phase = dot(floor(aAt * 9.), vec3(3.1, 5.7, 2.3));
    vec3 wave = vec3(sin(uTime * 19. + phase + sway * 4.), cos(uTime * 23. + phase * 1.7 + sway * 3.), sin(uTime * 17. - phase));
    at += uGust * s + vec3(0., uLift * s, 0.) + wave * s * (.012 + .05 * length(uGust) + uLift * .1);
  }
  /* Whatever is fast leaves a trail behind it, as a pen would draw it. */
  if (uSmear > 0.) {
    vec3 way = at - vec4(p, 1.) * carried(51);
    float far = max(length(way), 1e-4), behind = max(0., -dot(normal, way / far));
    at -= way * min(1., .32 / far) * behind * (.35 + 1.1 * rnd(aAt.x * 26., aAt.y * 26., aAt.z * 26.).x) * uSmear;
  }
  /* What a light at `uFrom` casts of him onto the ground. */
  if (uFlat > 1.5) at = uFrom + (at - uFrom) * (uFloor - uFrom.y) / min(at.y - uFrom.y, -.2);
  gl_Position = uCamera * vec4(at, 1.);
  if (uHull > 0.) {
    vec2 out_ = (uCamera * vec4(normal, 0.)).xy * uHalf;
    float w = gl_Position.w, wide = max(min(uHull, .011 / max(w, .2)), 2.4 / min(uRes.x, uRes.y));
    gl_Position.xy += out_ / (length(out_) + 1e-4) * wide * (paint == 2 ? 1. - sway * .8 : 1.) * w / uHalf;
    gl_Position.z += .0006 * w;
  }
}
