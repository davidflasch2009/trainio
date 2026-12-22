import type { Role } from "./body.ts";
import type { RGB } from "./ease.ts";

/** A colour as it shall look in the end, before the film brings out its lights. */
export const hex = (code: string): RGB => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(
    (i) => -Math.log(1 - 0.98 * (Number.parseInt(code.slice(i, i + 2), 16) / 255) ** 2.2) / 1.3,
  );
  return [r, g, b];
};
const palette = (lit: readonly string[], shade: readonly string[]) =>
  new Float32Array([...lit, ...shade].flatMap(hex));

/** What each wears, in the order of the paints: skin, face, hair, top, trim, trousers, belt, boots,
 *  wraps, cloth, lining. */
export const looks: Record<Role, { paints: Float32Array; seam: RGB }> = {
  hero: {
    paints: palette(
      [
        "#f2b88c",
        "#f2b88c",
        "#2c2748",
        "#2f63d6",
        "#f0b13a",
        "#f4ead8",
        "#d8433a",
        "#40365a",
        "#efe4cf",
        "#ee3a2e",
        "#a3122c",
        "#ffffff",
      ],
      [
        "#a85a52",
        "#a85a52",
        "#0e0b1e",
        "#152a72",
        "#8c4a1c",
        "#8f7fa8",
        "#6d1230",
        "#171126",
        "#8a7a8c",
        "#7d0d2c",
        "#4a0820",
        "#888888",
      ],
    ),
    seam: [0.03, 0.16, 0],
  },
  rival: {
    paints: palette(
      [
        "#ead2da",
        "#ead2da",
        "#eef1ff",
        "#2c2438",
        "#c9a35a",
        "#231f33",
        "#7d1230",
        "#1a1626",
        "#3a3048",
        "#2c2438",
        "#c2183c",
        "#ffffff",
      ],
      [
        "#8a6aa0",
        "#8a6aa0",
        "#6f7ac4",
        "#0f0a1a",
        "#5c3a2a",
        "#0d0a18",
        "#33061a",
        "#08060f",
        "#140f20",
        "#0f0a1a",
        "#5a0a2a",
        "#888888",
      ],
    ),
    seam: [0.018, 0.12, 1],
  },
};
