uniform sampler2D uNoise;
uniform float uTime;
in float side;
in vec4 tint;
in vec2 along;
out vec4 color;
void main() {
  float x = abs(side), frayed = 0.;
  /* along.y > 0: raw energy with ragged edges that race along it. */
  if (along.y > 0.)
    frayed = (texture(uNoise, vec2(along.x * .11 - uTime * 2.6 * along.y, side * .12 + .3)).r - .5) * 1.1 +
      (texture(uNoise, vec2(along.x * .37 - uTime * 5. * along.y, side * .3)).r - .5) * .5;
  x = clamp(x + frayed * (1. - x * .4), 0., 1.);
  vec3 c = tint.rgb * smoothstep(1., .45, x) * (.55 + .9 * smoothstep(.8, .3, x));
  float top = max(max(tint.r, tint.g), tint.b);
  c = mix(c, vec3(top) + tint.rgb, smoothstep(.55, .25, x) * tint.a);
  color = vec4(c, 0.);
}
