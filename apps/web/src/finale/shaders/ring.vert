uniform mat4 uCamera;
uniform vec3 uAt;
uniform vec3 uX;
uniform vec3 uY;
uniform float uRadius;
out vec2 uv;
void main() {
  uv = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * 1.1;
  gl_Position = uCamera * vec4(uAt + (uX * uv.x + uY * uv.y) * uRadius, 1.);
}
