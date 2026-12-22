type V = readonly [number, number, number];

const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: V): V => mul(a, 1 / (Math.hypot(...a) || 1));
const mix = (a: V, b: V, k: number): V => add(mul(a, 1 - k), mul(b, k));

/** A ball at `a` and one at `b`, joined; `k` rounds the seam to the rest, `tone` is how bright it is painted. */
type Cone = { a: V; ra: number; b: V; rb: number; k: number; tone: number };

/** The joint between 2 bones that reach from `from` towards `to`, bent towards `pole`. */
function bend(from: V, to: V, upper: number, lower: number, pole: V): [joint: V, end: V] {
  const d = sub(to, from);
  const dir = unit(d);
  const reach = Math.min(Math.hypot(...d), (upper + lower) * 0.998);
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const side = unit(sub(pole, mul(dir, dot(pole, dir))));
  return [add(from, add(mul(dir, along), mul(side, out))), add(from, mul(dir, reach))];
}

type Limb = { to: V; pole: V };
type Pose = {
  /** From the hips to the base of the neck, and the way the chest faces. */
  spine: V;
  chest: V;
  face: V;
  /** Right, left: the hand and where the elbow points. */
  arms: readonly [Limb, Limb];
  /** Right, left: the ankle, where the knee points and the toes. */
  legs: readonly [Limb & { toe: V }, Limb & { toe: V }];
  /** Where hair and cloth stream. */
  wind: V;
};
type Look = { hair: "spikes" | "mane"; coat: boolean; detail?: true; foot?: true };

const skin = 0.55;
const cloth = 0.3;
const trim = 0.75;
const hairTone = 0.9;

function fist(hand: V, arm: V, up: V, right: number, detail: boolean): Cone[] {
  const size = 1.45;
  const f = unit(arm);
  const side = unit(cross(f, up));
  const top = unit(cross(side, f));
  const at = (s: number, t: number, z: number): V =>
    add(hand, mul(add(mul(side, s * right), add(mul(top, t), mul(f, z))), size));
  const c = (a: V, ra: number, b: V, rb: number, k: number): Cone => ({
    a,
    ra: ra * size,
    b,
    rb: rb * size,
    k: k * size,
    tone: skin,
  });
  if (!detail)
    return [
      c(at(-0.026, 0.006, 0.045), 0.043, at(0.028, 0, 0.045), 0.04, 0.02),
      c(at(-0.03, -0.03, 0.02), 0.024, at(0.012, -0.035, 0.07), 0.02, 0.01),
    ];
  const cones = [c(at(-0.024, 0.012, 0), 0.036, at(0.026, 0.008, 0), 0.034, 0.02)];
  for (const [i, s] of [-0.042, -0.0145, 0.0135, 0.04].entries()) {
    const r = [0.0165, 0.0175, 0.0165, 0.0145][i] ?? 0.016;
    const knuckle = at(s, 0.026 - Math.abs(i - 1.2) * 0.004, 0.052 - Math.abs(i - 1) * 0.004);
    const joint = at(s * 0.97, -0.02, 0.066 - Math.abs(i - 1) * 0.005);
    cones.push(
      c(knuckle, r * 1.06, joint, r, 0.004),
      c(joint, r, at(s * 0.95, -0.034, 0.028), r, 0.003),
    );
  }
  cones.push(
    c(at(-0.055, -0.016, 0.004), 0.021, at(-0.047, -0.044, 0.05), 0.0165, 0.008),
    c(at(-0.047, -0.044, 0.05), 0.0165, at(-0.006, -0.05, 0.07), 0.0145, 0.003),
  );
  return cones;
}

