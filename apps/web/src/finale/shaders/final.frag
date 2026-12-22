uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uNoise;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform vec4 uRings[3];
uniform vec3 uShake;
uniform float uTime;
uniform float uBlur;
uniform float uSplit;
uniform float uGlow;
uniform float uFlash;
uniform float uInk;
uniform float uInkAt;
uniform vec3 uInkDark;
uniform vec3 uInkPaper;
in vec2 uv;
out vec4 color;

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 p = (uv * 2. - 1.) * uRes / m;
  p = turn(uShake.z) * p * (1. - abs(uShake.z) * 1.2 - (abs(uShake.x) + abs(uShake.y)) * .9) + uShake.xy;
  float light = 0.;
  vec2 bend = vec2(0.);
  for (int i = 0; i < 3; i++) {
    vec4 ring = uRings[i];
    vec2 d = p - ring.xy;
    float r = length(d) + 1e-4, x = (r - ring.z) / (.03 + ring.z * .1), g = exp(-x * x) * ring.w;
    bend -= d / r * g * .12;
    light += exp(-x * x * 90.) * ring.w;
  }
  vec2 at = ((p + bend) * m / uRes + 1.) * .5, mid = (uCenter * m / uRes + 1.) * .5, dir = at - mid;
  float away = length(p - uCenter) + 1e-4;
  dir *= smoothstep(.12, 1.25, away) * min(1., 1.7 / away);
  float grain = rnd(gl_FragCoord.x, gl_FragCoord.y, floor(uTime * 24.)).x;
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec4 scene = vec4(0.);
  if (uBlur + uSplit < .002) scene = texture(uScene, at);
  else {
    vec3 total = vec3(0.);
    for (float i = 0.; i < 9.; i++) {
      float k = (i + dither) / 9.;
      vec4 s = min(texture(uScene, at - dir * (k * uBlur + (k - .5) * uSplit)), 3.);
      vec3 w = max(vec3(0.), 1. - abs(k * 3. - vec3(.55, 1.5, 2.45)) * .8);
      scene.rgb += s.rgb * w;
      scene.a += s.a / 9.;
      total += w;
    }
    scene.rgb /= total;
  }
  vec3 c = scene.rgb + texture(uBloom, at).rgb * uGlow + vec3(1.7, 2., 2.4) * light + uFlash;
  c = pow(1. - exp(-c * 1.3), vec3(1. / 2.2));
  if (uInk > 0.) {
    float l = dot(c, vec3(.35, .5, .15)) + (texture(uNoise, p * .9).r - .5) * .16 + (texture(uNoise, p * 3.1).a - .5) * .05;
    float w = fwidth(l) * .7 + 1e-4;
    vec3 ink = mix(uInkDark, uInkPaper, smoothstep(uInkAt - w, uInkAt + w, l));
    c = mix(c, ink, uInk);
  }
  c *= 1. - dot(uv - .5, uv - .5) * .5 * (1. - uInk);
  c += (grain - .5) * .035;
  float a = clamp(max(scene.a, max(max(c.r, c.g), c.b) - .02), 0., 1.);
  color = vec4(clamp(c, 0., 1.) * step(.001, a), a);
}
