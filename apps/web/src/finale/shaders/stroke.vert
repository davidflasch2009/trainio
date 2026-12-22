uniform vec2 uRes;
layout(location = 0) in vec3 at;
layout(location = 1) in vec4 paint;
out float side;
out vec4 tint;
void main() {
  side = at.z;
  tint = paint;
  gl_Position = vec4(at.xy * min(uRes.x, uRes.y) / uRes, 0., 1.);
}
