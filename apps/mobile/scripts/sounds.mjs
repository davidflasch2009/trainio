// Writes the rest sounds as WAV files for the notification channels and in-app playback:
// node apps/mobile/scripts/sounds.mjs
import { writeFileSync } from "node:fs";
import { restSounds, tonesOf, wavOf } from "../../../packages/core/src/sounds.ts";

for (const sound of [...restSounds, "warn"])
  writeFileSync(
    new URL(`../assets/sounds/rest_${sound}.wav`, import.meta.url),
    wavOf(tonesOf(sound)),
  );
