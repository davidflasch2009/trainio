import type { Settings } from "@trainio/core/settings";
import { motionFull } from "./ui.tsx";

const load = {
  off: null,
  wave: () => import("./wave.ts"),
  fight: () => import("./finale/finale.ts"),
};

/** The animation picked for the end of a workout, or null where none may play. */
export const finaleOf = async (settings: Settings) =>
  (motionFull(settings) && (await load[settings.finale]?.().catch(() => null))) || null;
