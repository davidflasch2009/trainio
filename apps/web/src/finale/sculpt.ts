import { add, cross, dot, mul, sub, unit, type V } from "./vec.ts";

/** A ball at `a` and one at `b`, joined. `k` rounds the seam to the rest, `flat` squeezes it along
 *  an axis, `bone` is what moves it. */
export type Part = {
  a: V;
  ra: number;
  b: V;
  rb: number;
  k: number;
  bone: number;
  flat?: readonly [axis: V, by: number];
};
/** Corners of 24 bytes: place, normal and a spare, 3 bones and the paint, their weights and a spare. */
export type Mesh = { corners: ArrayBuffer; count: number; faces: Uint32Array };

/** Tells how far a point is from the part, below 0 inside. Asked millions of times, so it only
 *  works with plain numbers. */
function measure({ a, ra, b, rb, flat }: Part) {
  const [fx, fy, fz] = flat ? flat[0] : [0, 0, 0];
  const press = flat ? 1 / flat[1] - 1 : 0;
  const scale = flat ? (1 + flat[1]) / 2 : 1;
  const squeezed = (p: V): V => add(p, mul([fx, fy, fz], dot(p, [fx, fy, fz]) * press));
  const [bx, by, bz] = squeezed(sub(b, a));
  const [ax, ay, az] = a;
  const l2 = bx * bx + by * by + bz * bz || 1e-9;
  const rr = ra - rb;
  const a2 = l2 - rr * rr;
  const turn = Math.sign(rr) * rr * rr;
  return (x: number, y: number, z: number) => {
    let px = x - ax;
    let py = y - ay;
    let pz = z - az;
    if (press) {
      const s = (px * fx + py * fy + pz * fz) * press;
      px += fx * s;
      py += fy * s;
      pz += fz * s;
    }
    const s = px * bx + py * by + pz * bz;
    const e = s - l2;
    const vx = px * l2 - bx * s;
    const vy = py * l2 - by * s;
    const vz = pz * l2 - bz * s;
    const x2 = vx * vx + vy * vy + vz * vz;
    const y2 = s * s * l2;
    const z2 = e * e * l2;
    const k = turn * x2;
    if (Math.sign(e) * a2 * z2 > k) return (Math.sqrt(x2 + z2) / l2 - rb) * scale;
    if (Math.sign(s) * a2 * y2 < k) return (Math.sqrt(x2 + y2) / l2 - ra) * scale;
    return ((Math.sqrt((x2 * a2) / l2) + s * rr) / l2 - ra) * scale;
  };
}

const corner = 24;
const unsigned = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255);
export const mesh = (count: number, faces: ArrayLike<number>) => {
  const corners = new ArrayBuffer(count * corner);
  const places = new Float32Array(corners);
  const bytes = new Int8Array(corners);
  const whole = new Uint8Array(corners);
  /** `spare` and `sway` are from 0 to 1. */
  const set = (
    i: number,
    at: V,
    normal: V,
    spare: number,
    bones: readonly (readonly [bone: number, weight: number])[],
    paint: number,
    sway = 0,
  ) => {
    places.set(at, i * 6);
    const n = unit(normal);
    const o = i * corner + 12;
    for (const axis of [0, 1, 2] as const) bytes[o + axis] = Math.round(n[axis] * 127);
    bytes[o + 3] = Math.round(Math.min(1, Math.max(0, spare)) * 127);
    const sum = bones.reduce((s, [, w]) => s + w, 0) || 1;
    for (const axis of [0, 1, 2] as const) {
      const [bone, weight] = bones[axis] ?? [0, 0];
      whole[o + 4 + axis] = bone;
      whole[o + 8 + axis] = unsigned(weight / sum);
    }
    whole[o + 7] = paint;
    whole[o + 11] = unsigned(sway);
  };
  return { mesh: { corners, count, faces: Uint32Array.from(faces) } satisfies Mesh, set };
};

/** The skin around all parts, as a net with cells of `cell`. `cut` is below 0 where something is
 *  cut away, `paint` colours each corner. It takes a while, so it pauses every few milliseconds. */