/** The body as joined cones, hips at the origin, about 1.8 tall, and what it hits with. */
function build(pose: Pose, look: Look): { cones: Cone[]; tip: V } {
  const cones: Cone[] = [];
  let tip: V = [0, 0, 0];
  const c = (a: V, ra: number, b: V, rb: number, k = 0.04, tone = skin) =>
    cones.push({ a, ra, b, rb, k, tone });
  const up = unit(pose.spine);
  const front = unit(sub(pose.chest, mul(up, dot(pose.chest, up))));
  const right = unit(cross(front, up));
  const o = (r: number, u: number, f: number, base: V = [0, 0, 0]) =>
    add(base, add(mul(right, r), add(mul(up, u), mul(front, f))));
  const neck = mul(up, 0.5);
  const hip = (s: number) => o(s * 0.085, -0.02, 0);

  c(o(-0.07, 0.02, 0), 0.1, o(0.07, 0.02, 0), 0.1, 0.05, cloth);
  c(o(-0.05, 0.1, 0), 0.085, o(-0.1, 0.36, -0.01), 0.1, 0.06);
  c(o(0.05, 0.1, 0), 0.085, o(0.1, 0.36, -0.01), 0.1, 0.06);
  c(o(-0.075, 0.37, 0.055), 0.072, o(0.075, 0.37, 0.055), 0.072, 0.035);
  c(o(-0.15, 0.44, -0.01), 0.058, o(0.15, 0.44, -0.01), 0.058, 0.05);
  c(o(0, 0.44, -0.01), 0.07, o(0, 0.55, 0.01), 0.052, 0.04);
  c(o(-0.09, 0.1, 0), 0.05, o(0.09, 0.1, 0), 0.05, 0.02, trim);

  const face = unit(pose.face);
  const headUp = unit(sub(add(up, [0, 0.35, 0]), mul(face, dot(add(up, [0, 0.35, 0]), face))));
  const headRight = unit(cross(face, headUp));
  const skull = add(neck, add(mul(up, 0.13), mul(headUp, 0.055)));
  const h = (r: number, u: number, f: number) =>
    add(skull, add(mul(headRight, r), add(mul(headUp, u), mul(face, f))));
  c(h(0, 0.02, -0.02), 0.1, h(0, -0.02, 0.012), 0.088, 0.02);
  c(h(0, -0.035, 0.03), 0.068, h(0, -0.088, 0.062), 0.034, 0.03);
  if (look.detail) {
    c(h(0, 0.0, 0.098), 0.01, h(0, -0.036, 0.112), 0.013, 0.012);
    for (const s of [-1, 1])
      c(h(s * 0.019, -0.012, 0.098), 0.004, h(s * 0.058, 0.018, 0.077), 0.009, 0.001, 1);
    c(h(0, -0.066, 0.084), 0.018, h(0, -0.094, 0.071), 0.023, 0.001, 1);
  }

  const wind = unit(pose.wind);
  const spikes: readonly (readonly [number, number, number, number])[] =
    look.hair === "spikes"
      ? [
          [-0.5, 0.4, 0.9, 0.12],
          [0.12, 0.5, 0.95, 0.15],
          [0.55, 0.45, 0.8, 0.12],
          [0, 1, 0.3, 0.33],
          [-0.42, 1, 0.15, 0.31],
          [0.42, 1, 0.15, 0.31],
          [-0.85, 0.7, 0, 0.28],
          [0.85, 0.7, 0, 0.28],
          [-1, 0.15, -0.15, 0.22],
          [1, 0.15, -0.15, 0.22],
          [0, 0.8, -0.7, 0.28],
          [-0.6, 0.4, -0.7, 0.26],
          [0.6, 0.4, -0.7, 0.26],
          [0, 0.1, -1, 0.24],
        ]
      : [
          [0, 1, 0.2, 0.17],
          [-0.6, 0.8, 0.1, 0.17],
          [0.6, 0.8, 0.1, 0.17],
          [0, 0.8, -0.6, 0.4],
          [-0.5, 0.5, -0.7, 0.44],
          [0.5, 0.5, -0.7, 0.44],
          [0, 0.2, -1, 0.56],
          [-0.35, -0.1, -0.9, 0.5],
          [0.35, -0.1, -0.9, 0.5],
          [-0.4, 0.45, 0.8, 0.13],
          [0.4, 0.5, 0.8, 0.13],
        ];
  for (const [r, u, f, length] of spikes) {
    const dir = unit(add(mul(headRight, r), add(mul(headUp, u), mul(face, f))));
    const root = add(h(0, 0.014, -0.02), mul(dir, 0.056));
    const end = add(
      root,
      mul(unit(add(dir, mul(wind, look.hair === "mane" ? 1.1 : 0.6))), length * 1.3),
    );
    c(root, 0.07, end, 0.002, 0.01, hairTone);
  }

  for (const [i, s] of [1, -1].entries()) {
    const arm = pose.arms[i];
    const leg = pose.legs[i];
    if (!arm || !leg) continue;
    const shoulder = o(s * 0.205, 0.44, 0);
    const reachUp = Math.max(0, unit(sub(arm.to, shoulder))[1]) * 0.03;
    const root = add(shoulder, mul(up, reachUp));
    const [elbow, hand] = bend(root, arm.to, 0.29, 0.27, arm.pole);
    c(o(s * 0.13, 0.43, -0.01), 0.066, root, 0.088, 0.045);
    c(root, 0.076, elbow, 0.05, 0.03);
    c(mix(root, elbow, 0.38), 0.068, mix(root, elbow, 0.72), 0.058, 0.03);
    c(elbow, 0.052, mix(elbow, hand, 0.35), 0.064, 0.02);
    c(mix(elbow, hand, 0.35), 0.064, hand, 0.044, 0.02, look.coat ? skin : trim);
    cones.push(...fist(hand, sub(hand, elbow), up, s, Boolean(look.detail && i === 0)));

    const [knee, ankle] = bend(hip(s), leg.to, 0.46, 0.45, leg.pole);
    const baggy = look.coat ? 0 : 0.03;
    c(hip(s), 0.105, knee, 0.066 + baggy, 0.04, cloth);
    c(knee, 0.066 + baggy, mix(knee, ankle, 0.4), 0.064 + baggy * 1.3, 0.03, cloth);
    c(
      mix(knee, ankle, 0.4),
      0.064 + baggy * 1.3,
      mix(knee, ankle, 0.88),
      0.042 + baggy,
      0.02,
      cloth,
    );
    const heel = add(ankle, mul(unit(sub(ankle, knee)), 0.03));
    c(ankle, 0.058, heel, 0.055, 0.015, trim);
    c(heel, 0.055, add(heel, mul(unit(leg.toe), 0.19)), 0.04, 0.015, trim);
    if (i === 0) tip = look.foot ? heel : add(hand, mul(unit(sub(hand, elbow)), 0.09));
  }

  const strip = (from: V, length: number, wave: number, r: number, tone: number, n: number) => {
    const across = unit(cross(wind, [0.2, 0.3, 1]));
    let last = from;
    for (let i = 1; i <= n; i++) {
      const p = i / n;
      const next = add(
        from,
        add(
          mul(wind, length * p),
          mul(across, Math.sin(p * 5 + wave) * 0.07 * p + wave * 0.05 * p),
        ),
      );
      c(last, r * (1 - (p - 1 / n) * 0.75), next, r * (1 - p * 0.75), 0.01, tone);
      last = next;
    }
  };
  if (look.coat) {
    strip(o(-0.09, 0.08, -0.07), 0.78, 0.9, 0.085, cloth, 3);
    strip(o(0, 0.06, -0.09), 0.66, -0.2, 0.085, cloth, 3);
    strip(o(0.09, 0.08, -0.07), 0.86, -1.3, 0.085, cloth, 3);
  } else {
    c(add(neck, mul(right, -0.05)), 0.066, add(neck, mul(right, 0.05)), 0.066, 0.012, trim);
    strip(add(neck, mul(front, -0.06)), 0.95, 1.1, 0.042, trim, 5);
    strip(add(neck, mul(front, -0.05)), 0.7, -0.7, 0.036, trim, 4);
    strip(o(0, 0.1, -0.09), 0.42, -1.2, 0.03, trim, 3);
  }
  return { cones, tip };
}

