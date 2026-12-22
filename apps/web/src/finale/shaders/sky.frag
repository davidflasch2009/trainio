uniform sampler2D uNoise;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFront;
uniform float uTime;
uniform vec3 uTop;
uniform vec3 uLow;
uniform vec3 uHaze;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform vec3 uSun;
uniform vec3 uSunTint;
uniform vec3 uFlare;
uniform vec3 uDrift;
uniform vec3 uRush;
uniform float uStorm;
uniform float uCover;
uniform float uRidge;
in vec2 uv;
out vec4 color;

float tone(float e, float at, float soft) { return smoothstep(at - soft, at + soft, e); }

void main() {
  vec2 s = uv * 2. - 1.;
  vec3 d = normalize(uFront + uRight * s.x + uUp * s.y);
  float high = abs(d.y);
  vec3 c = mix(uHaze, uLow, smoothstep(0., .3, high));
  c = mix(c, uTop, smoothstep(.18, .85, high));
  float sun = max(0., dot(d, uSun));
  c += uSunTint * (pow(sun, 7.) * .3 + pow(sun, 50.) * .7 + tone(sun, .9988, .0004) * 4.);

  /* Clouds as a painter lays them: a dark body, a lit side, an edge that burns towards the sun. */
  vec2 p = d.xz / (high + .1) * (d.y < 0. ? 1.5 : 1.);
  if (uStorm > 0.) {
    float r = length(p) + .12;
    p = turn(uStorm * (3.2 / (r + .5) + uTime * .5 / (r + .6))) * p;
  }
  vec2 to = uSun.xz * .03 / (abs(uSun.y) + .35);
  /* Below lies a sea of clouds, above they are torn. */
  float deck = step(d.y, 0.);
  /* Whoever races along sees them drawn out. */
  p -= uRush.xy * dot(p, uRush.xy) * uRush.z;
  p = p * mix(.17, .11, deck) + uDrift.xz;
  #define CLOUD(q) (texture(uNoise, q).r * .56 + texture(uNoise, (q) * 2.7 + uTime * .006).r * .27 + texture(uNoise, (q) * 6.3 - uTime * .01).g * .17)
  float n = CLOUD(p), m = CLOUD(p + to);
  float at = .62 - uCover * .3 - deck * .16;
  float body = tone(n, at + .03, .035) * smoothstep(.0, .12, high);
  float light = (n - m) * 8. + (n - at - deck * .1) * .9;
  vec3 cloud = mix(uCloudDark, uCloudLit, tone(light, .1, .12) * .42 + tone(light, .56, .09) * .58);
  cloud += uSunTint * pow(sun, 5.) * tone(at + .1 - n, 0., .06) * .5;
  cloud += uFlare * (tone(n, at + .12, .1) * .6 + .25);
  cloud = mix(uHaze, cloud, smoothstep(.02, .34, high));
  c = mix(c, cloud, body);
  if (uRidge > 0.) {
    float a = atan(d.x, d.z) / (2. * PI);
    for (float k = 0.; k < 2.; k++) {
      float edge = (.012 + (texture(uNoise, vec2(a * (3. + k * 4.), .37 + k * .2)).g - .35) * (.2 - k * .07)) * uRidge;
      float in_ = tone(edge - d.y, 0., .0016);
      c = mix(c, mix(uHaze, uCloudDark * .5, .45 + k * .35), in_);
    }
  }
  color = vec4(c, 0.);
}
