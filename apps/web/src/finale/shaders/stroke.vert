layout(location = 0) in vec4 aAt;
layout(location = 1) in vec4 aTint;
layout(location = 2) in vec2 aAlong;
out float side;
out vec4 tint;
out vec2 along;
void main() {
  side = aAt.w;
  tint = aTint;
  along = aAlong;
  gl_Position = vec4(aAt.xyz, 1.);
}
