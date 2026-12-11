import { useState, type ReactNode } from "react";
import { Alert, Modal, FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Model } from "@trainio/core/model";
import type { Format } from "@trainio/core/format";
import type { Range } from "@trainio/core/progress";
import { Icon } from "./icon.tsx";
import { t } from "./i18n.ts";
import { radius, usePalette, type Palette } from "./theme.ts";

export type ProgressProps = { model: Model; f: Format; today: number; range: Range; c: Palette };
export const scopes = ["total", "exercise", "muscle"] as const;
export type Scope = (typeof scopes)[number];
export const scopeLabel = (scope: Scope) => t(`st.scope.${scope}`);
export function Card({
  title,
  info,
  c,
  children,
}: {
  title: string;
  info?: string;
  c: Palette;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: radius,
        padding: 14,
        gap: 8,
      }}
    >
      {info ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => Alert.alert(title, info, [{ text: t("dialog.close") }])}
          style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 }}
        >
          <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600", flex: 1 }}>
            {title}
          </Text>
          <Icon name="info" size={18} color={c.textDim} />
        </Pressable>
      ) : (
        <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>{title}</Text>
      )}
      {children}
    </View>
  );
}

export function Big({ value, small, c }: { value: string | number; small: string; c: Palette }) {
  return (
    <Text style={{ color: c.text, fontSize: 30, fontWeight: "700" }}>
      {`${value} `}
      <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>{small}</Text>
    </Text>
  );
}

export function Segments<T extends string>({
  options,
  value,
  label,
  onChange,
}: {
  options: readonly T[];
  value: T;
  label: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const c = usePalette();
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: c.surface2,
        padding: 3,
        borderRadius: radius,
      }}
    >
      {options.map((v) => (
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: v === value }}
          key={v}
          onPress={() => onChange(v)}
          style={{
            flex: 1,
            minHeight: 40,
            paddingHorizontal: 3,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: radius,
            backgroundColor: v === value ? c.surface : undefined,
          }}
        >
          <Text
            style={{
              fontWeight: "600",
              color: v === value ? c.text : c.textDim,
              textAlign: "center",
            }}
          >
            {label(v)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Picker<T extends string>({
  title,
  value,
  options,
  label,
  onChange,
}: {
  title: string;
  value: string;
  options: readonly T[];
  label: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((v) => v === value);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={{
          minHeight: 44,
          backgroundColor: c.surface2,
          borderRadius: radius,
          padding: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Text style={{ color: c.textDim }}>{title}</Text>
        <Text style={{ color: c.text, flex: 1, textAlign: "right", fontWeight: "600" }}>
          {current ? label(current) : "–"}
        </Text>
        <Icon name="chevD" size={16} color={c.textDim} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" }}>
          <Pressable
            accessibilityLabel={t("dialog.close")}
            onPress={() => setOpen(false)}
            style={{ flex: 1 }}
          />
          <View
            style={{
              maxHeight: "75%",
              backgroundColor: c.surface,
              borderTopLeftRadius: radius,
              borderTopRightRadius: radius,
              padding: 16,
              paddingBottom: 16 + insets.bottom,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>{title}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("dialog.close")}
                onPress={() => setOpen(false)}
                style={{ padding: 12 }}
              >
                <Icon name="x" size={18} color={c.text} />
              </Pressable>
            </View>
            <FlatList
              data={options}
              keyExtractor={(v) => v}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: item === value }}
                  onPress={() => {
                    onChange(item);
                    setOpen(false);
                  }}
                  style={{
                    padding: 12,
                    minHeight: 44,
                    backgroundColor: item === value ? c.surface2 : c.surface,
                  }}
                >
                  <Text style={{ color: c.text }}>{label(item)}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}
