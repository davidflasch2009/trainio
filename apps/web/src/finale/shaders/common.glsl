const float PI = 3.14159265;
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 rnd(float a, float b, float c) {
  return vec3(pcg(uvec3(ivec3(floor(vec3(a, b, c))) + 40000)) >> 8u) / 16777215.;
}
mat2 turn(float a) { float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
