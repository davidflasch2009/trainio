uniform vec2 uHalf;
uniform vec4 uPlace;
out vec2 uv;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  uv = c;
  gl_Position = vec4((uPlace.xy + turn(uPlace.w) * (c * 2. - 1.) * uPlace.z) / uHalf, 0., 1.);
}
