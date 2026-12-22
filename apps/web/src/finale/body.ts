import { joined, lock, mirrored, sculpt, type Mesh, type Part } from "./sculpt.ts";
import {
  add,
  cross,
  dot,
  frame,
  mul,
  put,
  size,
  sub,
  turned,
  unit,
  type Frame,
  type V,
} from "./vec.ts";

export const bones = {
  hips: 0,
  belly: 1,
  chest: 2,
  head: 3,
  upperR: 4,
  foreR: 5,
  handR: 6,
  upperL: 7,
  foreL: 8,
  handL: 9,
  thighR: 10,
  shinR: 11,
  footR: 12,
  thighL: 13,
  shinL: 14,
  footL: 15,
} as const;
const other = [0, 1, 2, 3, 7, 8, 9, 4, 5, 6, 13, 14, 15, 10, 11, 12];

/** Paints, by their number in the palette. */
export const paints = {
  skin: 0,
  face: 1,
  hair: 2,
  top: 3,
  trim: 4,
  pants: 5,
  belt: 6,
  boots: 7,
  wraps: 8,
  cloth: 9,
  lining: 10,
} as const;

type Arm = { to: V; pole: V; twist?: number; aim?: V; back?: V; open?: number };
type Leg = { to: V; knee: V; toe: V };
/** How a fighter stands, seen from his hips: the way to the neck, where chest, hips and face look,
 *  where the hands and feet are and where elbows and knees point. As plain numbers, so that 2 of
 *  them can be mixed. */
export type Pose = readonly number[];
const none: V = [0, 0, 0];
export const pose = (p: {
  spine: V;
  chest: V;
  hips: V;
  face: V;
  r: Arm;
  l: Arm;
  rl: Leg;
  ll: Leg;
}): Pose => [
  ...p.spine,
  ...p.chest,
  ...p.hips,
  ...p.face,
  ...p.r.to,
  ...p.r.pole,
  ...(p.r.aim ?? none),
  ...(p.r.back ?? none),
  ...p.rl.to,
  ...p.rl.knee,
  ...p.rl.toe,
  ...p.l.to,
  ...p.l.pole,
  ...(p.l.aim ?? none),
  ...(p.l.back ?? none),
  ...p.ll.to,
  ...p.ll.knee,
  ...p.ll.toe,
  p.r.twist ?? 0,
  p.r.open ?? 0,
  p.l.twist ?? 0,
  p.l.open ?? 0,
];
const [armR, legR, armL, legL, hands] = [12, 24, 33, 45, 54];
export const mirror = (p: Pose): Pose => {
  const flip = (from: number, count: number) =>
    p.slice(from, from + count).map((x, i) => (i % 3 ? x : -x));
  return [
    ...flip(0, 12),
    ...flip(armL, 21),
    ...flip(armR, 21),
    ...p.slice(hands + 2),
    ...p.slice(hands, hands + 2),
  ];
};
export const blend = (a: Pose, b: Pose, k: number): Pose =>
  a.map((x, i) => x + ((b[i] ?? 0) - x) * k);

/** The joint between 2 bones that reach from `from` towards `to`, bent towards `pole`. */
function bend(from: V, to: V, upper: number, lower: number, pole: V): [joint: V, end: V] {
  const d = sub(to, from);
  const dir = unit(d);
  const reach = Math.max(0.12, Math.min(size(d), (upper + lower) * 0.997));
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const side = unit(sub(pole, mul(dir, dot(pole, dir))));
  return [add(from, add(mul(dir, along), mul(side, out))), add(from, mul(dir, reach))];
}

