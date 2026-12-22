import type { Format } from "@trainio/core/format";
import { useState } from "react";
import { Platform, Text, TextInput, type TextInputProps } from "react-native";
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

/** Digits with a minus and what separates them. Each system knows its own; the other one's would
 * bring up letters or leave the minus out. */
export const signedPad = Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric";

/** A field that hands on every keystroke, so the button next to it finds what was typed; it keeps
 * the text as typed until it loses the focus. */
export function TypedInput({
  commit,
  ...props
}: Omit<TextInputProps, "defaultValue" | "onChangeText" | "onEndEditing"> & {
  value: string;
  commit: (text: string) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <TextInput
      selectTextOnFocus
      {...props}
      value={typed ?? props.value}
      onChangeText={(text) => {
        setTyped(text);
        commit(text);
      }}
      onEndEditing={() => setTyped(null)}
    />
  );
}