const hero: Look = { hair: "spikes", coat: false };
const rival: Look = { hair: "mane", coat: true };

const punch: Pose = {
  spine: [0.62, 0.78, 0],
  chest: [0.8, -0.3, -0.55],
  face: [1, -0.05, 0.1],
  arms: [
    { to: [1.2, 0.52, 0.1], pole: [0, -1, 0.3] },
    { to: [-0.02, 0.18, -0.32], pole: [-1, 0.25, -0.5] },
  ],
  legs: [
    { to: [-0.78, -0.5, 0.12], pole: [0.2, -1, 0.1], toe: [-0.7, -0.6, 0] },
    { to: [0.12, -0.62, -0.12], pole: [1, 0.25, -0.1], toe: [0.3, -0.9, 0] },
  ],
  wind: [-1, 0.18, 0.1],
};
const jab: Pose = {
  spine: [0.05, 1, 0],
  chest: [0.6, 0, -0.8],
  face: [1, 0, 0],
  arms: [
    { to: [1.2, 0.46, 0.12], pole: [0, -1, 0.2] },
    { to: [-0.3, 0.2, -0.3], pole: [-1, 0, 0] },
  ],
  legs: [
    { to: [0.1, -0.9, 0.1], pole: [1, 0, 0], toe: [1, 0, 0] },
    { to: [-0.1, -0.9, -0.1], pole: [1, 0, 0], toe: [1, 0, 0] },
  ],
  wind: [-1, 0.2, 0],
};
const guard: Pose = {
  spine: [-0.1, 0.98, 0],
  chest: [1, 0, 0.35],
  face: [1, -0.15, 0.1],
  arms: [
    { to: [0.4, 0.6, 0.1], pole: [0.2, -1, 0.5] },
    { to: [0.38, 0.44, -0.08], pole: [0.2, -1, -0.5] },
  ],
  legs: [
    { to: [0.42, -0.68, 0.16], pole: [1, 0.2, 0.3], toe: [1, -0.1, 0.1] },
    { to: [-0.5, -0.66, -0.14], pole: [0.5, 0.1, -0.5], toe: [0.6, -0.3, -0.2] },
  ],
  wind: [-1, 0.3, 0],
};
const kick: Pose = {
  spine: [-0.62, 0.72, 0.1],
  chest: [0.5, 0.2, 0.85],
  face: [1, 0.12, 0.2],
  arms: [
    { to: [-0.75, 0.62, 0.3], pole: [-0.2, -1, 0] },
    { to: [-0.02, 0.62, 0.3], pole: [0.2, -1, 0.2] },
  ],
  legs: [
    { to: [0.92, 0.14, 0.04], pole: [0.1, 1, 0.2], toe: [0.15, 0.95, 0.1] },
    { to: [-0.22, -0.6, -0.1], pole: [0.6, -0.4, 0.6], toe: [-0.3, -0.9, 0] },
  ],
  wind: [-1, -0.12, 0],
};
const charge: Pose = {
  spine: [0, 0.98, 0.16],
  chest: [0, 0.15, 1],
  face: [0, 0.02, 1],
  arms: [
    { to: [-0.44, 0.06, 0.2], pole: [-1, 0, -0.5] },
    { to: [0.44, 0.06, 0.2], pole: [1, 0, -0.5] },
  ],
  legs: [
    { to: [-0.42, -0.7, 0.06], pole: [-0.8, 0.1, 1], toe: [-0.45, -0.25, 1] },
    { to: [0.42, -0.7, 0.06], pole: [0.8, 0.1, 1], toe: [0.45, -0.25, 1] },
  ],
  wind: [0.12, 1, -0.25],
};
const smash: Pose = {
  spine: [-0.06, 0.62, 0.72],
  chest: [-0.45, -0.7, 0.85],
  face: [0.02, 0.02, 1],
  arms: [
    { to: [-0.3, 0.12, 1.3], pole: [-1, -0.6, 0] },
    { to: [0.52, 0.2, 0.05], pole: [1, 0.5, -0.4] },
  ],
  legs: [
    { to: [0.32, -0.45, -0.75], pole: [0.8, -0.6, 0.1], toe: [0.1, -0.7, -0.7] },
    { to: [-0.34, -0.55, -0.2], pole: [-0.7, 0.1, 0.8], toe: [-0.1, -0.9, 0] },
  ],
  wind: [0, 0.45, -1],
};

