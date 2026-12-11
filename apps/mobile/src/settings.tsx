import { feature, settingValue } from "@trainio/core/settings";
import { parseNumber } from "@trainio/core/units";
import { useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { saveSettings, useModel } from "./store.ts";
import { radius, usePalette } from "./theme.ts";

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
          backgroundColor: c.surface,
          borderColor: c.border,
          borderWidth: 1,
          borderRadius: radius,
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

/** A segmented control saving `k`. */
export function Seg({ k, opts }: { k: string; opts: Options }) {
  const c = usePalette();
  const cur = useSetting(k);
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: c.surface2,
        borderRadius: radius,
        padding: 3,
      }}
    >
      {opts.map(([v, label]) => {
        const on = cur === String(v);
        return (
          <Pressable
            key={String(v)}
            onPress={() => void saveSettings({ [k]: v })}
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

/** A choice from a list, picked in a sheet. */
export function Choice({ k, opts }: { k: string; opts: Options }) {
  const c = usePalette();
  const cur = useSetting(k);
  const [open, setOpen] = useState(false);
  const label = opts.find(([v]) => String(v) === cur)?.[1] ?? cur;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={{
          backgroundColor: c.surface2,
          borderRadius: radius,
          paddingHorizontal: 12,
          paddingVertical: 8,
          maxWidth: 170,
        }}
      >
        <Text numberOfLines={1} style={{ color: c.text, fontWeight: "600" }}>{`${label}  ▾`}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}
          onPress={() => setOpen(false)}
        />
        <View
          style={{
            backgroundColor: c.surface,
            maxHeight: "60%",
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
          }}
        >
          <ScrollView contentContainerStyle={{ paddingVertical: 8, paddingBottom: 32 }}>
            {opts.map(([v, text]) => (
              <Pressable
                key={String(v)}
                onPress={() => {
                  setOpen(false);
                  void saveSettings({ [k]: v });
                }}
                style={{ paddingHorizontal: 20, paddingVertical: 14 }}
              >
                <Text
                  style={{
                    color: String(v) === cur ? c.accentText : c.text,
                    fontWeight: String(v) === cur ? "700" : "500",
                    fontSize: 16,
                  }}
                >
                  {text}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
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
          borderRadius: radius,
          paddingVertical: 8,
        }}
      />
      <Text style={{ color: c.textDim }}>{suffix}</Text>
    </View>
  );
}
