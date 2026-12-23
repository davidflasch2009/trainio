import { beats, on } from "./beats.ts";
import { createInstruments } from "./instruments.ts";

type Cue = readonly [at: number, play: (at: number) => void];

/** The same small sound `count` times within `span` seconds, dense at first. */
const shower = (
  count: number,
  from: number,
  span: number,
  play: (at: number, k: number) => void,
): Cue[] =>
  Array.from({ length: count }, (_, i) => {
    const k = (i + Math.random()) / count;
    return [from + k ** 1.6 * span, (at) => play(at, k)];
  });
/** So many semitones above the D in the middle. */
const d = (steps: number) => 293.66 * 2 ** (steps / 12);
type Notes = readonly (readonly [from: number, step: number, beats: number])[];

/** The score of the show, played into `out`: only what comes next is planned, so that no frame has
 *  to wait for the whole of it. */
export function createScore(ctx: BaseAudioContext, out: AudioNode) {
  const play = createInstruments(ctx, out);

  /** Drums in 16ths: `k` below, `s` above, `h` nothing but metal; a capital crashes. */
  const groove = (from: number, score: string): Cue[] =>
    Array.from(score.replaceAll(" ", ""), (what, i): Cue => [
      on(from + i / 4),
      (at) => {
        if ("kK".includes(what)) play.kick(at, 0.9);
        if ("sS".includes(what)) play.snare(at, 0.55);
        if (what !== ".") play.hat(at, 0.1);
        if ("KS".includes(what)) play.hat(at, 0.28, 1.3);
      },
    ]);
  const roll = (from: number, to: number): Cue[] =>
    Array.from({ length: (to - from) * 8 }, (_, i): Cue => [
      on(from + i / 8),
      (at) => play.snare(at, 0.1 + (0.4 * i) / ((to - from) * 8)),
    ]);
  const riff = (chords: Notes): Cue[] =>
    chords.flatMap(([from, step, long]): Cue[] => [
      [on(from), (at) => play.guitar(at, d(step - 24), long * 0.375, 0.17)],
      ...Array.from({ length: long * 4 }, (_, i): Cue => [
        on(from + i / 4),
        (at) => play.bass(at, d(step - 24), i % 4 ? 0.3 : 0.5),
      ]),
    ]);
  const tune = (notes: Notes): Cue[] =>
    notes.map(([from, step, long]) => [
      on(from),
      (at) => play.lead(at, d(step), long * 0.375, 0.13),
    ]);
  /** Everything breaks and falls down for a while. */
  const rumble = (at: number, length: number, peak: number): Cue => [
    at,
    (now) =>
      play.noise(
        "lowpass",
        now,
        length,
        [1900, 130, 0.6],
        play.shape(now, [
          [0.05, peak],
          [length * 0.5, peak * 0.4],
          [length, 0.0001],
        ]),
      ),
  ];

  const cues: readonly Cue[] = [
    [beats.strike, (at) => play.blow(at, 1)],
    [beats.strike, (at) => play.clash(at, 620)],
    ...shower(10, beats.strike + 0.02, 0.24, (at) => play.glass(at, 0.05)),
    [0.2, (at) => play.pull(at, beats.dark, [55, 82.4, 110], 0.3)],
    [0.6, (at) => play.shing(at, 1760, 0.1)],
    [0.75, (at) => play.shing(at, 1245, 0.1)],
    [0.7, (at) => play.pull(at, beats.boom, [36.7, 73.4, 110], 0.4)],

    [beats.boom, (at) => play.blow(at, 1.5)],
    [beats.boom + 0.09, (at) => play.blow(at, 0.7, 0.4)],
    rumble(beats.boom, 1.5, 0.8),
    ...shower(24, beats.boom + 0.1, 0.8, (at) => play.spark(at, 0.18)),
    ...groove(0, "K..... k.s.kks. k.s.kks. k.s.k.s. k.s.kks. k.s."),
    ...riff([
      [0, 0, 1.5],
      [1.5, 0, 2.5],
      [4, 8, 2],
      [6, 10, 2],
      [8, 0, 2.5],
    ]),
    ...tune([
      [1.5, 7, 0.5],
      [2, 12, 1],
      [3, 10, 0.5],
      [3.5, 12, 0.5],
      [4, 15, 1],
      [5, 14, 0.5],
      [5.5, 12, 0.5],
      [6, 14, 1],
      [7, 10, 0.5],
      [7.5, 5, 0.5],
      [8, 7, 1],
      [9, 12, 0.5],
      [9.5, 15, 0.5],
      [10, 17, 0.5],
      [10.5, 19, 1.9],
    ]),
    ...beats.crossings.flatMap((hit, i): Cue[] => [
      [hit - 0.22, (at) => play.dash(at, 0.22, 0.6, i % 2 ? 0.8 : -0.8)],
      [hit, (at) => play.blow(at, 0.85)],
      [hit, (at) => play.clash(at, [540, 660, 780][i] ?? 600)],
    ]),
    ...beats.blows.flatMap((hit, i): Cue[] => [
      [hit - 0.1, (at) => play.dash(at, 0.1, 0.35, i % 2 ? 0.6 : -0.6)],
      [
        hit,
        (at) =>
          play.blow(
            at,
            [0.4, 0.5, 0.3, 0.6, 0.35, 0.9, 0.65, 0.35, 0.8, 1][i] ?? 0.5,
            i % 2 ? 0.3 : -0.3,
          ),
      ],
      ...shower(4, hit + 0.02, 0.14, (at) => play.spark(at, 0.12)),
    ]),

    [beats.clash, (at) => play.blow(at, 1.4)],
    [beats.clash, (at) => play.clash(at, 330)],
    [beats.clash, (at) => play.beam(at, beats.barrage, 0.12)],
    [beats.clash, (at) => play.pull(at, beats.barrage, [73.4, 110, 155.6], 0.35)],
    ...roll(10.5, 12.5),
    ...beats.flurry.map((hit, i): Cue => [
      hit,
      (at) => play.blow(at, 0.32 + (i % 3) * 0.06, i % 2 ? 0.6 : -0.6),
    ]),
    ...groove(12.5, "kkskkksS.k"),
    [beats.broken, (at) => play.blow(at, 0.9)],
    [beats.kick - 0.12, (at) => play.dash(at, 0.12, 0.7, 0)],
    [beats.kick, (at) => play.blow(at, 1.5)],

    [
      beats.kick + 0.05,
      (at) => {
        const length = beats.slam - beats.kick - 0.05;
        const wind = play.shape(at, [
          [0.1, 0.12],
          [length - 0.02, 0.4],
          [length, 0.0001],
        ]);
        play.tone("sine", at, length, [1500, 190, length], wind);
        play.noise("bandpass", at, length, [2600, 500, 1.4], wind);
      },
    ],
    ...beats.spires.flatMap((hit, i): Cue[] => [
      [hit, (at) => play.blow(at, 1, [-0.4, 0.4, 0][i])],
      rumble(hit, 0.5, 0.5),
    ]),
    [beats.slam, (at) => play.blow(at, 1.6)],
    [beats.slam + 0.05, (at) => play.blow(at, 0.9)],
    rumble(beats.slam, 1.9, 1),
    ...shower(26, beats.slam + 0.15, 1.1, (at) => play.spark(at, 0.1)),

    ...beats.throbs.flatMap((hit, i): Cue[] => [
      [hit, (at) => play.kick(at, 0.8 + i * 0.1)],
      [hit, (at) => play.horns(at, [36.7, 73.4], 0.36, 0.12 + i * 0.05)],
    ]),
    [beats.rise, (at) => play.choir(at, beats.blaze - at, 0.9, [d(-12), d(-5)], 0.35)],
    [on(21), (at) => play.pull(at, beats.blaze, [73.4, 110, 146.8], 0.4)],
    ...shower(20, beats.rise + 0.4, 0.9, (at, k) => play.spark(at, 0.05 + k * 0.1)),

    [beats.blaze, (at) => play.blow(at, 1.5)],
    [beats.blaze + 0.09, (at) => play.blow(at, 0.8)],
    rumble(beats.blaze, 1.2, 0.8),
    [beats.blaze, (at) => play.flames(at, beats.gaze, 0.5)],
    [
      beats.blaze,
      (at) => play.choir(at, beats.gaze - at + 0.2, 0.05, [d(-4), d(3), d(8), d(12)], 0.7),
    ],
    ...groove(22.5, "K..kS..kkk"),
    ...riff([
      [22.5, 8, 1],
      [23.5, 10, 1.5],
    ]),
    ...tune([
      [22.5, 15, 1],
      [23.5, 19, 1.4],
    ]),

    [beats.gaze, (at) => play.shing(at, 1760, 0.12)],
    [beats.gaze + 0.16, (at) => play.horns(at, [d(-23), d(-24)], 0.55, 0.28)],
    [beats.stare, (at) => play.shing(at, 2637, 0.1)],
    [beats.stare, (at) => play.pull(at, beats.blitz, [110, 146.8, 220], 0.3)],
    ...beats.hits.flatMap((hit, i): Cue[] => [
      [hit - 0.094, (at) => play.dash(at, 0.09, 0.7, i % 2 ? 0.8 : -0.8)],
      [hit, (at) => play.blow(at, 0.75 + i * 0.05, i % 2 ? -0.4 : 0.4)],
      ...shower(5, hit + 0.01, 0.12, (at) => play.spark(at, 0.14)),
    ]),
    ...groove(27, "kkskkkskkkskksss"),
    ...riff([
      [27, 0, 1],
      [28, 3, 1],
      [29, 5, 1],
      [30, 8, 0.5],
      [30.5, 10, 0.5],
    ]),
    ...tune([0, 3, 7, 10, 12, 15, 17, 19].map((step, i) => [27 + i / 2, step, 0.5])),
    [beats.launch, (at) => play.blow(at, 1.5)],
    [beats.launch, (at) => play.guitar(at, d(-24), 0.36, 0.2)],
    [
      beats.launch + 0.02,
      (at) => play.tone("sine", at, 0.4, [240, 2400, 0.38], play.swell(at, 0.16, 0.02, 0.4)),
    ],

    [beats.charge, (at) => play.horns(at, [d(-24), d(-23), d(-17)], 0.6, 0.5)],
    [beats.charge, (at) => play.pull(at, beats.answer, [41.2, 61.7, 65.4], 0.35)],
    [beats.answer, (at) => play.pull(at, beats.fire, [146.8, 220, 293.7], 0.5)],
    [beats.answer, (at) => play.flames(at, beats.fire, 0.4)],
    ...shower(24, beats.answer, 0.55, (at, k) => play.spark(at, 0.06 + k * 0.12)),
    ...roll(34, 35),

    [beats.fire, (at) => play.blow(at, 1.6)],
    [beats.fire + 0.06, (at) => play.blow(at, 1)],
    [beats.fire, (at) => play.beam(at, beats.silence, 0.3)],
    [beats.fire, (at) => play.choir(at, beats.silence - at, 0.08, [d(0), d(7), d(12), d(15)], 0.6)],
    [beats.meet, (at) => play.blow(at, 1.4)],
    ...groove(35, "K... k.s.kks. k.s.kks.ss"),
    ...riff([
      [35, 0, 1],
      [36, 8, 1],
      [37, 3, 1],
      [38, 10, 1],
      [39, 8, 0.5],
      [39.5, 10, 0.5],
      [40, 12, 0.5],
    ]),
    ...tune([
      [35.5, 19, 0.5],
      [36, 24, 1],
      [37, 22, 0.5],
      [37.5, 24, 0.5],
      [38, 27, 1],
      [39, 26, 0.5],
      [39.5, 24, 0.5],
      [40, 31, 0.5],
    ]),
    ...shower(30, beats.meet, 1.8, (at) => play.spark(at, 0.12)),
    [beats.surge, (at) => play.blow(at, 1.2)],

    [
      beats.silence,
      (at) => play.tone("sine", at, 0.3, [3520, 3520, 0.1], play.swell(at, 0.05, 0.03, 0.3)),
    ],
    [beats.nova, (at) => play.blow(at, 1.7)],
    [beats.nova + 0.07, (at) => play.blow(at, 1.3, 0.3)],
    [beats.nova + 0.2, (at) => play.blow(at, 1, -0.4)],
    rumble(beats.nova, 2.4, 1.2),
    [beats.nova, (at) => play.choir(at, 1.5, 0.05, [d(-12), d(-5), d(0), d(4)], 0.7)],
    [beats.nova, (at) => play.guitar(at, d(-24), 1.1, 0.2)],

    [beats.dive, (at) => play.pull(at, beats.smash, [146.8, 220], 0.4)],
    [beats.dive, (at) => play.dash(at, beats.smash - at, 0.5, 0)],
    ...roll(44, 45.5),
    [beats.smash, (at) => play.blow(at, 1.6)],
    [beats.smash, (at) => play.clash(at, 410)],
    ...shower(18, beats.smash + 0.02, 0.45, (at) => play.glass(at, 0.07)),

    [beats.shatter, (at) => play.blow(at, 0.7)],
    [
      beats.shatter,
      (at) => play.noise("highpass", at, 0.5, [2400, 6500, 0.8], play.swell(at, 0.35, 0.003, 0.5)),
    ],
    ...shower(48, beats.shatter, 1.1, (at, k) => play.glass(at, 0.13 * (1 - k * 0.8))),
    [
      beats.shatter + 0.04,
      (at) => play.choir(at, 3.6, 0.12, [d(-12), d(-5), d(0), d(4), d(7)], 0.45),
    ],
    ...[12, 16, 19, 24].map((step, i): Cue => [
      beats.shatter + 0.22 + i * 0.094,
      (at) =>
        play.tone("triangle", at, 1.8, [d(step), d(step), 0.1], play.swell(at, 0.1, 0.004, 1.8)),
    ]),
  ];
  const ahead = cues.toSorted(([a], [b]) => a - b);
  let next = 0;
  /** Whoever performs it tells the time with every frame. */
  return (t: number) => {
    play.follow(t);
    for (let cue = ahead[next]; cue && cue[0] < t + 0.15; cue = ahead[++next])
      if (cue[0] > t - 0.05) cue[1](cue[0]);
  };
}