export function* sculpt(
  parts: readonly Part[],
  cell: number,
  paint: (p: V) => number,
  cut?: (p: V) => number,
): Generator<undefined, Mesh> {
  const room = parts.map(({ a, ra, b, rb, k }) => {
    const more = k + cell * 3;
    const low = [0, 1, 2].map((i) => Math.min((a[i] ?? 0) - ra, (b[i] ?? 0) - rb) - more);
    const high = [0, 1, 2].map((i) => Math.max((a[i] ?? 0) + ra, (b[i] ?? 0) + rb) + more);
    return { low, high };
  });
  const lowest = (axis: number) => Math.min(...room.map((r) => r.low[axis] ?? 0));
  const start: V = [lowest(0), lowest(1), lowest(2)];
  const cells = (axis: 0 | 1 | 2) =>
    Math.ceil((Math.max(...room.map((r) => r.high[axis] ?? 0)) - start[axis]) / cell) + 1;
  const [nx, ny, nz] = [cells(0), cells(1), cells(2)];
  const field = new Float32Array(nx * ny * nz).fill(9);
  const gauges = parts.map(measure);
  const [dy, dz] = [nx, nx * ny];
  const span = (from: number, to: number, axis: 0 | 1 | 2, n: number) => [
    Math.max(0, Math.floor((from - start[axis]) / cell)),
    Math.min(n - 1, Math.ceil((to - start[axis]) / cell)),
  ];
  for (const [i, part] of parts.entries()) {
    const { low = [], high = [] } = room[i] ?? {};
    const [x0 = 0, x1 = 0] = span(low[0] ?? 0, high[0] ?? 0, 0, nx);
    const [y0 = 0, y1 = 0] = span(low[1] ?? 0, high[1] ?? 0, 1, ny);
    const [z0 = 0, z1 = 0] = span(low[2] ?? 0, high[2] ?? 0, 2, nz);
    const { k } = part;
    const gauge = gauges[i];
    if (!gauge) continue;
    yield;
    for (let z = z0; z <= z1; z++)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const at = x + y * dy + z * dz;
          const d = field[at] ?? 9;
          const e = gauge(start[0] + x * cell, start[1] + y * cell, start[2] + z * cell);
          const h = Math.max(k - Math.abs(d - e), 0) / k;
          field[at] = Math.min(d, e) - h * h * k * 0.25;
        }
  }
  if (cut)
    for (let at = 0; at < field.length; at++) {
      if (at % (dz * 4) === 0) yield;
      const d = field[at] ?? 9;
      if (d < cell * 4)
        field[at] = Math.max(
          d,
          -cut([
            start[0] + (at % nx) * cell,
            start[1] + (Math.floor(at / dy) % ny) * cell,
            start[2] + Math.floor(at / dz) * cell,
          ]),
        );
    }

  /** The field between its points. */
  const sample = (p: V) => {
    const gx = Math.min(nx - 1.001, Math.max(0, (p[0] - start[0]) / cell));
    const gy = Math.min(ny - 1.001, Math.max(0, (p[1] - start[1]) / cell));
    const gz = Math.min(nz - 1.001, Math.max(0, (p[2] - start[2]) / cell));
    const [x, y, z] = [Math.floor(gx), Math.floor(gy), Math.floor(gz)];
    const [fx, fy, fz] = [gx - x, gy - y, gz - z];
    const at = x + y * dy + z * dz;
    const row = (o: number) => (field[at + o] ?? 9) * (1 - fx) + (field[at + o + 1] ?? 9) * fx;
    return (
      (row(0) * (1 - fy) + row(dy) * fy) * (1 - fz) + (row(dz) * (1 - fy) + row(dy + dz) * fy) * fz
    );
  };
  const slope = (p: V): V => {
    const e = cell * 0.9;
    return unit([
      sample([p[0] + e, p[1], p[2]]) - sample([p[0] - e, p[1], p[2]]),
      sample([p[0], p[1] + e, p[2]]) - sample([p[0], p[1] - e, p[2]]),
      sample([p[0], p[1], p[2] + e]) - sample([p[0], p[1], p[2] - e]),
    ]);
  };

  const spots = new Int32Array(field.length).fill(-1);
  const places: V[] = [];
  const faces: number[] = [];
  const edges = [
    [0, 1],
    [0, 2],
    [0, 4],
    [1, 3],
    [1, 5],
    [2, 3],
    [2, 6],
    [3, 7],
    [4, 5],
    [4, 6],
    [5, 7],
    [6, 7],
  ] as const;
  const offsets = [0, 1, dy, dy + 1, dz, dz + 1, dz + dy, dz + dy + 1];
  for (let z = 0; z < nz - 1; z++) {
    yield;
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        const at = x + y * dy + z * dz;
        if ((field[at] ?? 9) > cell * 2) continue;
        const near = offsets.map((o) => field[at + o] ?? 9);
        const inside = near.filter((d) => d < 0).length;
        if (!inside || inside === 8) continue;
        let sum: V = [0, 0, 0];
        let n = 0;
        for (const [i, j] of edges) {
          const [a, b] = [near[i] ?? 0, near[j] ?? 0];
          if (a < 0 === b < 0) continue;
          const k = a / (a - b);
          const of = (bit: number) => ((i >> bit) & 1) * (1 - k) + ((j >> bit) & 1) * k;
          sum = add(sum, [of(0), of(1), of(2)]);
          n++;
        }
        let p = add(start, mul(add([x, y, z], mul(sum, 1 / n)), cell));
        // The mean of the crossings lies a little below the skin.
        for (let i = 0; i < 2; i++) p = sub(p, mul(slope(p), sample(p)));
        spots[at] = places.push(p) - 1;
      }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    const [p = -1, q = -1, r = -1, s = -1] = [a, b, c, d].map((i) => spots[i]);
    if (Math.min(p, q, r, s) < 0) return;
    faces.push(...(flip ? [p, r, q, p, s, r] : [p, q, r, p, r, s]));
  };
  for (let z = 1; z < nz - 1; z++) {
    yield;
    for (let y = 1; y < ny - 1; y++)
      for (let x = 1; x < nx - 1; x++) {
        const at = x + y * dy + z * dz;
        const here = (field[at] ?? 9) < 0;
        if (here !== (field[at + 1] ?? 9) < 0) quad(at - dy - dz, at - dz, at, at - dy, !here);
        if (here !== (field[at + dy] ?? 9) < 0) quad(at - 1 - dz, at - 1, at, at - dz, !here);
        if (here !== (field[at + dz] ?? 9) < 0) quad(at - 1 - dy, at - dy, at, at - 1, !here);
      }
  }

  const { mesh: made, set } = mesh(places.length, faces);
  for (const [i, p] of places.entries()) {
    if (i % 40 === 0) yield;
    const n = slope(p);
    const near = new Map<number, number>();
    for (const [j, part] of parts.entries()) {
      const d = gauges[j]?.(...p) ?? 1;
      if (d < (near.get(part.bone) ?? 0.12)) near.set(part.bone, d);
    }
    const least = Math.min(...near.values());
    const bones = [...near]
      .map(([bone, d]) => [bone, Math.exp((least - d) * 38)] as const)
      .toSorted((a, b) => b[1] - a[1])
      .slice(0, 3);
    const open = Math.min(
      sample(add(p, mul(n, cell * 2.5))) / (cell * 2.5),
      sample(add(p, mul(n, 0.05))) / 0.05,
    );
    set(i, p, n, open, bones, paint(p));
  }
  return made;
}

