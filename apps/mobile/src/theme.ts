import { useSyncExternalStore } from "react";
import { useColorScheme, type ViewStyle } from "react-native";
import { lookColors, radiusFactors } from "@trainio/core/look";
import { schemeOf, type Settings } from "@trainio/core/settings";
import { useModel } from "./store.ts";

type Colors = {
  bg: string;
  surface: string;
  surface2: string;
  surface3: string;
  border: string;
  borderStrong: string;
  text: string;
  textDim: string;
  textFaint: string;
  accent: string;
  accentText: string;
  accentInk: string;
  accentSoft: string;
  danger: string;
  success: string;
  gold: string;
  series: readonly string[];
};

/** The chart series of light and dark, as `[data-theme]` sets `--c1` … `--c8`. */
const seriesDark = [
  "#3987e5",
  "#d95926",
  "#199e70",
  "#c98500",
  "#d55181",
  "#008300",
  "#9085e9",
  "#e66767",
];
const seriesLight = [
  "#2a78d6",
  "#eb6834",
  "#1baf7a",
  "#eda100",
  "#e87ba4",
  "#008300",
  "#4a3aa7",
  "#e34948",
];
/** Fokus and Schlicht chart in black, white and grey only. */
const greysDark = [
  "#ffffff",
  "#9e9e9e",
  "#626262",
  "#d6d6d6",
  "#7d7d7d",
  "#474747",
  "#bdbdbd",
  "#8c8c8c",
];
const greysLight = [
  "#0a0a0a",
  "#6e6e6e",
  "#a8a8a8",
  "#3d3d3d",
  "#8a8a8a",
  "#c6c6c6",
  "#525252",
  "#b3b3b3",
];

/** Balance's chart greys: Push, Pull and Legs evenly stepped, "Andere" (`textFaint`) between. */
const balanceDark = [
  "#f5f5f5",
  "#b0b0b0",
  "#5e5e5e",
  "#d6d6d6",
  "#7d7d7d",
  "#474747",
  "#c4c4c4",
  "#969696",
];
const balanceLight = [
  "#1d1d1f",
  "#4a4a4a",
  "#a0a0a0",
  "#333333",
  "#888888",
  "#c6c6c6",
  "#5e5e5e",
  "#b3b3b3",
];

/** The mobile app's designs, with their tokens from `css/tokens.css`; `archive/designs` keeps the
 *  former ones. The first is the default. */
const designs = {
  balance: {
    rs: 1.15,
    dark: {
      bg: "#000000",
      surface: "#111112",
      surface2: "#1e1e20",
      surface3: "#333336",
      border: "#222222",
      borderStrong: "#3a3a3c",
      text: "#f5f5f5",
      textDim: "#bcbcbc",
      textFaint: "#878787",
      accent: "#f5f5f5",
      accentText: "#f5f5f5",
      accentInk: "#000000",
      accentSoft: "rgba(255, 255, 255, 0.08)",
      danger: "#ff453a",
      success: "#f5f5f5",
      gold: "#d6b25e",
      series: balanceDark,
    },
    light: {
      bg: "#ffffff",
      surface: "#f4f4f4",
      surface2: "#e8e8e8",
      surface3: "#d4d4d4",
      border: "#e4e4e4",
      borderStrong: "#c4c4c4",
      text: "#1d1d1f",
      textDim: "#464646",
      textFaint: "#757575",
      accent: "#1f1f1f",
      accentText: "#1f1f1f",
      accentInk: "#ffffff",
      accentSoft: "rgba(0, 0, 0, 0.06)",
      danger: "#d10115",
      success: "#1d1d1f",
      gold: "#8a6614",
      series: balanceLight,
    },
  },
  pure: {
    rs: 1.15,
    dark: {
      bg: "#000000",
      surface: "#161618",
      surface2: "#232326",
      surface3: "#2f2f33",
      border: "#262629",
      borderStrong: "#3a3a3e",
      text: "#f5f5f7",
      textDim: "#a1a1a6",
      textFaint: "#8c8c90",
      accent: "#0973de",
      accentText: "#4da3ff",
      accentInk: "#ffffff",
      accentSoft: "rgba(10, 132, 255, 0.16)",
      danger: "#ff453a",
      success: "#30d158",
      gold: "#d6b25e",
      series: seriesDark,
    },
    light: {
      bg: "#ffffff",
      surface: "#f5f5f7",
      surface2: "#e9e9ed",
      surface3: "#dcdce1",
      border: "#e2e2e7",
      borderStrong: "#c7c7cc",
      text: "#1d1d1f",
      textDim: "#67676b",
      textFaint: "#67676b",
      accent: "#0071e3",
      accentText: "#0065ca",
      accentInk: "#ffffff",
      accentSoft: "rgba(0, 113, 227, 0.09)",
      danger: "#d10115",
      success: "#237638",
      gold: "#8a6614",
      series: seriesLight,
    },
  },
  fokus: {
    rs: 1,
    dark: {
      bg: "#000000",
      surface: "#0e0e0e",
      surface2: "#1a1a1a",
      surface3: "#262626",
      border: "#1c1c1c",
      borderStrong: "#333333",
      text: "#f5f5f5",
      textDim: "#8e8e8e",
      textFaint: "#848484",
      accent: "#ffffff",
      accentText: "#ffffff",
      accentInk: "#000000",
      accentSoft: "rgba(255, 255, 255, 0.08)",
      danger: "#ff5a5a",
      success: "#3fcf86",
      gold: "#d6b25e",
      series: greysDark,
    },
    light: {
      bg: "#f2f2f2",
      surface: "#ffffff",
      surface2: "#f0f0f0",
      surface3: "#e2e2e2",
      border: "#e6e6e6",
      borderStrong: "#c4c4c4",
      text: "#0a0a0a",
      textDim: "#6b6b6b",
      textFaint: "#6b6b6b",
      accent: "#0a0a0a",
      accentText: "#0a0a0a",
      accentInk: "#ffffff",
      accentSoft: "rgba(0, 0, 0, 0.06)",
      danger: "#ce2929",
      success: "#157a46",
      gold: "#8a6614",
      series: greysLight,
    },
  },
  schlicht: {
    rs: 1,
    dark: {
      bg: "#000000",
      surface: "#000000",
      surface2: "#1a1a1a",
      surface3: "#262626",
      border: "#1c1c1c",
      borderStrong: "#333333",
      text: "#ffffff",
      textDim: "#8e8e8e",
      textFaint: "#848484",
      accent: "#ffffff",
      accentText: "#ffffff",
      accentInk: "#000000",
      accentSoft: "rgba(255, 255, 255, 0.08)",
      danger: "#ff5a5a",
      success: "#3fcf86",
      gold: "#d6b25e",
      series: greysDark,
    },
    light: {
      bg: "#ffffff",
      surface: "#ffffff",
      surface2: "#f0f0f0",
      surface3: "#e2e2e2",
      border: "#e6e6e6",
      borderStrong: "#c4c4c4",
      text: "#000000",
      textDim: "#6b6b6b",
      textFaint: "#6b6b6b",
      accent: "#000000",
      accentText: "#000000",
      accentInk: "#ffffff",
      accentSoft: "rgba(0, 0, 0, 0.06)",
      danger: "#ce2929",
      success: "#157a46",
      gold: "#8a6614",
      series: greysLight,
    },
  },
} satisfies Record<string, { rs: number; dark: Colors; light: Colors }>;
export type MobileDesign = keyof typeof designs;
export const mobileDesigns = Object.keys(designs).filter((d): d is MobileDesign => d in designs);

