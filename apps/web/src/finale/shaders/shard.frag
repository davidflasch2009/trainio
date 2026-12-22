uniform sampler2D uFrame;
uniform vec2 uRes;
uniform vec2 uCenter;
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
  float m = min(uRes.x, uRes.y), far = length(from - uCenter);
  float on = smoothstep(uReach, uReach - .25, far) * step(.001, uCrack);
  /* Not every edge gives way, none all along, and all are finer the farther they run. */
  vec3 near = rim / max(fwidth(rim), 1e-5) * 2. / m + step(chance, vec3(.38)) * 9.;
  float line = min(min(near.x, near.y), near.z);
  float torn = smoothstep(.0, .35, abs(sin(dot(from, vec2(5., 7.)) + chance.y * 9.))) * mix(1., .25, smoothstep(.2, 2.2, far));
  float wide = (.0015 + .006 * chance.z * chance.z) * mix(1.6, .6, smoothstep(0., 1.6, far)) + .6 / m;
  float thin = smoothstep(wide, wide * .3, line) * on * torn;
  float halo = smoothstep(.03, 0., line) * on * torn;
  if (uClear > .5) {
    float glow = halo * .2 + thin;
    color = vec4(vec3(glow), glow) * uCrack;
    return;
  }
  vec4 c = texture(uFrame, (from * m / uRes + 1.) * .5);
  c.rgb *= 1. + (chance.y - .5) * .3 * uCrack * on - halo * .25;
  c.rgb = mix(c.rgb, vec3(1.), thin * .9);
  c.rgb += glint * .7;
  color = vec4(c.rgb, 1.) * uFade;
}
