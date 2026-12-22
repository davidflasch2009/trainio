uniform sampler2D uFrom;
uniform float uWide;
in vec2 uv;
out vec4 color;
/* What is very bright draws a line of light across the lens. */
void main() {
  float d = uWide / float(textureSize(uFrom, 0).x);
  vec3 c = vec3(0.);
  float total = 0.;
  for (float i = -6.; i <= 6.; i++) {
    float w = exp(-i * i * .07);
    c += texture(uFrom, uv + vec2(i * d, 0.)).rgb * w;
    total += w;
  }
  color = vec4(c / total, 0.);
}