type Shot = { pose: Pose; look: Look; size: number; eye: V; at: V; zoom: number };
const side = { size: 512, eye: [0.15, 0.05, 4.4], at: [0.15, 0.05, 0], zoom: 3.3 } as const;

const shots = {
  dive: { ...side, pose: punch, look: hero },
  counter: { ...side, pose: punch, look: rival },
  guard: { ...side, pose: guard, look: rival },
  shield: { ...side, pose: guard, look: hero },
  kick: { ...side, pose: kick, look: { ...rival, foot: true } },
  charge: {
    pose: charge,
    look: { ...hero, detail: true },
    size: 768,
    eye: [0, -0.35, 3.1],
    at: [0, 0.14, 0],
    zoom: 2.45,
  },
  roar: {
    pose: charge,
    look: { ...hero, detail: true },
    size: 1024,
    eye: [0, 0.22, 2],
    at: [0, 0.48, 0],
    zoom: 2.9,
  },
  smash: {
    pose: smash,
    look: { ...hero, detail: true },
    size: 1024,
    eye: [-0.37, 0.4, 1.13],
    at: [-0.1, 0.36, 0.3],
    zoom: 0.8,
  },
  /** Only the fist and what is behind it, for blows too fast to see the rest. */
  arm: {
    pose: jab,
    look: { ...hero, detail: true },
    size: 512,
    eye: [0.62, 0.62, 2.2],
    at: [0.6, 0.46, 0],
    zoom: 5,
  },
} satisfies Record<string, Shot>;
export type Figure = keyof typeof shots;
export const figures = [
  "dive",
  "counter",
  "guard",
  "shield",
  "kick",
  "charge",
  "roar",
  "smash",
  "arm",
] as const;

