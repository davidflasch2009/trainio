in vec2 uv;
in vec3 tint;
in float soft;
out vec4 color;
void main() {
  float line = max(0., 1. - abs(uv.x)) * max(0., 1. - uv.y * uv.y) * 1.7;
  float disc = smoothstep(1., .8, length(uv)) * (.6 + .4 * smoothstep(.5, .95, length(uv)));
  color = vec4(tint * mix(line, disc, soft), 0.);
}
