import { beats } from "./beats.ts";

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

const curveOf = (shape: (x: number) => number) =>
  new Float32Array(513).map((_, i) => shape(i / 256 - 1));

/** The score of the show, played into `out`. Whoever performs it tells the time with every frame:
 *  only what comes next is planned, so that no frame has to wait for the whole of it. */
export function createScore(ctx: BaseAudioContext, out: AudioNode) {
  const rate = ctx.sampleRate;
  let start = -Infinity;
  const when = (at: number) => Math.max(ctx.currentTime, start + at);

  const hiss = ctx.createBuffer(1, rate * 2, rate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const hall = ctx.createBuffer(2, rate * 2, rate);
  for (const side of [0, 1]) {
    const wave = hall.getChannelData(side);
    for (let i = 0; i < wave.length; i++)
      wave[i] = (Math.random() * 2 - 1) * (1 - i / wave.length) ** 3.2;
  }
  const crunch = curveOf((x) => Math.tanh(x * 3.4));

  // However much comes together, it never gets louder than the last curve lets it.
  const limit = ctx.createWaveShaper();
  limit.curve = curveOf((x) => Math.tanh(x * 1.5));
  limit.connect(out);
  const mix = ctx.createDynamicsCompressor();
  mix.threshold.value = -18;
  mix.ratio.value = 5;
  mix.attack.value = 0.003;
  mix.release.value = 0.14;
  mix.connect(limit);
  const room = ctx.createConvolver();
  room.buffer = hall;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  room.connect(wet).connect(mix);

  /** A gain that goes from one level to the next; everything runs through one. */
  const shape = (
    at: number,
    levels: readonly (readonly [after: number, level: number])[],
    pan = 0,
  ) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when(at));
    for (const [after, level] of levels)
      gain.gain.exponentialRampToValueAtTime(level, when(at + after));
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    gain.connect(side).connect(mix);
    side.connect(room);
    return gain;
  };
  const swell = (at: number, peak: number, attack: number, length: number, pan = 0) =>
    shape(
      at,
      [
        [attack, peak],
        [length, 0.0001],
      ],
      pan,
    );
  /** Grows from the first moment on and stops dead after `length`. */
  const rise = (at: number, peak: number, length: number) =>
    shape(at, [
      [length * 0.12, peak * 0.2],
      [length - 0.02, peak],
      [length, 0.0001],
    ]);
  const tone = (
    type: OscillatorType,
    at: number,
    length: number,
    pitch: readonly [from: number, to: number, glide: number],
    to: AudioNode,
  ) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(pitch[0], when(at));
    osc.frequency.exponentialRampToValueAtTime(pitch[1], when(at + pitch[2]));
    osc.connect(to);
    osc.start(when(at));
    osc.stop(when(at + length));
  };
  const noise = (
    type: BiquadFilterType,
    at: number,
    length: number,
    sweep: readonly [from: number, to: number, q: number],
    to: AudioNode,
  ) => {
    const source = ctx.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = sweep[2];
    filter.frequency.setValueAtTime(sweep[0], when(at));
    filter.frequency.exponentialRampToValueAtTime(sweep[1], when(at + length));
    source.connect(filter).connect(to);
    source.start(when(at), Math.random());
    source.stop(when(at + length));
  };

  /** A fist: the crack, the body that drops to the floor and the air it throws up. */
  const blow = (at: number, force: number, pan = 0) => {
    const long = 0.1 + force * 1.3;
    const drive = ctx.createWaveShaper();
    drive.curve = crunch;
    drive.connect(swell(at, 0.6 * force, 0.004, long, pan));
    tone("sine", at, long, [150 + force * 50, 40, 0.09 + force * 0.13], drive);
    noise("lowpass", at, long, [5200, 90, 0.7], swell(at, 0.75 * force, 0.003, long * 0.8, pan));
    noise("bandpass", at, 0.12, [2100, 600, 1.1], swell(at, 1.1 * force, 0.001, 0.12, pan));
    noise("highpass", at, 0.05, [2600, 4200, 0.7], swell(at, 0.5 * force, 0.001, 0.045, pan));
  };
  const clash = (at: number, root: number) => {
    const ring = swell(at, 0.07, 0.002, 0.42);
    for (const partial of [1, 1.47, 2.09, 2.56, 3.71])
      tone("square", at, 0.42, [root * partial, root * partial * 0.985, 0.4], ring);
  };
  /** Something too fast to see: it chirps where it vanishes and tears the air on its way. */
  const dash = (at: number, length: number, peak: number, pan: number) => {
    tone("sine", at, 0.09, [900, 3600, 0.07], swell(at, peak * 0.25, 0.01, 0.09, -pan));
    noise(
      "bandpass",
      at,
      length,
      [260, 4200, 1.6],
      swell(at, peak, length * 0.85, length + 0.03, pan),
    );
  };
  const spark = (at: number, peak: number) =>
    noise(
      "highpass",
      at,
      0.04,
      [3000 + Math.random() * 4000, 7000, 3],
      swell(at, peak, 0.001, 0.012 + Math.random() * 0.03, Math.random() * 1.6 - 0.8),
    );
  const glass = (at: number, peak: number) => {
    const pitch = 2200 * 2 ** (Math.random() * 1.9);
    tone(
      "sine",
      at,
      0.3,
      [pitch, pitch * 0.997, 0.2],
      swell(at, peak, 0.001, 0.06 + Math.random() * 0.22, Math.random() * 1.6 - 0.8),
    );
  };
  /** A blade drawn, an eye that flashes: a scrape upwards that rings on. */
  const shing = (at: number, root: number, peak: number) => {
    noise("bandpass", at, 0.2, [root, root * 3.4, 5], swell(at, peak * 5, 0.07, 0.2));
    const ring = swell(at + 0.03, peak, 0.012, 0.8);
    for (const partial of [1, 1.51, 2.24, 2.83])
      tone("sine", at + 0.03, 0.8, [root * partial * 0.96, root * partial, 0.06], ring);
  };
  /** Everything is drawn in, louder and an octave higher. */
  const pull = (at: number, to: number, notes: readonly number[], peak: number) => {
    const length = to - at;
    const gain = rise(at, peak, length);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(140, when(at));
    filter.frequency.exponentialRampToValueAtTime(5200, when(to));
    filter.connect(gain);
    for (const note of notes)
      for (const detune of [0.994, 1.006])
        tone("sawtooth", at, length, [note * detune, note * detune * 2, length], filter);
    noise("bandpass", at, length, [300, 6400, 1.2], gain);
  };
  /** Many voices on an open "a", a little out of tune as people are. */
  const choir = (
    at: number,
    length: number,
    attack: number,
    notes: readonly number[],
    peak: number,
  ) => {
    const mouth = swell(at, peak, attack, length);
    const chest = ctx.createGain();
    for (const [pitch, q, loud] of [
      [750, 4, 1],
      [1200, 6, 0.7],
      [2700, 7, 0.4],
    ] as const) {
      const throat = ctx.createBiquadFilter();
      throat.type = "bandpass";
      throat.frequency.value = pitch;
      throat.Q.value = q;
      const share = ctx.createGain();
      share.gain.value = loud;
      chest.connect(throat).connect(share).connect(mouth);
    }
    for (const note of notes)
      for (const detune of [0.992, 1, 1.007])
        tone("sawtooth", at, length, [note * detune * 0.98, note * detune, 0.09], chest);
  };
  /** The flames around him flutter faster and faster. */
  const flames = (at: number, to: number, peak: number) => {
    const length = to - at;
    const flutter = ctx.createGain();
    flutter.gain.value = 0.6;
    const depth = ctx.createGain();
    depth.gain.value = 0.4;
    depth.connect(flutter.gain);
    tone("triangle", at, length, [9, 21, length], depth);
    flutter.connect(rise(at, peak, length));
    noise("bandpass", at, length, [260, 1500, 0.8], flutter);
    noise("lowpass", at, length, [150, 480, 1], flutter);
  };
  /** The engine under the fight: short low strokes, one semitone up now and then. */
  const gallop = (at: number, note: number, peak: number) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1500, when(at));
    filter.frequency.exponentialRampToValueAtTime(180, when(at + 0.09));
    filter.connect(swell(at, peak, 0.004, 0.1));
    for (const octave of [1, 2.01]) tone("sawtooth", at, 0.1, [note * octave, note, 0.6], filter);
  };

  const cues: readonly Cue[] = [
    [beats.strike, (at) => blow(at, 0.9)],
    [beats.strike, (at) => clash(at, 620)],
    ...shower(10, beats.strike + 0.02, 0.24, (at) => glass(at, 0.05)),
    [0.2, (at) => pull(at, beats.hush, [55, 82.4, 110], 0.3)],
    [beats.hush, (at) => tone("sine", at, 0.12, [5200, 5200, 0.1], swell(at, 0.03, 0.01, 0.12))],

    [beats.boom, (at) => blow(at, 1.3)],
    [beats.boom + 0.06, (at) => blow(at, 0.7, 0.4)],
    [beats.boom + 0.14, (at) => blow(at, 0.5, -0.5)],
    [
      beats.boom + 0.02,
      (at) => {
        const roar = shape(at, [
          [0.05, 0.9],
          [0.8, 0.4],
          [1.5, 0.0001],
        ]);
        noise("lowpass", at, 1.5, [1900, 160, 0.6], roar);
      },
    ],
    ...shower(30, beats.boom + 0.12, 0.8, (at) => spark(at, 0.2)),

    ...Array.from({ length: 20 }, (_, i): Cue => {
      const climb = Math.max(0, i - 14);
      return [
        beats.duel + i * 0.1,
        (at) => gallop(at, 73.4 * 2 ** (climb / 12), i % 4 ? 0.45 : 0.7),
      ];
    }),
    ...beats.hits.flatMap((hit, i): Cue[] => [
      [hit - 0.24, (at) => dash(at, 0.24, 0.6, i % 2 ? 0.8 : -0.8)],
      [hit, (at) => blow(at, 0.8 + i * 0.08)],
      [hit, (at) => clash(at, [540, 660, 780][i] ?? 600)],
      ...shower(6, hit + 0.02, 0.16, (at) => spark(at, 0.14)),
    ]),
    ...Array.from({ length: 12 }, (_, i): Cue => [
      beats.barrage + i * 0.042,
      (at) => blow(at, 0.3 + (i % 3) * 0.07, i % 2 ? 0.6 : -0.6),
    ]),

    [beats.power, (at) => pull(at, beats.blaze, [73.4, 110, 146.8], 0.4)],
    [beats.power, (at) => flames(at, beats.stare, 0.5)],
    ...shower(30, beats.power + 0.1, 1, (at, k) => spark(at, 0.08 + k * 0.1)),
    [beats.blaze, (at) => blow(at, 1.1)],
    [beats.blaze, (at) => choir(at, beats.stare - at, 0.05, [146.8, 220, 293.7, 349.2], 0.8)],
    [beats.blaze + 0.05, (at) => pull(at, beats.stare, [146.8, 220, 293.7], 0.2)],

    [beats.stare, (at) => shing(at, 1760, 0.13)],
    [beats.stare + 0.13, (at) => shing(at, 1245, 0.11)],
    [beats.shock - 0.12, (at) => shing(at, 2637, 0.08)],
    [beats.shock, (at) => blow(at, 0.5)],
    [beats.shock, (at) => choir(at, 0.3, 0.006, [233.1, 246.9, 349.2, 370], 0.6)],

    [beats.rush, (at) => pull(at, beats.smash, [146.8, 220], 0.4)],
    [beats.rush, (at) => dash(at, beats.smash - at, 0.5, 0)],
    [beats.smash, (at) => blow(at, 1.5)],
    [beats.smash, (at) => clash(at, 410)],
    ...shower(16, beats.smash + 0.02, 0.36, (at) => glass(at, 0.07)),
    [beats.smash + 0.17, (at) => blow(at, 0.7)],

    [beats.shatter, (at) => blow(at, 0.6)],
    [
      beats.shatter,
      (at) => noise("highpass", at, 0.5, [2400, 6500, 0.8], swell(at, 0.35, 0.003, 0.5)),
    ],
    ...shower(48, beats.shatter, 1.1, (at, k) => glass(at, 0.13 * (1 - k * 0.8))),
    [beats.shatter + 0.04, (at) => choir(at, 3.6, 0.12, [146.8, 220, 293.7, 370, 440], 0.45)],
    ...[587.3, 740, 880, 1174.7].map((pitch, i): Cue => [
      beats.shatter + 0.22 + i * 0.09,
      (at) => tone("triangle", at, 1.8, [pitch, pitch, 0.1], swell(at, 0.1, 0.004, 1.8)),
    ]),
  ];
  const ahead = cues.toSorted(([a], [b]) => a - b);
  let next = 0;
  return (t: number) => {
    const now = ctx.currentTime - t;
    if (Math.abs(now - start) > 0.08) start = now;
    for (let cue = ahead[next]; cue && cue[0] < t + 0.15; cue = ahead[++next])
      if (cue[0] > t - 0.05) cue[1](cue[0]);
  };
}
