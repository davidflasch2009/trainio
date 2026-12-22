import { beats } from "./beats.ts";
import type { Brushes } from "./brushes.ts";
import { crimson, cyan, white } from "./effects.ts";
import { blaze, glory, impact, near, rise, slam, tumble } from "./land.ts";
import { poses } from "./poses.ts";
import {
  answer,
  blitz,
  dive,
  doom,
  nova,
  release,
  silence,
  struggle,
  swallow,
  swallowed,
} from "./power.ts";
import { createScene, type P, type Shot } from "./scene.ts";
import { barrage, chase, hush, melee, strike } from "./sky.ts";
import { add, lerp } from "./vec.ts";

/** The whole show: until when which shot is on. */
export function direct(
  b: Brushes,
  button: P,
  half: P,
): readonly (readonly [until: number, shot: Shot])[] {
  const scene = createScene(b, button, half);
  const fallen = slam(scene);
  return [
    [beats.dark, strike(scene)],
    [beats.boom, hush(scene)],
    [beats.melee, chase(scene)],
    [beats.barrage, melee(scene)],
    [beats.kick + 0.09, barrage(scene)],
    [7.5, tumble(scene)],
    [beats.slam, fallen],
    [beats.slam + 0.055, impact(scene)],
    [beats.rise, fallen],
    [beats.blaze, rise(scene)],
    [10.03, blaze(scene)],
    [
      beats.gaze,
      near(scene, {
        role: "hero",
        from: 10.03,
        to: beats.gaze,
        pose: poses.roar,
        face: () => "blaze",
        tint: glory,
        path: [
          [0.46, 0.16, 0.86],
          [0.24, 0.2, 0.62],
        ],
        lens: 0.42,
        jaw: 0.02,
      }),
    ],
    [
      beats.stare,
      near(scene, {
        role: "rival",
        from: beats.gaze,
        to: beats.stare,
        pose: poses.guard,
        face: (t) => (t < beats.gaze + 0.15 ? "shock" : "rage"),
        tint: crimson,
        path: [
          [-0.5, 0.12, 0.8],
          [-0.24, 0.02, 0.62],
        ],
        lens: 0.42,
      }),
    ],
    [
      beats.blitz,
      near(scene, {
        role: "hero",
        from: beats.stare,
        to: beats.blitz,
        pose: poses.guard,
        face: () => "burning",
        tint: glory,
        path: [
          [0.2, 0.02, 0.8],
          [0.05, 0, 0.5],
        ],
        lens: 0.36,
        calm: 0.3,
      }),
    ],
    [beats.charge, blitz(scene)],
    [beats.answer, doom(scene)],
    [beats.fire, answer(scene)],
    [14.625, release(scene)],
    [15.1875, struggle(scene, 14.625, 15.1875, 1)],
    [
      15.5625,
      near(scene, {
        role: "hero",
        from: 15.1875,
        to: 15.5625,
        pose: poses.fire,
        face: () => "blaze",
        tint: cyan,
        path: [
          [1.06, -0.34, 1.36],
          [0.86, -0.38, 1.12],
        ],
        lens: 0.42,
        aside: [-0.1, 0.02, 0.26],
        jaw: 0.02,
        more: (t, who) => {
          const from = add(lerp(who.part(t, "handR"), who.part(t, "handL"), 0.5), [0, 0.02, 0.1]);
          scene.fx.beam(t, from, add(from, [-1.2, 0.4, 12]), 0.14, cyan);
          scene.b.orb(from, 0.15, { uKind: 0, uHot: white, uCool: cyan, uDeep: cyan, uPower: 0.6 });
        },
      }),
    ],
    [swallow, struggle(scene, 15.5625, swallow, -1)],
    [beats.silence, swallowed(scene)],
    [beats.nova, silence(scene)],
    [beats.dive, nova(scene)],
    [beats.end, dive(scene)],
  ];
}
