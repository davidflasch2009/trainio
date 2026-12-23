/** x points to the left hand of a fighter, y up and z where he looks. */
export type V = readonly [x: number, y: number, z: number];
/** Where something is and how it is turned: 3 axes of length 1. */
export type Frame = { o: V; x: V; y: V; z: V };

export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const size = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => mul(a, 1 / (size(a) || 1));
export const lerp = (a: V, b: V, k: number): V => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** y runs along `along`, z as close to `hint` as it can. */
export const frame = (o: V, along: V, hint: V): Frame => {
  const y = unit(along);
  const x = unit(cross(y, hint));
  return { o, x, y, z: cross(x, y) };
};
/** The point `p` of a frame, seen from outside. */
export const turned = (f: Frame, p: V): V => [
  f.x[0] * p[0] + f.y[0] * p[1] + f.z[0] * p[2],
  f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2],
  f.x[2] * p[0] + f.y[2] * p[1] + f.z[2] * p[2],
];
export const put = (f: Frame, p: V): V => add(f.o, turned(f, p));
export const nest = (f: Frame, g: Frame): Frame => ({
  o: put(f, g.o),
  x: turned(f, g.x),
  y: turned(f, g.y),
  z: turned(f, g.z),
});
/** Turned by yaw, then pitch (forward is positive), then roll. */
export const posed = (o: V, [yaw, pitch, roll]: V, scale = 1): Frame => {
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  const at = (x: number, y: number, z: number): V => {
    const [x1, y1] = [cr * x - sr * y, sr * x + cr * y];
    const [y2, z2] = [cp * y1 - sp * z, sp * y1 + cp * z];
    return [(cy * x1 + sy * z2) * scale, y2 * scale, (cy * z2 - sy * x1) * scale];
  };
  return { o, x: at(1, 0, 0), y: at(0, 1, 0), z: at(0, 0, 1) };
};

/** A camera's matrix, column by column. The shorter side of the picture spans `lens` either way. */
export function camera(eye: V, at: V, roll: number, lens: number, half: readonly [number, number]) {
  const front = unit(sub(at, eye));
  const flat = unit(cross(front, Math.abs(front[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0]));
  const top = cross(flat, front);
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const right = add(mul(flat, c), mul(top, s));
  const up = sub(mul(top, c), mul(flat, s));
  const [near, far] = [0.05, 900];
  const [fx, fy] = [1 / lens / half[0], 1 / lens / half[1]];
  const [a, b] = [(far + near) / (far - near), (2 * far * near) / (far - near)];
  const matrix = new Float32Array([
    right[0] * fx,
    up[0] * fy,
    front[0] * a,
    front[0],
    right[1] * fx,
    up[1] * fy,
    front[1] * a,
    front[1],
    right[2] * fx,
    up[2] * fy,
    front[2] * a,
    front[2],
    -dot(right, eye) * fx,
    -dot(up, eye) * fy,
    -dot(front, eye) * a - b,
    -dot(front, eye),
  ]);
  return { eye, front, right, up, lens, half, matrix };
}
export type Camera = ReturnType<typeof camera>;
