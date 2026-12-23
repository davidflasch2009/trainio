uniform sampler2D uFrom;
in vec2 uv;
out vec4 color;
/* Takes the steps out of slanted edges. */
void main() {
  vec2 d = 1. / vec2(textureSize(uFrom, 0));
  const vec3 eye = vec3(.3, .59, .11);
  vec4 m = texture(uFrom, uv);
  float a = dot(texture(uFrom, uv + vec2(-1., -1.) * d).rgb, eye), b = dot(texture(uFrom, uv + vec2(1., -1.) * d).rgb, eye);
  float c = dot(texture(uFrom, uv + vec2(-1., 1.) * d).rgb, eye), e = dot(texture(uFrom, uv + d).rgb, eye), l = dot(m.rgb, eye);
  float low = min(l, min(min(a, b), min(c, e))), high = max(l, max(max(a, b), max(c, e)));
  if (high - low < .06) { color = m; return; }
  vec2 dir = vec2((c + e) - (a + b), (a + c) - (b + e));
  float shrink = 1. / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + e) * .03, .008));
  dir = clamp(dir * shrink, -7., 7.) * d;
  vec4 near = .5 * (texture(uFrom, uv - dir * .1667) + texture(uFrom, uv + dir * .1667));
  vec4 wide = near * .5 + .25 * (texture(uFrom, uv - dir * .5) + texture(uFrom, uv + dir * .5));
  float w = dot(wide.rgb, eye);
  color = w < low || w > high ? near : wide;
}
