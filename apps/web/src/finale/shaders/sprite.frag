uniform sampler2D uFigure;
uniform vec4 uPlace;
uniform float uFlip;
uniform float uGhost;
uniform float uFade;
uniform float uMelt;
uniform float uBlaze;
uniform float uEdge;
uniform vec2 uLightA;
uniform vec2 uLightB;
uniform vec3 uRimA;
uniform vec3 uRimB;
uniform vec3 uDark;
uniform vec3 uMid;
uniform vec3 uEyes;
in vec2 uv;
in vec2 at;
out vec4 color;

float cel(float e, float to) {
  float w = fwidth(e) * .75 + 1e-4;
  return smoothstep(to - w, to + w, e);
}

void main() {
  vec4 g = texture(uFigure, uv);
  float a = clamp((g.a - .5) / max(fwidth(g.a), .001) + .5, 0., 1.);
  a *= clamp(uv.x / max(uFade, 1e-4), 0., 1.);
  if (a < .004) discard;
  if (uGhost > 0.) {
    color = vec4(uRimA * a * uGhost, 0.);
    return;
  }
  vec2 n = turn(uPlace.w) * ((g.xy * 2. - 1.) * vec2(uFlip, 1.));
  vec3 normal = vec3(n, sqrt(max(0., 1. - dot(n, n))));
  vec2 la = uLightA - at, lb = uLightB - at;
  float rimA = cel(dot(normal, normalize(vec3(normalize(la), -.2))), uEdge);
  float rimB = cel(dot(normal, normalize(vec3(normalize(lb), -.1))), uEdge + .16);
  float key = cel(dot(normal, normalize(vec3(.3, .65, .5))), .62);
  float hair = smoothstep(.83, .87, g.z) * smoothstep(.95, .92, g.z);
  vec3 c = mix(uDark, uMid, key) * (.4 + g.z * 1.3);
  c = mix(c, mix(vec3(1.7, .38, .02), vec3(3.4, 1.9, .24), key), hair * uBlaze);
  c = mix(c, uRimB, rimB);
  c = mix(c, uRimA, rimA);
  c *= smoothstep(.06, .2, g.z);
  c = mix(c, uEyes, smoothstep(.93, .97, g.z));
  c = mix(c, vec3(5.), uMelt * smoothstep(.62, .12, length(la) - .1 * n.x));
  color = vec4(c, 1.) * a;
}
