uniform sampler2D uNoise;
uniform float uTime;
uniform float uWide;
uniform float uPower;
uniform vec3 uHot;
uniform vec3 uCool;
in vec2 uv;
out vec4 color;
void main() {
  float r = length(uv), a = atan(uv.y, uv.x) / (2. * PI);
  float streak = texture(uNoise, vec2(a * 9., r * .16 - uTime * .25)).r * .6 + texture(uNoise, vec2(a * 23., uTime * .1)).r * .4;
  float x = (1. - r) / uWide;
  /* Sharp in front, streaming out behind. */
  float body = smoothstep(-.06, .02, x) * exp(-max(0., x) * (1.2 + streak * 3.4)) * smoothstep(.26, .6, streak + .24 * exp(-x * 3.));
  float front = exp(-abs(x - .03) * 22.) * (.12 + 1.1 * smoothstep(.42, .62, streak));
  color = vec4((uCool * body + uHot * front) * uPower, 0.);
}