/** Where every bone is, seen from the hips. */
export function solve(p: Pose): readonly Frame[] {
  const v = (i: number): V => [p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0];
  const spine = unit(v(0));
  const feet = unit(add(v(legR), v(legL)));
  const low = unit(sub(spine, mul(feet, 0.7)));
  const waist = mul(low, 0.16);
  const high = unit(sub(mul(spine, 0.5), waist));
  const hips = frame(none, low, v(6));
  const chest = frame(waist, high, v(3));
  const belly = frame(mul(low, 0.1), add(low, high), add(v(3), v(6)));

  const face = unit(v(9));
  const crown = add(high, [0, 0.3, 0]);
  const over = unit(sub(crown, mul(face, dot(crown, face))));
  const neck = put(chest, [0, 0.35, 0.005]);
  const head = frame(add(neck, add(mul(high, 0.075), mul(over, 0.105))), over, face);

  const arm = (s: 1 | -1, i: number, twist: number) => {
    const rest = put(chest, [s * 0.2, 0.275, 0]);
    const way = sub(v(i), rest);
    const far = size(way);
    const lift = Math.max(0, dot(unit(way), high)) * 0.05;
    const root = add(
      add(rest, mul(high, lift)),
      mul(unit(way), Math.min(0.09, Math.max(0, far - 0.5))),
    );
    const pole = v(i + 3);
    const [elbow, wrist] = bend(root, v(i), 0.29, 0.27, pole);
    const upper = frame(root, sub(elbow, root), pole);
    const fore = frame(elbow, sub(wrist, elbow), pole);
    const a = (twist * Math.PI) / 2;
    const back = add(mul(fore.x, s * Math.cos(a)), mul(fore.z, -Math.sin(a)));
    const aim = v(i + 6);
    const own = 1 - Math.min(1, size(aim));
    const hand = frame(wrist, add(mul(fore.y, own), aim), add(mul(back, own), v(i + 9)));
    return [upper, fore, hand] as const;
  };
  const leg = (s: 1 | -1, i: number) => {
    const root = put(hips, [s * 0.095, -0.05, 0]);
    const pole = v(i + 3);
    const [knee, ankle] = bend(root, v(i), 0.47, 0.46, pole);
    const shin = frame(knee, sub(ankle, knee), pole);
    return [
      frame(root, sub(knee, root), pole),
      shin,
      frame(ankle, v(i + 6), mul(shin.y, -1)),
    ] as const;
  };
  return [
    hips,
    belly,
    chest,
    head,
    ...arm(-1, armR, p[hands] ?? 0),
    ...arm(1, armL, p[hands + 2] ?? 0),
    ...leg(-1, legR),
    ...leg(1, legL),
  ];
}
export const openness = (p: Pose) => [p[hands + 1] ?? 0, p[hands + 3] ?? 0] as const;

const down: Leg = { to: [-0.15, -0.96, 0], knee: [-0.1, 0, 1], toe: [-0.1, 0, 1] };
const hang: Arm = { to: [-0.6, 0.05, 0], pole: [0, 0, -1] };
const flip = ([x, y, z]: V): V => [-x, y, z];
/** As the bodies are sculpted: arms and legs a little spread. */
export const rest = solve(
  pose({
    spine: [0, 1, 0],
    chest: [0, 0, 1],
    hips: [0, 0, 1],
    face: [0, 0, 1],
    r: hang,
    l: { to: flip(hang.to), pole: hang.pole },
    rl: down,
    ll: { to: flip(down.to), knee: flip(down.knee), toe: flip(down.toe) },
  }),
);

type Bone = keyof typeof bones;
const spot = (bone: Bone, p: V): V => {
  const f = rest[bones[bone]];
  return f ? put(f, p) : p;
};
const way = (bone: Bone, p: V): V => {
  const f = rest[bones[bone]];
  return f ? turned(f, p) : p;
};
/** From `a` on one bone to `b` on the same or another one. */
const part = (
  bone: Bone,
  a: V,
  ra: number,
  b: V,
  rb: number,
  k: number,
  more: { to?: Bone; flat?: readonly [V, number] } = {},
): Part => ({
  a: spot(bone, a),
  ra,
  b: spot(more.to ?? bone, b),
  rb,
  k,
  bone: bones[bone],
  ...(more.flat ? { flat: [unit(way(bone, more.flat[0])), more.flat[1]] as const } : {}),
});
/** The same parts on the left side too. */
const both = (parts: readonly Part[]): Part[] =>
  parts.flatMap((p) => [
    p,
    {
      ...p,
      a: flip(p.a),
      b: flip(p.b),
      bone: other[p.bone] ?? 0,
      ...(p.flat ? { flat: [flip(p.flat[0]), p.flat[1]] as const } : {}),
    },
  ]);