/** A lock of hair, flat and pointed: from `root` it bends over `bend` to `tip`. */
export function lock(
  root: V,
  bend: V,
  tip: V,
  wide: number,
  thick: number,
  out: V,
  bone: number,
  paint: number,
  loose: number,
): Mesh {
  const rings = 9;
  const sides = 8;
  const faces: number[] = [];
  for (let i = 0; i < rings - 1; i++)
    for (let j = 0; j < sides; j++) {
      const [a, b] = [i * sides + j, i * sides + ((j + 1) % sides)];
      faces.push(a, b + sides, b, a, a + sides, b + sides);
    }
  const { mesh: made, set } = mesh(rings * sides, faces);
  for (let i = 0; i < rings; i++) {
    const u = i / (rings - 1);
    const at = (k: number) =>
      add(add(mul(root, (1 - k) ** 2), mul(bend, 2 * k * (1 - k))), mul(tip, k * k));
    const along = unit(sub(at(Math.min(1, u + 0.02)), at(u - 0.02)));
    const side = unit(cross(along, out));
    const top = cross(side, along);
    const full = Math.min(1, 0.72 + u * 1.4) * (1 - u ** 1.7);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // A ridge along the middle: hair is drawn with an edge, not as a hose.
      const ridge = 1 + 0.35 * Math.abs(s) ** 3;
      set(
        i * sides + j,
        add(at(u), add(mul(side, c * wide * full), mul(top, s * thick * full * ridge))),
        add(mul(side, c / wide), mul(top, s / thick)),
        u,
        [[bone, 1]],
        paint,
        u * loose,
      );
    }
  }
  return made;
}

export function joined(all: readonly Mesh[]): Mesh {
  const corners = new Uint8Array(all.reduce((n, m) => n + m.corners.byteLength, 0));
  const faces = new Uint32Array(all.reduce((n, m) => n + m.faces.length, 0));
  let [count, done] = [0, 0];
  for (const m of all) {
    corners.set(new Uint8Array(m.corners), count * corner);
    for (const [i, f] of m.faces.entries()) faces[done + i] = f + count;
    count += m.count;
    done += m.faces.length;
  }
  return { corners: corners.buffer, count, faces };
}

/** The same on the other side of the body; `swap` tells which bone takes over. */
export function mirrored({ corners, count, faces }: Mesh, swap: (bone: number) => number): Mesh {
  const copy = corners.slice(0);
  const places = new Float32Array(copy);
  const bytes = new Int8Array(copy);
  const whole = new Uint8Array(copy);
  for (let i = 0; i < count; i++) {
    places[i * 6] = -(places[i * 6] ?? 0);
    const o = i * corner + 12;
    bytes[o] = -(bytes[o] ?? 0);
    for (let j = 4; j < 7; j++) whole[o + j] = swap(whole[o + j] ?? 0);
  }
  const flipped = faces.slice();
  for (let i = 0; i < faces.length; i += 3) {
    flipped[i + 1] = faces[i + 2] ?? 0;
    flipped[i + 2] = faces[i + 1] ?? 0;
  }
  return { corners: copy, count, faces: flipped };
}
