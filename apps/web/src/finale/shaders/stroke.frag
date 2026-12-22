in float side;
in vec4 tint;
out vec4 color;
void main() {
  float x = abs(side);
  vec3 c = tint.rgb * smoothstep(1., .5, x);
  color = vec4(mix(c, vec3(max(max(tint.r, tint.g), tint.b)), smoothstep(.55, .3, x) * tint.a), 0.);
}
