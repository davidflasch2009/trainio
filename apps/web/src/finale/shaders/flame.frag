uniform sampler2D uFlow;
uniform sampler2D uNoise;
uniform vec2 uHalf;
uniform float uTime;
in vec2 uv;
out vec4 color;
float band(float e, float at) {
  float w = fwidth(e) * .7 + .02;
  return smoothstep(at - w, at + w, e);
}
void main() {
  vec2 p = (uv * 2. - 1.) * uHalf;
  vec2 rough = texture(uNoise, p * .55 + vec2(0., -uTime * .8)).rg - .5;
  vec3 f = texture(uFlow, uv + rough * .02 / uHalf).rgb;
  float e = max(max(f.r, f.g), f.b);
  vec3 hue = f / (e + 1e-3);
  /* What dies down goes in tatters. */
  float torn = texture(uNoise, p * .9 + vec2(.3, -uTime * 1.1)).g - .5;
  float a = band(e + torn * .3, .14), b = band(e + torn * .16, .34), c = band(e, .95);
  vec3 light = hue * hue * (a * .32 + b * .8) + mix(hue, vec3(1.), .55) * c * 1.5 + hue * e * .3;
  color = vec4(light, a * .28 + c * .3);
}
