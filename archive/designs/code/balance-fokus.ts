// What only Balance and Fokus used, cut from the file each part names.

// packages/core/src/look.ts
export const designSurfaces = {
  balance: { dark: "#111112", light: "#f4f4f4" },
  fokus: { dark: "#0e0e0e", light: "#ffffff" },
};
// accentVars also set "--btn-line": color, the outline of Balance's main buttons.

// packages/core/src/i18n.ts
export const en = {
  "design.balance": "Balance",
  "design.balance.desc": "Pure's layout in black & white, actions with a fine outline",
  "design.fokus": "Focus",
  "design.fokus.desc":
    "Black & white and calm – in the workout everything but the current exercise steps back",
};
export const de = {
  "design.balance": "Balance",
  "design.balance.desc": "Das Pure-Layout in Schwarz & Weiß, Aktionen mit feinem Rahmen",
  "design.fokus": "Fokus",
  "design.fokus.desc":
    "Schwarz-weiß und ruhig – im Workout tritt alles außer der aktuellen Übung zurück",
};

// apps/web/src/share.tsx: both on a plain background without the glow; Balance's cards without a border.
// apps/web/src/feedback.ts: Fokus's confetti in Schlicht's black, white and grey.
// apps/web/src/workout.tsx: the first open set of the current exercise had the class `set-next` (Fokus).

// apps/mobile/src/theme.ts (Fokus charts in Schlicht's greysDark and greysLight)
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
};

// The buttons of paletteOf, and the card border: "transparent" for Pure and Balance, colors.border for Fokus.
const buttons = {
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

// apps/mobile/src/goals.tsx: Balance lists the goals flush, without a card, with 3 px bars:
//   list { paddingVertical: 4 }, empty state { borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.border, paddingVertical: 16 }
// apps/mobile/src/workout.tsx, on the exercise card:
//   opacity: c.design === "fokus" && draft.selected && draft.selected.entry !== ei ? 0.45 : 1
