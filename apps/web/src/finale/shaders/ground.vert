uniform sampler2D uNoise;
uniform mat4 uCamera;
uniform vec4 uCrater;
uniform float uRough;
layout(location = 0) in vec2 aSpot;
out vec3 at;
out vec3 normal;

float height(vec2 p) {
  float n = textureLod(uNoise, p * .011 + .2, 0.).r - .47 + (textureLod(uNoise, p * .047, 0.).g - .5) * .28;
  float h = n * uRough * smoothstep(1.5, 26., length(p));
  float r = length(p - uCrater.xy) / max(uCrater.z, .01), rough = textureLod(uNoise, p * .09, 0.).r - .5;
  h -= uCrater.w * max(0., 1. - r * r) * (1. + rough * .5 * min(1., r));
  float rim = (r - 1.1) * 4.5;
  return h + uCrater.w * .42 * exp(-rim * rim) * (1. + rough * 1.6);
}

void main() {
  float e = .06 + length(aSpot) * .02;
  float h = height(aSpot);
  at = vec3(aSpot.x, h, aSpot.y);
  normal = normalize(vec3(h - height(aSpot + vec2(e, 0.)), e, h - height(aSpot + vec2(0., e))));
  gl_Position = uCamera * vec4(at, 1.);
}