const front: V = [0, 0, 1];

const torso = (more: number): Part[] => [
  part("chest", [0, 0.03, 0], 0.125 + more, [0, 0.19, -0.005], 0.158 + more, 0.05, {
    flat: [front, 0.74],
  }),
  part("belly", [0, -0.09, 0], 0.118 + more, [0, 0.06, 0], 0.122 + more, 0.05, {
    flat: [front, 0.8],
  }),
  ...both([
    part("chest", [-0.082, 0.205, 0.072], 0.066 + more, [-0.034, 0.19, 0.084], 0.052 + more, 0.018),
    part("chest", [-0.125, 0.2, -0.03], 0.066 + more, [-0.075, 0.02, -0.015], 0.068 + more, 0.04),
    part("chest", [0, 0.35, -0.025], 0.05 + more, [-0.15, 0.292, -0.018], 0.046 + more, 0.04),
    part("chest", [-0.06, 0.285, 0.012], 0.056 + more, [-0.185, 0.275, 0], 0.06 + more, 0.04),
  ]),
];
const abs = both(
  [0.13, 0.07, 0.01].map((y) =>
    part("belly", [-0.036, y - 0.05, 0.082], 0.03, [-0.03, y - 0.06, 0.084], 0.028, 0.014),
  ),
);
const neck: Part[] = [
  part("chest", [0, 0.27, -0.012], 0.066, [0, 0.36, -0.002], 0.057, 0.05),
  part("head", [0, -0.15, -0.012], 0.056, [0, -0.05, -0.01], 0.056, 0.03),
];
/** x points to the body, -z to the front of the arm. */
const arms = (more: number): Part[] =>
  both([
    part("upperR", [-0.01, -0.01, 0], 0.074 + more, [-0.018, 0.1, 0], 0.056 + more, 0.035),
    part("upperR", [0, 0.09, -0.022], 0.05 + more, [0.002, 0.21, -0.016], 0.04 + more, 0.02),
    part("upperR", [0, 0.07, 0.022], 0.05 + more, [0, 0.24, 0.01], 0.036 + more, 0.02),
    part("upperR", [0, 0.2, 0], 0.044 + more, [0, 0.29, 0], 0.041 + more, 0.03),
    part("foreR", [0, 0, 0], 0.041 + more, [-0.006, 0.075, -0.004], 0.054 + more, 0.03),
    part("foreR", [-0.006, 0.075, -0.004], 0.054 + more, [0, 0.255, 0], 0.032 + more, 0.02),
  ]);

/** In its own frame: y to the knuckles, z the back, the thumb on +x. */
const ofHand = (a: V, ra: number, b: V, rb: number, k: number, flat = 1) =>
  part("handR", a, ra, b, rb, k, flat < 1 ? { flat: [front, flat] } : {});
