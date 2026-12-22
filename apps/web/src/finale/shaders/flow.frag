uniform sampler2D uFrom;
uniform sampler2D uNoise;
uniform mat3 uBack;
uniform vec2 uHalf;
uniform vec2 uRise;
uniform float uStep;
uniform float uTime;
uniform float uFade;
uniform float uCurl;
uniform float uGrain;
in vec2 uv;
out vec4 color;

void main() {
  vec2 s = uv * 2. - 1.;
  vec3 was = uBack * vec3(s, 1.);
  vec2 p = s * uHalf * uGrain, up = vec2(.013, 0.);
  vec2 q = p * .16 - uRise * uTime * .07 * uGrain;
  float n = texture(uNoise, q).r + texture(uNoise, q * 2.7 + .4).r * .5;
  float x = texture(uNoise, q + up.xy).r + texture(uNoise, (q + up.xy) * 2.7 + .4).r * .5;
  float y = texture(uNoise, q + up.yx).r + texture(uNoise, (q + up.yx) * 2.7 + .4).r * .5;
  vec2 go = (vec2(y - n, n - x) * uCurl * 14. + uRise * (.45 + n * .75)) * uStep / uHalf;
  vec2 at = (was.xy / was.z - go) * .5 + .5;
  vec2 d = 1.1 / vec2(textureSize(uFrom, 0));
  vec4 c = texture(uFrom, at) * .6;
  c += (texture(uFrom, at + vec2(d.x, 0.)) + texture(uFrom, at - vec2(d.x, 0.)) + texture(uFrom, at + vec2(0., d.y)) + texture(uFrom, at - vec2(0., d.y))) * .1;
  vec2 rim = smoothstep(vec2(0.), vec2(.02), at) * smoothstep(vec2(1.), vec2(.98), at);
  float eaten = (texture(uNoise, q * 3.3 - uRise * uTime * .12).g - .35) * uStep * 1.9;
  color = max(vec4(0.), c * exp(-uStep * uFade) * rim.x * rim.y * (1. - max(0., eaten)) - .34 * uStep);
}
