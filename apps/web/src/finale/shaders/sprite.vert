uniform vec2 uRes;
uniform vec4 uPlace;
uniform vec2 uPivot;
uniform vec2 uShape;
uniform float uFlip;
out vec2 uv;
out vec2 at;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 d = (uv - uPivot) * 2. * uPlace.z * uShape * vec2(uFlip, 1.);
  at = turn(uPlace.w) * d + uPlace.xy;
  gl_Position = vec4(at * min(uRes.x, uRes.y) / uRes, 0., 1.);
}
