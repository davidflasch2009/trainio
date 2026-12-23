uniform mat4 uCamera;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uAt;
uniform float uRadius;
uniform float uReach;
out vec2 uv;
void main() {
  uv = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * uReach;
  gl_Position = uCamera * vec4(uAt + (uRight * uv.x + uUp * uv.y) * uRadius, 1.);
}
