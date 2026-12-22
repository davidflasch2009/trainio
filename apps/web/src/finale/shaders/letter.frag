uniform sampler2D uPicture;
uniform vec3 uTint;
in vec2 uv;
out vec4 color;
void main() {
  vec4 s = texture(uPicture, uv);
  vec3 c = -log(1. - .98 * pow(min(vec3(1.), s.rgb / max(s.a, .001)), vec3(2.2))) / 1.3;
  color = vec4(c * uTint * s.a, s.a);
}
