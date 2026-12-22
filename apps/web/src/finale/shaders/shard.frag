uniform sampler2D uFrame;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uGone;
uniform float uCrack;
uniform float uReach;
uniform float uClear;
uniform float uFade;
in vec2 from;
in vec3 rim;
in float glint;
flat in vec3 chance;
out vec4 color;
void main() {
  float m = min(uRes.x, uRes.y);
  vec3 w = fwidth(rim);
  vec3 near = rim / max(w, 1e-5);
  float line = min(min(near.x, near.y), near.z) * 2. / m, far = length(from - uCenter);
  float on = smoothstep(uReach, uReach - .25, far) * step(.001, uCrack);
  float wide = .002 + .005 * chance.z * chance.z + 1. / m;
  float thin = smoothstep(wide, wide * .3, line) * on;
  if (uClear > .5) {
    float glow = smoothstep(.05, 0., line) * on * .22 + thin;
    color = vec4(vec3(glow), glow) * uCrack;
    return;
  }
  vec4 c = texture(uFrame, (from * m / uRes + 1.) * .5);
  c.rgb *= 1. + (chance.y - .5) * .35 * uCrack * on;
  c.rgb = mix(c.rgb, vec3(1.), thin * .85);
  c.rgb += glint * .7;
  color = vec4(c.rgb, 1.) * uFade;
}
