uniform vec3 uLine;
in vec2 uv;
flat in vec3 face;
out vec4 color;
void main() {
  vec2 e = abs(uv);
  float edge = max(e.x, e.y), w = fwidth(edge);
  color = vec4(mix(face, uLine, smoothstep(.9 - w, .9 + w, edge)), 1.);
}
