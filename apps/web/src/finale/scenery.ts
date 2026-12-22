import { rand } from "./ease.ts";
import { add, cross, mul, sub, unit, type V } from "./vec.ts";

/** Every face on its own with a normal of its own: stone has edges. */
const facets = (faces: readonly (readonly [V, V, V])[]) =>
  new Float32Array(
    faces.flatMap(([a, b, c]) => {
      const n = unit(cross(sub(b, a), sub(c, a)));
      return [...a, ...n, ...b, ...n, ...c, ...n];
    }),
  );

const chipped = (p: V): V => {
  const n = unit(p);
  const k = rand(Math.round(n[0] * 97) + Math.round(n[1] * 71) * 3 + Math.round(n[2] * 53) * 7);
  return mul(n, 0.68 + k * 0.5);
};

export function boulder() {
  const g = (1 + Math.sqrt(5)) / 2;
  const tips: V[] = [
    [-1, g, 0],
    [1, g, 0],
    [-1, -g, 0],
    [1, -g, 0],
    [0, -1, g],
    [0, 1, g],
    [0, -1, -g],
    [0, 1, -g],
    [g, 0, -1],
    [g, 0, 1],
    [-g, 0, -1],
    [-g, 0, 1],
  ].map(([x = 0, y = 0, z = 0]) => unit([x, y, z]));
  const tip = (i: number): V => tips[i] ?? [0, 0, 0];
  const sides: readonly V[] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  return facets(
    sides.flatMap(([i, j, k]) => {
      const [a, b, c] = [tip(i), tip(j), tip(k)];
      const [ab, bc, ca] = [unit(add(a, b)), unit(add(b, c)), unit(add(c, a))];
      return (
        [
          [a, ab, ca],
          [ab, b, bc],
          [ca, bc, c],
          [ab, bc, ca],
        ] as const
      ).map(([p, q, r]) => [chipped(p), chipped(q), chipped(r)] as const);
    }),
  );
}

/** A pillar of rock with a flat top, from 0 to 1 and about 1 wide. */
export function pillar() {
  const [around, high] = [13, 11];
  const at = (i: number, j: number): V => {
    const h = Math.min(1, j / (high - 1));
    const seed = (i % around) * 5.3;
    // Its edges run down all the way, only a few ledges break them.
    const edge = 0.78 + rand(seed) * 0.42;
    const ledge = [0, 0.02, -0.03, 0, 0.05, -0.02, 0, 0.02, 0.06, 0.03, 0][j % 11] ?? 0;
    const r =
      j === high
        ? 0
        : (0.56 - h * 0.24 + 0.16 * (1 - h) ** 6 + ledge) * (edge + rand(seed + j * 17.7) * 0.12);
    const a = ((i + rand(seed + 3) * 0.6) / around) * Math.PI * 2;
    return [
      Math.sin(a) * r,
      h + (j && h < 1 ? (rand(seed + j * 7) - 0.5) * 0.05 : 0),
      Math.cos(a) * r,
    ];
  };
  return facets(
    Array.from({ length: high }, (_, j) =>
      Array.from({ length: around }, (_i, i) => {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as const;
        return [
          [a, b, c],
          [a, c, d],
        ] as const;
      }).flat(),
    ).flat(),
  );
}

/** The ground as rings around the middle, dense where the fight is. */
export function plain(far: number) {
  const [around, rings] = [112, 84];
  const spots = new Float32Array((rings * around + 1) * 2);
  const faces: number[] = [];
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < around; i++) {
      const r = far * ((j + 1) / rings) ** 2.4;
      const a = ((i + (j % 2) * 0.5) / around) * Math.PI * 2;
      const here = 1 + j * around + i;
      const next = 1 + j * around + ((i + 1) % around);
      spots.set([Math.sin(a) * r, Math.cos(a) * r], here * 2);
      if (j) faces.push(here, here - around, next - around, here, next - around, next);
      else faces.push(0, next, here);
    }
  return { spots, faces: Uint16Array.from(faces) };
}
