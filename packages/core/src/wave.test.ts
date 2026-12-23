import { expect, test } from "vite-plus/test";
import { beats, frontAt, motionOf, reachOf, swing } from "./wave.ts";

const screen = { w: 390, h: 844 };
const button = { x: 46, y: 437, w: 298, h: 44 };
const parts = [
  { x: 24, y: 300, w: 342, h: 250 },
  { x: 16, y: 520, w: 358, h: 60 },
  { x: 8, y: 0, w: 374, h: 80 },
  { x: 380, y: 830, w: 10, h: 14 },
];
const middle = (b: typeof button) => [b.x + b.w / 2, b.y + b.h / 2] as const;

test("the wave throws every part away from the button when its front gets there", () => {
  const [bx, by] = middle(button);
  for (const part of parts) {
    const [x, y] = middle(part);
    const { at, push } = motionOf(part, button, screen);
    expect(frontAt(at, reachOf(button, screen))).toBeCloseTo(Math.hypot(x - bx, y - by));
    expect(push.x * (x - bx)).toBeGreaterThanOrEqual(0);
    expect(push.y * (y - by)).toBeGreaterThan(0);
  }
});

test("the struck button stays where it is, and everything rests in the end", () => {
  const { at, pull, push } = motionOf(button, button, screen);
  expect(at).toBeCloseTo(beats.hit);
  expect(Math.hypot(pull.x, pull.y, push.x, push.y, push.turn)).toBe(0);
  expect(swing.steps.at(-1)).toBeCloseTo(0);
  const last = Math.max(...parts.map((p) => motionOf(p, button, screen).at));
  expect(last + swing.lasts).toBeLessThanOrEqual(beats.end);
});
