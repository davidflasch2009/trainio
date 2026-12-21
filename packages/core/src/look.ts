/** Card colour of each design per mode, for the contrast of a chosen accent colour. */
export const designSurfaces: Record<string, { dark: string; light: string }> = {
  balance: { dark: "#111112", light: "#f4f4f4" },
  pure: { dark: "#161618", light: "#f5f5f7" },
  fokus: { dark: "#0e0e0e", light: "#ffffff" },
  schlicht: { dark: "#000000", light: "#ffffff" },
};

/** The corner factor (`--rs`) a chosen radius sets instead of the design's. */
export const radiusFactors = { sharp: 0.3, medium: 1, round: 1.5 } as const;

/** The preset accent colours. */
export const accents = [
  ["#39ff88", "Neon"],
  ["#a3e635", "Lime"],
  ["#10b981", "Emerald"],
  ["#14b8a6", "Teal"],
  ["#06b6d4", "Cyan"],
  ["#0a84ff", "Blue"],
  ["#6366f1", "Indigo"],
  ["#8b5cf6", "Violet"],
  ["#ec4899", "Pink"],
  ["#ef4444", "Red"],
  ["#f97316", "Orange"],
  ["#facc15", "Yellow"],
] as const;

export const validHex = (h: unknown): h is string =>
  typeof h === "string" && /^#[0-9a-f]{6}$/i.test(h);

export const rgb = (h: string) => {
  const n = Number.parseInt(h.replace("#", "").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const hex = (a: readonly number[]) =>
  `#${a
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
const luminance = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};
/** WCAG contrast ratio of two colours. */
export const contrast = (a: string, b: string) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
export const mix = (a: string, b: string, t: number) => {
  const A = rgb(a);
  const B = rgb(b);
  return hex(A.map((v, i) => v + ((B[i] ?? 0) - v) * t));
};

/** A chosen accent colour as the full set of tokens; its text variant reaches a contrast of 4.5. */
export function accentVars(color: string, mode: "dark" | "light", surface: string) {
  const toward = mode === "dark" ? "#ffffff" : "#000000";
  let text = color;
  for (let t = 0.06; contrast(text, surface) < 4.5 && t <= 1; t += 0.06)
    text = mix(color, toward, t);
  const ink = contrast("#ffffff", color) >= contrast("#0b0d10", color) ? "#ffffff" : "#0b0d10";
  const [r, g, b] = rgb(color);
  return {
    "--accent": color,
    "--accent-text": text,
    "--accent-ink": ink,
    "--btn-ink": ink,
    "--btn-bg": color,
    "--btn-fg": ink,
    "--btn-line": color,
    "--accent-soft": `rgba(${r},${g},${b},${mode === "dark" ? 0.16 : 0.13})`,
    "--accent-dim": mix(color, surface, 0.42),
  };
}

type Tokens = {
  bg: string;
  surface: string;
  text: string;
  textDim: string;
  textFaint: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentText: string;
  accentInk: string;
  accentSoft: string;
};

/** A design's colours with the look settings on top: an own accent colour, high contrast. */
export function lookColors<T extends Tokens>(
  base: T,
  mode: "dark" | "light",
  accent: unknown,
  high: boolean,
): T {
  const own = validHex(accent) ? accentVars(accent.toLowerCase(), mode, base.surface) : null;
  return {
    ...base,
    ...(own && {
      accent: own["--accent"],
      accentText: own["--accent-text"],
      accentInk: own["--accent-ink"],
      accentSoft: own["--accent-soft"],
    }),
    ...(high && {
      textDim: mix(base.text, base.bg, 0.14),
      textFaint: mix(base.text, base.bg, 0.32),
      border: mix(base.text, base.bg, 0.72),
      borderStrong: mix(base.text, base.bg, 0.55),
    }),
  };
}
