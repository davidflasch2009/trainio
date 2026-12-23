/** The short finish: something strikes the pressed button, and a wave runs out from it. Both apps
 *  move what is on the screen by this and paint the light of `wave-light.ts` over it. */

/** When what happens, in seconds after the tap. */
export const beats = { hit: 0.13, gone: 0.56, calm: 0.82, end: 1.2 } as const;

/** A part of the screen in its pixels, y down. */
export type Box = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };

const middle = ({ x, y, w, h }: Box) => [x + w / 2, y + h / 2] as const;

/** From the button to the farthest corner of the screen. */
export function reachOf(button: Box, { w, h }: Size) {
  const [x, y] = middle(button);
  return Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
}

const slowing = 1.45;
/** How far the wave has come from the button; it starts fast and slows down. */
export function frontAt(t: number, reach: number) {
  const left = 1 - (t - beats.hit) / (beats.gone - beats.hit);
  return reach * (1 - Math.min(1, Math.max(0, left)) ** slowing);
}

/** How far out of its place a part is, in even steps from when the wave gets there: thrown back at
 *  once, then swinging until it rests. */
export const swing = {
  lasts: beats.end - beats.gone,
  steps: Array.from({ length: 33 }, (_, i) => {
    const s = (i / 32) * (beats.end - beats.gone);
    const thrown = Math.sin((Math.PI / 2) * Math.min(1, s / 0.05));
    return (
      thrown * Math.exp(-5 * s) * Math.cos(Math.PI * 3.6 * Math.max(0, s - 0.05)) * (1 - i / 32)
    );
  }),
};

/** Degrees and points a part is turned and moved by. */
export const still = { x: 0, y: 0, turnX: 0, turnY: 0, turn: 0, scale: 1 };

/** Where a part is drawn to until the blow, when the wave gets there, and how far it pushes. What
 *  sits `inside` another part moves with it and needs less of its own. */
export function motionOf(part: Box, button: Box, screen: Size, inside = false) {
  const reach = reachOf(button, screen);
  const [x, y] = middle(part);
  const [bx, by] = middle(button);
  const far = Math.hypot(x - bx, y - by);
  const struck = far < 1;
  const heavy = Math.max(0.4, Math.min(1, 230 / Math.sqrt(part.w * part.h)));
  const force = ((inside ? 0.5 : 1) * heavy) / (1 + (1.3 * far) / reach);
  const dx = struck ? 0 : ((x - bx) / far) * force;
  const dy = struck ? 0 : ((y - by) / far) * force;
  return {
    at: beats.gone - (beats.gone - beats.hit) * Math.max(0, 1 - far / reach) ** (1 / slowing),
    pull: { ...still, x: dx * -7, y: dy * -7, scale: struck ? 0.88 : 1 },
    push: {
      x: dx * 78,
      y: dy * 78,
      turnX: dy * 26,
      turnY: dx * -26,
      turn: (dx * dy * 12) / force,
      scale: 1 + force * (struck ? 0.18 : 0.1),
    },
  };
}