export type Palette = Colors & {
  scheme: "dark" | "light";
  design: MobileDesign;
  /** The design's corner factor (`--rs`) and the card radius it gives. */
  rs: number;
  radius: number;
  /** A card: Pure and Balance drop the border, Schlicht the surface (only a line under it). */
  card: ViewStyle;
  /** The main button: Pure in black and white, Balance outlined, the others in the accent; an own
   *  accent fills it everywhere. */
  btn: ViewStyle;
  btnFg: string;
};

type Look = Pick<Settings, "radius" | "contrast"> & { accent: unknown };

const paletteOf = (design: MobileDesign, scheme: "dark" | "light", look: Look): Palette => {
  const d = designs[design];
  const colors = lookColors(d[scheme], scheme, look.accent, look.contrast);
  const rs = look.radius === "auto" ? d.rs : radiusFactors[look.radius];
  const radius = 14 * rs;
  const ownAccent = colors.accent !== d[scheme].accent;
  const card: ViewStyle =
    design === "schlicht"
      ? {
          backgroundColor: "transparent",
          borderWidth: 0,
          borderBottomWidth: 1,
          borderColor: colors.border,
          borderRadius: 0,
        }
      : {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: design === "pure" || design === "balance" ? "transparent" : colors.border,
          borderRadius: radius,
        };
  return {
    ...colors,
    scheme,
    design,
    rs,
    radius,
    card,
    btn:
      design === "balance"
        ? {
            backgroundColor: ownAccent ? colors.accent : "transparent",
            borderWidth: 1,
            borderColor: ownAccent ? colors.accent : colors.text,
          }
        : { backgroundColor: design === "pure" && !ownAccent ? colors.text : colors.accent },
    btnFg:
      design === "balance" && !ownAccent
        ? colors.text
        : design === "pure" && !ownAccent
          ? colors.bg
          : colors.accentInk,
  };
};

/** The hour, for the mode "Uhrzeit"; it is checked once a minute. */
const hour = {
  get: () => new Date().getHours(),
  subscribe: (listener: () => void) => {
    const timer = setInterval(listener, 60_000);
    return () => clearInterval(timer);
  },
};

/** The palette of the design and mode the settings and the system choose. */
export function usePalette(): Palette {
  const system = useColorScheme();
  const { settings, settingsFields } = useModel();
  const now = useSyncExternalStore(hour.subscribe, hour.get);
  const design = mobileDesigns.find((d) => d === settings.design) ?? "balance";
  return paletteOf(design, schemeOf(settings.theme, system !== "light", now), {
    ...settings,
    accent: settingsFields.accent,
  });
}
