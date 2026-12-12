import { feature, settingValue } from "@trainio/core/settings";
import { parseNumber } from "@trainio/core/units";
import type { ReactNode } from "react";
import { Switch, Text, TextInput, View } from "react-native";
import { Picker, Segments } from "./choices.tsx";
import { saveSettings, useModel } from "./store.ts";
import { usePalette } from "./theme.ts";

export type Options = readonly (readonly [string | number, string])[];

const useSetting = (k: string) => {
  const v = settingValue(useModel().settingsFields, k);
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : "";
};

/** A group of settings under a small heading, as one card. */
export function Section({ head, children }: { head: string; children: ReactNode }) {
  const c = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {head ? (
        <Text
          style={{
            color: c.textDim,
            fontSize: 12,
            fontWeight: "700",
            letterSpacing: 0.6,
            marginLeft: 4,
          }}
        >
          {head.toUpperCase()}
        </Text>
      ) : null}
      <View
        style={{
          ...c.card,
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** One setting: title, explanation, control; the control goes under the text when it is wide. */
export function Row({
  title,
  sub,
  stack = false,
  children,
}: {
  title: string;
  sub?: string;
  stack?: boolean;
  children?: ReactNode;
}) {
  const c = usePalette();
  return (
    <View
      style={{
        flexDirection: stack ? "column" : "row",
        alignItems: stack ? "stretch" : "center",
        gap: 10,
        padding: 14,
        borderTopColor: c.border,
        borderTopWidth: 1,
        marginTop: -1,
      }}
    >
      <View style={{ flex: stack ? 0 : 1 }}>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: "600" }}>{title}</Text>
        {sub ? <Text style={{ color: c.textDim, fontSize: 12.5, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function Seg({ k, opts }: { k: string; opts: Options }) {
  const value = useSetting(k);
  return <Segments value={value} options={opts} onChange={(v) => void saveSettings({ [k]: v })} />;
}

export function Choice({ k, opts }: { k: string; opts: Options }) {
  const value = useSetting(k);
  return <Picker value={value} options={opts} onChange={(v) => void saveSettings({ [k]: v })} />;
}

/** A switch for a flag (on unless legacy starts it off). */
export function Toggle({ k }: { k: string }) {
  const c = usePalette();
  const on = feature(useModel().settingsFields, k);
  return (
    <Switch
      value={on}
      onValueChange={(v) => void saveSettings({ [k]: v })}
      trackColor={{ true: c.accent, false: c.surface3 }}
      thumbColor={on ? c.accentInk : c.surface}
    />
  );
}

/** A number typed in, saved when the keyboard leaves it and valid. */
export function NumberSetting({
  value,
  suffix,
  commit,
}: {
  value: string;
  suffix: string;
  commit: (v: number) => void;
}) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <TextInput
        key={value}
        defaultValue={value}
        keyboardType="decimal-pad"
        selectTextOnFocus
        onEndEditing={(e) => {
          const v = parseNumber(e.nativeEvent.text);
          if (v !== null && v >= 0) commit(v);
        }}
        style={{
          width: 80,
          textAlign: "center",
          color: c.text,
          fontWeight: "600",
          backgroundColor: c.surface2,
          borderRadius: c.radius,
          paddingVertical: 8,
        }}
      />
      <Text style={{ color: c.textDim }}>{suffix}</Text>
    </View>
  );
}

/** Text typed in, handed on when the keyboard leaves it; the field shows the saved value again. */
export function TextSetting({
  value,
  placeholder,
  numeric = false,
  width = 120,
  commit,
}: {
  value: string;
  placeholder?: string;
  numeric?: boolean;
  width?: number;
  commit: (v: string) => void;
}) {
  const c = usePalette();
  return (
    <TextInput
      key={value}
      defaultValue={value}
      placeholder={placeholder}
      placeholderTextColor={c.textFaint}
      keyboardType={numeric ? "number-pad" : "default"}
      onEndEditing={(e) => commit(e.nativeEvent.text)}
      style={{
        width,
        color: c.text,
        fontWeight: "600",
        backgroundColor: c.surface2,
        borderRadius: c.radius,
        paddingHorizontal: 10,
        paddingVertical: 8,
      }}
    />
  );
}
