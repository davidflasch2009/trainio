const curveOf = (shape: (x: number) => number) =>
  new Float32Array(513).map((_, i) => shape(i / 256 - 1));

/** Everything that can be heard, made on the spot and played into `out`. */
export function createInstruments(ctx: BaseAudioContext, out: AudioNode) {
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
    return osc;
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
  /** Low strokes, short and dry: the engine under the fight. */
  const bass = (at: number, note: number, peak: number) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1500, when(at));
    filter.frequency.exponentialRampToValueAtTime(180, when(at + 0.09));
    filter.connect(swell(at, peak, 0.004, 0.1));
    for (const octave of [1, 2.01]) tone("sawtooth", at, 0.1, [note * octave, note, 0.6], filter);
  };
  /** Root and fifth through an amplifier that is far too small for them, left and right. */
  const guitar = (at: number, note: number, length: number, peak: number) => {
    for (const [pan, detune] of [
      [-0.7, 0.996],
      [0.7, 1.005],
    ] as const) {
      const box = ctx.createBiquadFilter();
      box.type = "lowpass";
      box.frequency.value = 3400;
      box.connect(
        shape(
          at,
          [
            [0.006, peak],
            [length * 0.8, peak * 0.6],
            [length, 0.0001],
          ],
          pan,
        ),
      );
      const drive = ctx.createWaveShaper();
      drive.curve = crunch;
      drive.connect(box);
      const pick = ctx.createGain();
      pick.gain.value = 0.5;
      pick.connect(drive);
      for (const partial of [1, 1.4983, 2])
        tone("sawtooth", at, length, [note * partial * detune, note * partial * detune, 0.1], pick);
    }
  };
  /** The voice that sings the tune; it slides into every note and trembles on the long ones. */
  const lead = (at: number, note: number, length: number, peak: number) => {
    const voice = ctx.createBiquadFilter();
    voice.type = "lowpass";
    voice.Q.value = 2;
    voice.frequency.setValueAtTime(1800, when(at));
    voice.frequency.exponentialRampToValueAtTime(5200, when(at + 0.06));
    voice.connect(
      shape(at, [
        [0.012, peak],
        [length * 0.85, peak * 0.7],
        [length + 0.06, 0.0001],
      ]),
    );
    const tremble = ctx.createGain();
    tremble.gain.setValueAtTime(0.0001, when(at));
    tremble.gain.exponentialRampToValueAtTime(length > 0.3 ? 28 : 6, when(at + length));
    tone("sine", at, length + 0.06, [6.2, 6.2, 0.1], tremble);
    for (const [type, detune] of [
      ["sawtooth", 0.996],
      ["sawtooth", 1.004],
      ["square", 2],
    ] as const) {
      const osc = tone(type, at, length + 0.06, [note * detune * 0.94, note * detune, 0.03], voice);
      tremble.connect(osc.detune);
    }
  };
  /** Horns that announce the end of the world. */
  const horns = (at: number, notes: readonly number[], length: number, peak: number) => {
    const throat = ctx.createBiquadFilter();
    throat.type = "lowpass";
    throat.Q.value = 3;
    throat.frequency.setValueAtTime(160, when(at));
    throat.frequency.exponentialRampToValueAtTime(2600, when(at + length * 0.3));
    throat.frequency.exponentialRampToValueAtTime(240, when(at + length));
    const drive = ctx.createWaveShaper();
    drive.curve = crunch;
    drive.connect(throat).connect(swell(at, peak, 0.04, length));
    for (const note of notes)
      for (const detune of [0.993, 1, 1.008])
        tone("sawtooth", at, length, [note * detune, note * detune, 0.1], drive);
  };
  const kick = (at: number, peak: number) => {
    tone("sine", at, 0.2, [190, 44, 0.08], swell(at, peak, 0.002, 0.2));
    noise("highpass", at, 0.02, [3000, 3000, 0.7], swell(at, peak * 0.3, 0.001, 0.015));
  };
  const snare = (at: number, peak: number) => {
    tone("triangle", at, 0.12, [260, 170, 0.06], swell(at, peak * 0.7, 0.001, 0.1));
    noise("bandpass", at, 0.2, [3800, 2200, 0.5], swell(at, peak, 0.001, 0.17));
  };
  const hat = (at: number, peak: number, length = 0.05) =>
    noise("highpass", at, length, [8200, 9000, 0.8], swell(at, peak, 0.001, length, 0.3));
  /** Raw power on its way, for as long as it flows. */
  const beam = (at: number, to: number, peak: number) => {
    const length = to - at;
    const swelling = shape(at, [
      [0.03, peak],
      [length * 0.6, peak * 0.8],
      [length - 0.02, peak * 1.2],
      [length, 0.0001],
    ]);
    noise("lowpass", at, length, [900, 2600, 1], swelling);
    noise("bandpass", at, length, [2400, 5200, 2], swelling);
    const drive = ctx.createWaveShaper();
    drive.curve = crunch;
    const share = ctx.createGain();
    share.gain.value = 0.35;
    drive.connect(share).connect(swelling);
    for (const [note, wild] of [
      [55, 1.02],
      [82.6, 1.05],
      [331, 1.3],
    ] as const)
      tone("sawtooth", at, length, [note, note * wild, length], drive);
  };
  /** Whoever performs tells the time with every frame. */
  const follow = (t: number) => {
    const now = ctx.currentTime - t;
    if (Math.abs(now - start) > 0.08) start = now;
  };

  return {
    follow,
    shape,
    swell,
    tone,
    noise,
    blow,
    clash,
    dash,
    spark,
    glass,
    shing,
    pull,
    choir,
    flames,
    bass,
    guitar,
    lead,
    horns,
    kick,
    snare,
    hat,
    beam,
  };
}