const tiles = 8;

/** A figure as tiles for the shader, each with only the parts that show in it, and where on the
 *  picture its blow lands. */
export function figure(name: Figure) {
  const { pose, look, size, eye, at, zoom }: Shot = shots[name];
  const { cones, tip } = build(pose, look);
  const front = unit(sub(at, eye));
  const right = unit(cross(front, [0, 1, 0]));
  const up = cross(right, front);
  const project = (p: V, r = 0) => {
    const d = sub(p, eye);
    const depth = Math.max(0.02, dot(d, front) - r) / zoom;
    return { x: dot(d, right) / depth, y: dot(d, up) / depth, r: (r * 1.2) / depth };
  };
  const boxes = cones.map((c) => {
    const ends = [project(c.a, c.ra + c.k), project(c.b, c.rb + c.k)];
    return {
      left: Math.min(...ends.map((e) => e.x - e.r)),
      right: Math.max(...ends.map((e) => e.x + e.r)),
      bottom: Math.min(...ends.map((e) => e.y - e.r)),
      top: Math.max(...ends.map((e) => e.y + e.r)),
    };
  });
  const cell = size / tiles;
  const step = 2 / tiles;
  const seen = Array.from({ length: tiles * tiles }, (_, i) => {
    const x = i % tiles;
    const y = Math.floor(i / tiles);
    const left = x * step - 1;
    const bottom = y * step - 1;
    const parts = cones.filter((_c, k) => {
      const b = boxes[k];
      return (
        b && b.right > left && b.left < left + step && b.top > bottom && b.bottom < bottom + step
      );
    });
    return {
      box: [x * cell, y * cell, cell, cell] as const,
      values: {
        uA: new Float32Array(parts.flatMap((c) => [...c.a, c.ra])),
        uB: new Float32Array(parts.flatMap((c) => [...c.b, c.rb])),
        uK: new Float32Array(
          parts.flatMap((c) => [c.k, c.tone]).concat(parts.length % 2 ? [1, 0] : []),
        ),
        uCount: parts.length,
        uEye: eye,
        uView: [...right, ...up, ...front],
        uFocal: zoom,
        uSize: size,
      },
    };
  }).filter((tile) => tile.values.uCount);
  const hit = project(tip);
  return { size, pivot: [0.5 + hit.x / 2, 0.5 + hit.y / 2] as const, tiles: seen };
}