const fist = (): Part[] => {
  const w = 1.32;
  const s = (p: V): V => mul(p, w);
  const parts = [
    ofHand(s([-0.024, 0.02, 0.004]), 0.03 * w, s([0.024, 0.02, 0.004]), 0.03 * w, 0.02),
    ofHand(s([0, -0.03, 0]), 0.027 * w, s([0, 0.02, 0]), 0.032 * w, 0.02),
  ];
  for (const [i, x] of [0.036, 0.0125, -0.0115, -0.034].entries()) {
    const r = [0.0142, 0.0152, 0.0145, 0.0128][i] ?? 0.014;
    const knuckle = s([x, 0.058 - Math.abs(i - 1.2) * 0.004, 0.013]);
    const joint = s([x * 0.97, 0.064 - Math.abs(i - 1) * 0.004, -0.02]);
    parts.push(
      ofHand(knuckle, r * 1.1 * w, joint, r * w, 0.006),
      ofHand(joint, r * w, s([x * 0.95, 0.028, -0.034]), r * w, 0.004),
    );
  }
  parts.push(
    ofHand(s([0.04, 0, -0.012]), 0.02 * w, s([0.047, 0.036, -0.034]), 0.0155 * w, 0.01),
    ofHand(s([0.047, 0.036, -0.034]), 0.0155 * w, s([0.012, 0.056, -0.046]), 0.0135 * w, 0.004),
  );
  return parts;
};
const palm = (): Part[] => {
  const parts = [
    ofHand([-0.018, 0.035, 0], 0.042, [0.018, 0.035, 0], 0.042, 0.02, 0.5),
    ofHand([0, -0.03, 0], 0.033, [0, 0.03, 0], 0.04, 0.02, 0.7),
  ];
  for (const [i, x] of [0.042, 0.0145, -0.0135, -0.04].entries()) {
    const long = [0.07, 0.08, 0.074, 0.058][i] ?? 0.07;
    const spread = x * 0.55;
    const curl = 0.012 + Math.abs(i - 1.5) * 0.004;
    parts.push(
      ofHand(
        [x, 0.066, 0.002],
        0.0155,
        [x + spread * 0.5, 0.066 + long * 0.55, -curl * 0.4],
        0.0135,
        0.008,
      ),
      ofHand(
        [x + spread * 0.5, 0.066 + long * 0.55, -curl * 0.4],
        0.0135,
        [x + spread, 0.066 + long, -curl * 1.6],
        0.0105,
        0.004,
      ),
    );
  }
  parts.push(
    ofHand([0.035, 0.005, -0.008], 0.022, [0.076, 0.045, -0.02], 0.0165, 0.012),
    ofHand([0.076, 0.045, -0.02], 0.0165, [0.094, 0.082, -0.022], 0.0125, 0.004),
  );
  return parts;
};

const ofHead = (a: V, ra: number, b: V, rb: number, k: number, flat?: readonly [V, number]) =>
  part("head", a, ra, b, rb, k, flat ? { flat } : {});
const skull = (): Part[] => {
  return [
    ofHead([0, 0.035, -0.022], 0.101, [0, 0.02, 0.006], 0.092, 0.03, [[1, 0, 0], 0.9]),
    ofHead([0, 0, 0.02], 0.073, [0, -0.08, 0.052], 0.03, 0.03),
    ofHead([0, -0.104, 0.066], 0.0155, [0, -0.09, 0.05], 0.028, 0.018),
    ...both([
      ofHead([-0.066, -0.036, -0.002], 0.021, [-0.014, -0.103, 0.058], 0.0145, 0.026),
      ofHead([-0.05, -0.008, 0.05], 0.022, [-0.062, -0.004, 0.02], 0.024, 0.03),
      ofHead([-0.092, -0.012, -0.018], 0.014, [-0.098, 0.022, -0.028], 0.018, 0.006, [
        [1, 0, 0],
        0.45,
      ]),
    ]),
    ofHead([0, 0.012, 0.09], 0.006, [0, -0.03, 0.106], 0.0085, 0.014),
  ];
};

/** Baggy trousers, stuffed into the boots. */
const trousers = (wide: number): Part[] => [
  part("hips", [0, 0.03, 0], 0.128, [0, -0.04, 0], 0.132, 0.05, { flat: [front, 0.84] }),
  ...both([
    part("thighR", [0, 0, 0], 0.108, [0, 0.3, 0], 0.082 + wide, 0.06),
    part("thighR", [0, 0.3, 0], 0.082 + wide, [0, 0.47, 0], 0.07 + wide * 0.8, 0.04),
    part("shinR", [0, 0, 0], 0.07 + wide * 0.8, [0, 0.14, -0.012], 0.074 + wide * 1.2, 0.04),
    part(
      "shinR",
      [0, 0.14, -0.012],
      0.074 + wide * 1.2,
      [0, 0.25, -0.004],
      0.06 + wide * 1.2,
      0.03,
    ),
  ]),
];
/** In the foot's frame y points to the toes and z up. */
const boots: Part[] = both([
  part("shinR", [0, 0.23, -0.004], 0.068, [0, 0.28, 0], 0.062, 0.006),
  part("shinR", [0, 0.27, 0], 0.056, [0, 0.45, 0], 0.045, 0.03),
  part("footR", [0, 0, 0], 0.047, [0, -0.02, -0.045], 0.046, 0.03),
  part("footR", [0, -0.03, -0.055], 0.04, [0, 0.13, -0.06], 0.046, 0.03, { flat: [front, 0.72] }),
  part("footR", [0, 0.13, -0.06], 0.046, [0, 0.175, -0.062], 0.034, 0.02, { flat: [front, 0.72] }),
]);

