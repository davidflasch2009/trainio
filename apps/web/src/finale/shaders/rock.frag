uniform sampler2D uNoise;
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uHaze;
uniform vec3 uSunTint;
uniform float uFar;
uniform float uMode;
uniform vec4 uLamps[4];
uniform vec3 uLampTints[4];
in vec3 at;
in vec3 normal;
flat in float shadeOf;
out vec4 color;

void main() {
  vec3 n = normalize(normal), eye = uEye - at;
  float far = length(eye), day = dot(n, uSun);
  float rough = texture(uNoise, at.xz * .09 + at.y * vec2(.05, .13)).r - .5;
  vec3 c = mix(uShade, uLit, smoothstep(.1, .14, day + rough * .16));
  c = mix(c, uShade * .5, smoothstep(.3, .36, -day + rough * .16));
  /* Layers of old stone. */
  if (uMode < .5) {
    float layer = texture(uNoise, vec2(at.y * .035, at.x * .004)).r + rough * .1;
    c *= .75 + .5 * smoothstep(.46, .5, layer) - .22 * smoothstep(.6, .62, layer);
  } else c *= .7 + .5 * shadeOf;
  float edge = 1. - max(0., dot(n, eye / far));
  c += uSunTint * uLit * smoothstep(.62, .7, edge) * max(0., .4 + day) * .5;
  for (int i = 0; i < 4; i++) {
    vec3 to = uLamps[i].xyz - at;
    float reach = length(to), near = uLamps[i].w / (uLamps[i].w + reach * reach);
    c += uLampTints[i] * near * (.1 + smoothstep(.2, .3, dot(n, to / reach))) * (uLit * .8 + .08);
  }
  color = vec4(mix(c, uHaze, smoothstep(uFar * .2, uFar, far)), 0.);
}
