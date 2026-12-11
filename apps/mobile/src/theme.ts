import { useSyncExternalStore } from "react";
import { useColorScheme } from "react-native";
import { schemeOf } from "@trainio/core/settings";
import { useModel } from "./store.ts";

/** The default design's tokens from `css/tokens.css`, light and dark. */
const palettes = {
  dark: {
    scheme: "dark",
    bg: "#0c111c",
    surface: "#151b2a",
    surface2: "#1d2436",
    surface3: "#283044",
    border: "#222a3d",
    borderStrong: "#343d55",
    text: "#f2eee3",
    textDim: "#b3b1ac",
    textFaint: "#9b9a97",
    accent: "#ece6d3",
    accentText: "#e8e1cb",
    accentInk: "#111726",
    accentSoft: "rgba(236, 230, 211, 0.11)",
    danger: "#f2555a",
    success: "#e8e1cb",
    gold: "#d6b25e",
    series: [
      "#3987e5",
      "#d95926",
      "#199e70",
      "#c98500",
      "#d55181",
      "#008300",
      "#9085e9",
      "#e66767",
    ],
  },
  light: {
    scheme: "light",
    bg: "#f2f4f8",
    surface: "#ffffff",
    surface2: "#ebeef4",
    surface3: "#dde1ea",
    border: "#dfe3eb",
    borderStrong: "#c5cbd8",
    text: "#111726",
    textDim: "#4d5567",
    textFaint: "#5c6478",
    accent: "#1b2848",
    accentText: "#1b2848",
    accentInk: "#ffffff",
    accentSoft: "rgba(27, 40, 72, 0.07)",
    danger: "#c8383e",
    success: "#1b2848",
    gold: "#8a6614",
    series: [
      "#2a78d6",
      "#eb6834",
      "#1baf7a",
      "#eda100",
      "#e87ba4",
      "#008300",
      "#4a3aa7",
      "#e34948",
    ],
  },
} as const;
export type Palette = (typeof palettes)["dark" | "light"];

/** The default design's corner factor (`--rs`). */
export const rs = 0.62;
export const radius = 14 * rs;

/** The hour, for the mode "Uhrzeit"; it is checked once a minute. */
const hour = {
  get: () => new Date().getHours(),
  subscribe: (listener: () => void) => {
    const timer = setInterval(listener, 60_000);
    return () => clearInterval(timer);
  },
};

/** The palette of the mode the settings and the system choose. */
export function usePalette(): Palette {
  const system = useColorScheme();
  const { settings } = useModel();
  const now = useSyncExternalStore(hour.subscribe, hour.get);
  return palettes[schemeOf(settings.theme, system !== "light", now)];
}