const local = (bone: Bone, p: V): V => {
  const f = rest[bones[bone]];
  if (!f) return p;
  const d = sub(p, f.o);
  return [dot(d, f.x), dot(d, f.y), dot(d, f.z)];
};

/** `loose` is how far the wind takes it along. */
type Lock = readonly [root: V, tip: V, wide: number, curl?: number, loose?: number];
/** Locks as they grow out of the head, given on a ball around it. */
const locks = (list: readonly Lock[], paint: number = paints.hair) =>
  list.map(([root, tip, wide, curl = 0.3, loose = 1]) => {
    const from = mul(unit(root), 0.088);
    const base: V = [from[0], from[1] + 0.03, from[2] - 0.016];
    const out = unit(root);
    const middle = add(add(base, mul(sub(tip, base), 0.45)), mul(out, curl * size(sub(tip, base))));
    return lock(
      spot("head", base),
      spot("head", middle),
      spot("head", tip),
      wide,
      wide * 0.5,
      way(
        "head",
        Math.abs(dot(out, unit(sub(tip, base)))) > 0.96 ? cross(out, [0.3, 0.9, 0.2]) : out,
      ),
      bones.head,
      paint,
      loose,
    );
  });
const pair = (list: readonly Lock[]) =>
  list.flatMap(([a, b, ...more]): Lock[] => [
    [a, b, ...more],
    [flip(a), [-b[0] * 0.94, b[1] * 1.03, b[2] * 0.97], ...more],
  ]);

const spikes = locks([
  // What falls into his face.
  [[-0.06, 0.9, 0.55], [-0.02, -0.012, 0.15], 0.026, 0.5, 0.4],
  [[0.22, 0.9, 0.5], [0.05, 0.03, 0.142], 0.027, 0.44, 0.45],
  [[-0.42, 0.8, 0.5], [-0.078, 0.012, 0.124], 0.028, 0.42, 0.45],
  [[0.5, 0.8, 0.45], [0.1, 0.012, 0.108], 0.028, 0.44, 0.5],
  [[-0.85, 0.5, 0.25], [-0.114, -0.052, 0.052], 0.024, 0.24, 0.6],
  [[0.85, 0.5, 0.25], [0.116, -0.045, 0.05], 0.024, 0.24, 0.6],
  // The crest, swept to one side.
  [[-0.15, 1, 0.3], [-0.055, 0.34, 0.1], 0.046, 0.16],
  [[0.3, 1, 0.25], [0.15, 0.36, 0.07], 0.05, 0.12],
  [[-0.5, 0.95, 0.15], [-0.18, 0.3, 0.06], 0.046, 0.14],
  [[0.7, 0.85, 0.1], [0.27, 0.27, 0.02], 0.048, 0.13],
  [[-0.85, 0.65, 0], [-0.26, 0.19, 0.01], 0.044, 0.15],
  [[0.95, 0.5, -0.05], [0.28, 0.13, -0.05], 0.044, 0.15],
  [[-1, 0.2, -0.2], [-0.24, 0.05, -0.08], 0.04, 0.17],
  [[1, 0.12, -0.25], [0.22, 0.01, -0.13], 0.038, 0.17],
  [[0.05, 1, -0.15], [0.07, 0.42, -0.08], 0.056, 0.1],
  [[-0.4, 0.95, -0.35], [-0.13, 0.36, -0.16], 0.054, 0.1],
  [[0.5, 0.85, -0.45], [0.21, 0.32, -0.2], 0.052, 0.1],
  [[0, 0.75, -0.75], [0.03, 0.27, -0.32], 0.056, 0.1],
  [[-0.7, 0.45, -0.7], [-0.2, 0.14, -0.26], 0.05, 0.12],
  [[0.75, 0.35, -0.7], [0.2, 0.08, -0.27], 0.048, 0.12],
  [[0, 0.2, -1], [-0.02, 0.07, -0.31], 0.052, 0.13],
  [[-0.55, -0.15, -0.85], [-0.12, -0.08, -0.22], 0.042, 0.17],
  [[0.55, -0.15, -0.85], [0.13, -0.07, -0.21], 0.042, 0.17],
  [[0, -0.3, -1], [0.01, -0.12, -0.2], 0.044, 0.18],
]);
const mane = locks([
  [[0.12, 0.95, 0.5], [-0.045, -0.03, 0.142], 0.03, 0.42],
  [[-0.2, 0.92, 0.45], [-0.098, -0.075, 0.112], 0.03, 0.36],
  [[0.3, 0.92, 0.45], [0.075, 0.012, 0.13], 0.026, 0.42],
  [[0.55, 0.85, 0.35], [0.118, -0.12, 0.085], 0.032, 0.3],
  [[-0.65, 0.8, 0.2], [-0.145, -0.24, 0.06], 0.036, 0.24],
  [[0.75, 0.75, 0.1], [0.155, -0.27, 0.04], 0.038, 0.22],
  ...pair([
    [[-0.3, 1, 0.1], [-0.12, 0.175, 0.03], 0.04, 0.34],
    [[-0.35, 1, -0.25], [-0.17, 0.11, -0.17], 0.046, 0.3],
    [[-0.95, 0.4, 0], [-0.19, -0.42, -0.05], 0.044, 0.18],
    [[-0.95, 0.35, -0.3], [-0.21, -0.5, -0.13], 0.05, 0.15],
    [[-0.75, 0.45, -0.6], [-0.15, -0.63, -0.21], 0.054, 0.13],
    [[-0.4, 0.55, -0.8], [-0.07, -0.72, -0.26], 0.056, 0.12],
    [[-0.5, -0.1, -0.9], [-0.1, -0.52, -0.2], 0.05, 0.12],
  ]),
  [[0, 1, 0.05], [0.05, 0.2, -0.06], 0.046, 0.3],
  [[0, 0.7, -0.75], [0.01, -0.6, -0.31], 0.06, 0.13],
]);
/** What the locks grow from. */
const scalp = () =>
  sculpt(
    [
      part("head", [0, 0.038, -0.026], 0.107, [0, 0.022, -0.004], 0.1, 0.03, {
        flat: [[1, 0, 0], 0.92],
      }),
    ],
    0.017,
    () => paints.hair,
    (p) => {
      const [, y, z] = local("head", p);
      return Math.max(y - 0.082, Math.min(-z - 0.002, y + 0.07));
    },
  );

