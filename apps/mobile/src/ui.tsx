import type { Format } from "@trainio/core/format";
import { Text } from "react-native";
import type { Palette } from "./theme.ts";

/** The change against before: a percentage, or the given text; green up, red down (or the
 * other way round with `invert`). */
export function Delta({
  current,
  previous,
  f,
  c,
  text,
  neutral = false,
  invert = false,
}: {
  current: number;
  previous: number;
  f: Format;
  c: Palette;
  text?: (diff: number) => string;
  neutral?: boolean;
  /** Lower is better, as for the resting pulse. */
  invert?: boolean;
}) {
  if (!Number.isFinite(previous) || !Number.isFinite(current) || previous === 0) return null;
  const d = (current - previous) / Math.abs(previous);
  const flat = Math.abs(d) < 0.005;
  return (
    <Text
      style={{
        color: flat || neutral ? c.textDim : d > 0 !== invert ? c.success : c.danger,
        fontSize: 12,
        fontWeight: "600",
      }}
    >
      {`${flat ? "" : d > 0 ? "↑ " : "↓ "}${text ? text(current - previous) : `${d > 0 ? "+" : ""}${f.number(d * 100, 0)} %`}`}
    </Text>
  );
}
