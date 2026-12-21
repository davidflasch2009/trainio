import type { Sound } from "@trainio/core/sounds";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";

/** The files `scripts/sounds.mjs` renders from `@trainio/core/sounds`. */
const files: Record<Sound, number> = {
  beep: require("../assets/sounds/rest_beep.wav"),
  double: require("../assets/sounds/rest_double.wav"),
  gong: require("../assets/sounds/rest_gong.wav"),
  bell: require("../assets/sounds/rest_bell.wav"),
  warn: require("../assets/sounds/rest_warn.wav"),
};
const players = new Map<Sound, AudioPlayer>();

export function playSound(sound: Sound) {
  let player = players.get(sound);
  if (!player) {
    player = createAudioPlayer(files[sound]);
    players.set(sound, player);
  }
  const ready = player;
  void ready.seekTo(0).then(() => ready.play());
}
