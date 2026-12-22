uniform sampler2D uPicture;
uniform vec2 uRes;
uniform vec3 uTint;
uniform vec3 uBand;
uniform float uTilt;
in vec2 uv;
in vec2 at;
out vec4 color;
void main() {
  vec4 s = texture(uPicture, uv);
  if (uBand.z > 0.) {
    float y = abs((turn(-uTilt) * (at - uBand.xy)).y);
    s *= clamp((uBand.z - y) * min(uRes.x, uRes.y) * .5 + .5, 0., 1.);
  }
  if (s.a < .004) discard;
  /* Undoes the tone curve of the final picture, so that the drawing keeps its colours. */
  vec3 c = -log(1. - .98 * pow(s.rgb / s.a, vec3(2.2))) / 1.3;
  color = vec4(c * uTint * s.a, s.a);
}
