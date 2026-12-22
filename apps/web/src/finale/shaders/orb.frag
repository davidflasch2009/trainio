uniform sampler2D uNoise;
uniform float uTime;
uniform float uKind;
uniform float uPower;
uniform float uCore;
uniform vec3 uHot;
uniform vec3 uCool;
uniform vec3 uDeep;
in vec2 uv;
out vec4 color;

float band(float e, float at, float soft) { return smoothstep(at - soft, at + soft, e); }

void main() {
  float r = length(uv), a = atan(uv.y, uv.x) / (2. * PI);
  float z = sqrt(max(0., 1. - r * r));
  vec2 ball = uv / (1. + z);
  if (uKind < .5) {
    /* Energy in a ball: white inside, a skin that boils, tongues that lick out of it. */
    float tongue = texture(uNoise, vec2(a * 3., r * .22 - uTime * .9)).r * .6 + texture(uNoise, vec2(a * 8., r * .4 - uTime * 1.7)).r * .4;
    float dark = step(uCore, 0.), swirl = texture(uNoise, turn(uTime * 2.2 + r * mix(2., -5., dark)) * ball * .5 + uTime * .13 * (1. - dark)).g;
    float skin = band(1. - r, 0., .03);
    float glow = pow(max(0., 1. - r / 2.4), 2.6) * 1.1;
    float lick = band(1.55 - r + (tongue - .5) * 2.4, .42, .07) * (1. - skin);
    vec3 c = uCool * glow + uCool * lick * 1.3;
    /* Below 0 its heart is dark, and its rim burns instead. */
    float core = (1. - r) * uCore, rim = dark * pow(r, 9.) * .62;
    vec3 inside = mix(uDeep, uCool, band(swirl + min(core, 0.) + rim, .5, .08));
    inside = mix(inside, uHot, band(swirl + max(core, 0.) + rim, .86, .06));
    c = mix(c, inside, skin);
    color = vec4(c * uPower, skin * .8 * uPower);
  } else {
    /* A wall of pressure: only its rim shows. */
    float rough = texture(uNoise, vec2(a * 5., uTime * .4)).r - .5;
    float rim = pow(r, 7.) * band(1. - r, .0, .02);
    float line = exp(-abs(r - .965 - rough * .05) * 50.) * smoothstep(-.02, .2, rough);
    float veil = band(texture(uNoise, ball * .7 + vec2(0., -uTime * .3)).g + r * .35, .8, .05) * z * .16;
    color = vec4((uCool * rim * .8 + uHot * line * 1.6 + uCool * veil) * uPower, rim * .25 * uPower);
  }
}
