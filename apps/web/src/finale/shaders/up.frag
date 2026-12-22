uniform sampler2D uFrom;
in vec2 uv;
out vec4 color;
void main() {
  vec2 d = 1. / vec2(textureSize(uFrom, 0));
  vec3 c = texture(uFrom, uv).rgb * 4.;
  c += (texture(uFrom, uv + vec2(d.x, 0.)).rgb + texture(uFrom, uv - vec2(d.x, 0.)).rgb) * 2.;
  c += (texture(uFrom, uv + vec2(0., d.y)).rgb + texture(uFrom, uv - vec2(0., d.y)).rgb) * 2.;
  c += texture(uFrom, uv + d).rgb + texture(uFrom, uv - d).rgb;
  c += texture(uFrom, uv + vec2(d.x, -d.y)).rgb + texture(uFrom, uv - vec2(d.x, -d.y)).rgb;
  color = vec4(c / 16. * .8, 0.);
}
