export const restSounds = ["beep", "double", "gong", "bell"] as const;
export type Sound = (typeof restSounds)[number] | "warn";

/** A sine tone: frequency in Hz, start and length in seconds, peak volume. */
export type Tone = readonly [freq: number, delay: number, length: number, volume: number];

export const tonesOf = (sound: Sound): readonly Tone[] => {
  if (sound === "double")
    return [
      [988, 0, 0.14, 0.3],
      [988, 0.2, 0.14, 0.3],
    ];
  if (sound === "gong")
    return [
      [196, 0, 1.6, 0.35],
      [392, 0, 1.2, 0.12],
      [588, 0, 0.8, 0.06],
    ];
  if (sound === "bell")
    return [
      [1318, 0, 1.0, 0.25],
      [2637, 0, 0.6, 0.08],
      [1976, 0.02, 0.8, 0.06],
    ];
  if (sound === "warn") return [[1046, 0, 0.12, 0.16]];
  return [
    [880, 0, 0.17, 0.3],
    [880, 0.2, 0.17, 0.3],
    [1320, 0.4, 0.17, 0.3],
  ];
};

const floor = 0.0001;
const attack = 0.015;

/** The tones as a 16-bit mono WAV file, each shaped like the web app's oscillator: an
 *  exponential rise over 15 ms, then an exponential fall to silence at its end. */
export function wavOf(tones: readonly Tone[], rate = 16000) {
  const seconds = Math.max(...tones.map(([, delay, length]) => delay + length)) + 0.03;
  const count = Math.ceil(seconds * rate);
  const bytes = new Uint8Array(44 + count * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[at + i] = text.charCodeAt(i);
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    const time = i / rate;
    let sample = 0;
    for (const [freq, delay, length, volume] of tones) {
      const t = time - delay;
      if (t < 0 || t > length) continue;
      const gain =
        t < attack
          ? floor * (volume / floor) ** (t / attack)
          : volume * (floor / volume) ** ((t - attack) / (length - attack));
      sample += gain * Math.sin(2 * Math.PI * freq * t);
    }
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true);
  }
  return bytes;
}
