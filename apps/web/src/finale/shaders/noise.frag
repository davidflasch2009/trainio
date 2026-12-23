in vec2 uv;
out vec4 color;

float value(vec2 p, float period, float seed) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define N(dx, dy) rnd(mod(i.x + dx, period), mod(i.y + dy, period), seed).x
  return mix(mix(N(0., 0.), N(1., 0.), f.x), mix(N(0., 1.), N(1., 1.), f.x), f.y);
}

/* Billows: balls that melt into each other. */
float cells(vec2 p, float period) {
  vec2 i = floor(p), f = fract(p);
  float sum = 0.;
  for (float y = -1.; y < 2.; y++)
    for (float x = -1.; x < 2.; x++) {
      vec3 r = rnd(mod(i.x + x, period), mod(i.y + y, period), 7.);
      sum += exp(-9. * length(vec2(x, y) + r.xy - f));
    }
  return clamp(-log(sum) / 9., 0., 1.);
}

void main() {
  float smoothed = 0., ridged = 0., weight = .5;
  for (float o = 0.; o < 6.; o++) {
    float period = exp2(o + 2.);
    float n = value(uv * period, period, o);
    smoothed += n * weight;
    ridged += (1. - abs(value(uv * period, period, o + 20.) * 2. - 1.)) * weight;
    weight *= .5;
  }
  color = vec4(smoothed, ridged, 1. - cells(uv * 8., 8.), value(uv * 128., 128., 50.));
}
