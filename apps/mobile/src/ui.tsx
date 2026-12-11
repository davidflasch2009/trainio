import type { Format } from "@trainio/core/format";
import { Pressable, Text, View } from "react-native";
import { radius, usePalette, type Palette } from "./theme.ts";

/** The change against before: a percentage, or the given text; green up, red down. */
export function Delta({
  current,
  previous,
  f,
  c,
  text,
  neutral = false,
}: {
  current: number;
  previous: number;
  f: Format;
  c: Palette;
  text?: (diff: number) => string;
  neutral?: boolean;
}) {
  if (!Number.isFinite(previous) || !Number.isFinite(current) || previous === 0) return null;
  const d = (current - previous) / Math.abs(previous);
  const flat = Math.abs(d) < 0.005;
  return (
    <Text
      style={{
        color: flat || neutral ? c.textDim : d > 0 ? c.success : c.danger,
        fontSize: 12,
        fontWeight: "600",
      }}
    >
      {`${flat ? "" : d > 0 ? "↑ " : "↓ "}${text ? text(current - previous) : `${d > 0 ? "+" : ""}${f.number(d * 100, 0)} %`}`}
    </Text>
  );
}

export function Segments<T extends string | number>({
  options,
  value,
  onSelect,
}: {
  options: readonly (readonly [T, string])[];
  value: T | undefined;
  onSelect: (value: T) => void;
}) {
  const c = usePalette();

  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: c.surface2,
        borderRadius: radius,
        padding: 3,
      }}
    >
      {options.map(([v, label]) => {
        const on = value === v;
        return (
          <Pressable
            key={String(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(v)}
            style={{
              flex: 1,
              alignItems: "center",
              paddingVertical: 7,
              paddingHorizontal: 8,
              borderRadius: radius - 2,
              backgroundColor: on ? c.surface : "transparent",
            }}
          >
            <Text style={{ color: on ? c.text : c.textDim, fontWeight: "600", fontSize: 13 }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
