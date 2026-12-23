uniform sampler2D uFrom;
uniform float uFirst;
in vec2 uv;
out vec4 color;
void main() {
  vec2 d = 1. / vec2(textureSize(uFrom, 0));
  vec4 c = vec4(0.);
  for (float y = -1.; y < 2.; y += 2.)
    for (float x = -1.; x < 2.; x += 2.) {
      /* One broken pixel, as 1 / 0 leaves it, would blacken the whole glow. */
      vec4 s = clamp(texture(uFrom, uv + vec2(x, y) * d), 0., 1e3);
      if (uFirst > .5) {
        float l = max(max(s.r, s.g), s.b);
        s *= max(0., l - 1.) / (l + 1.) + .03;
      }
      c += s * .25;
    }
  color = c;
}