const inside = (p: V, center: V, radii: V) =>
  (Math.hypot(
    (p[0] - center[0]) / radii[0],
    (p[1] - center[1]) / radii[1],
    (p[2] - center[2]) / radii[2],
  ) -
    1) *
  Math.min(...radii);

export type Role = "hero" | "rival";
export type Cast = { body: Mesh; fists: readonly Mesh[]; palms: readonly Mesh[] };

const swap = (bone: number) => other[bone] ?? 0;
const face = (p: V) => {
  const [, y, z] = local("head", p);
  return z > 0.02 && y > -0.13 ? paints.face : paints.skin;
};
/** Once around the neck. */
const round = (a: number, r: number, y: number): V => [
  Math.sin(a) * r,
  y + Math.cos(a) * -0.028,
  Math.cos(a) * r * 1.05 + 0.006,
];

/** Sculpts a fighter piece by piece. */
export function* build(role: Role): Generator<void, Cast> {
  const pieces: Mesh[] = [];
  const hero = role === "hero";

  if (hero) {
    pieces.push(
      yield* sculpt([...torso(0), ...abs, ...neck, ...arms(0)], 0.021, () => paints.skin),
    );
    // A sleeveless jacket, open in front.
    pieces.push(
      yield* sculpt(
        torso(0.013),
        0.0185,
        () => paints.top,
        (p) => {
          const [x, y, z] = local("chest", p);
          const open = z > 0 ? Math.abs(x) - 0.03 - Math.max(0, y) * 0.16 : 1;
          return Math.min(
            open,
            inside([Math.abs(x), y, z], [0.24, 0.25, 0], [0.1, 0.15, 0.2]),
            0.33 - y,
            inside([x, y, z], [0, 0.36, 0], [0.085, 0.07, 0.1]),
          );
        },
      ),
    );
    const wrap = both([part("foreR", [-0.004, 0.09, -0.002], 0.061, [0, 0.25, 0], 0.042, 0.02)]);
    pieces.push(yield* sculpt(wrap, 0.019, () => paints.wraps));
    const scarf = Array.from({ length: 12 }, (_, i) => {
      const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
      return [
        part("chest", round(a, 0.092, 0.345), 0.034, round(b, 0.092, 0.345), 0.034, 0.012),
        part("chest", round(a, 0.074, 0.385), 0.026, round(b, 0.074, 0.385), 0.026, 0.008),
      ];
    }).flat();
    pieces.push(yield* sculpt(scarf, 0.018, () => paints.cloth));
  } else {
    const collar = both([
      part("chest", [-0.05, 0.33, -0.055], 0.03, [-0.085, 0.44, -0.075], 0.014, 0.05),
      part("chest", [-0.075, 0.32, 0.01], 0.03, [-0.115, 0.44, 0.02], 0.012, 0.05),
    ]);
    const cuffs = both([
      part("foreR", [0, 0.13, 0], 0.056, [0, 0.235, 0], 0.074, 0.02),
      part("upperR", [-0.03, -0.045, 0], 0.075, [-0.05, 0.02, 0], 0.06, 0.03),
    ]);
    pieces.push(yield* sculpt([...neck, ...torso(-0.012)], 0.025, () => paints.skin));
    pieces.push(
      yield* sculpt(
        [...torso(0.012), ...arms(0.014), ...collar, ...cuffs],
        0.0195,
        () => paints.top,
        (p) => {
          const [x, y, z] = local("chest", p);
          const open = z > 0 ? Math.abs(x) - 0.018 - Math.max(0, y) * 0.12 : 1;
          const wrist = 0.25 - Math.max(local("foreR", p)[1], local("foreL", p)[1]);
          return Math.min(
            y > 0.1 || z < 0 ? open : 1,
            y < 0.2 && Math.abs(x) > 0.2 ? wrist : 1,
            inside([x, y, z], [0, 0.44, 0.03], [0.09, 0.14, 0.085]),
          );
        },
      ),
    );
  }
  pieces.push(yield* sculpt(trousers(hero ? 0.022 : 0.004), 0.026, () => paints.pants));
  pieces.push(yield* sculpt(boots, 0.02, () => paints.boots));
  pieces.push(
    yield* sculpt(
      [
        part("hips", [0, 0.06, 0], 0.128, [0, 0.1, 0], 0.126, 0.01, { flat: [front, 0.84] }),
        part("hips", [0.118, 0.075, 0.05], 0.032, [0.1, 0.085, 0.075], 0.028, 0.01),
      ],
      0.018,
      () => paints.belt,
      (p) => 0.045 - Math.abs(local("hips", p)[1] - 0.08),
    ),
  );
  pieces.push(yield* sculpt(skull(), 0.0112, face));
  pieces.push(yield* scalp(), ...(hero ? spikes : mane));

  const hand = function* (parts: Part[]) {
    const right = yield* sculpt(parts, 0.0096, () => (hero ? paints.skin : paints.wraps));
    return [right, mirrored(right, swap)] as const;
  };
  const fists = yield* hand(fist());
  const palms = yield* hand(palm());
  yield;
  return { body: joined(pieces), fists, palms };
}

/** What a shader needs to bring a corner from the rest to its place: 3 rows for every bone. */
export function skinning(from: readonly Frame[], to: Float32Array, start: number) {
  for (const [i, f] of from.entries()) {
    const r = rest[i];
    if (!r) continue;
    for (const row of [0, 1, 2] as const) {
      const turn = ([0, 1, 2] as const).map(
        (c) => f.x[row] * r.x[c] + f.y[row] * r.y[c] + f.z[row] * r.z[c],
      );
      const [a = 0, b = 0, c = 0] = turn;
      to.set([a, b, c, f.o[row] - a * r.o[0] - b * r.o[1] - c * r.o[2]], start + (i * 3 + row) * 4);
    }
  }
}
