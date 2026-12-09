export const palettes = {
  dark: {
    bg: "#0c111c",
    surface: "#151b2a",
    raised: "#1d2436",
    line: "#222a3d",
    ink: "#f2eee3",
    dim: "#b3b1ac",
    accent: "#ece6d3",
    accentInk: "#111726",
    gold: "#d6b25e",
    danger: "#f2555a",
  },
  light: {
    bg: "#f2f4f8",
    surface: "#ffffff",
    raised: "#ebeef4",
    line: "#dfe3eb",
    ink: "#111726",
    dim: "#4d5567",
    accent: "#1b2848",
    accentInk: "#ffffff",
    gold: "#8a6614",
    danger: "#c8383e",
  },
};

export type Palette = (typeof palettes)["dark"];

// Font sizes are 15 px × 1.25ⁿ, line heights sit on a 4 px grid.
export const type = {
  caption: [12, 16],
  body: [15, 24],
  title: [19, 28],
  heading: [23, 32],
  number: [29, 36],
  hero: [46, 48],
} as const;

export const radius = { control: 8, card: 12, sheet: 24 } as const;
