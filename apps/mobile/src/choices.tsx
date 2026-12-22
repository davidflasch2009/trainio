import { useState } from "react";
import { Modal, Pressable, FlatList, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { usePalette } from "./theme.ts";

type Selection<T extends string | number> = {
  value: string | number;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
};
export function Segments<T extends string | number>({ value, options, onChange }: Selection<T>) {
  const c = usePalette();
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: c.surface2,
        borderRadius: c.radius,
        padding: 3,
      }}
    >
      {options.map(([v, label]) => {
        const on = String(value) === String(v);
        return (
          <Pressable
            key={String(v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(v)}
            style={{
              flex: 1,
              alignItems: "center",
              minHeight: 36,
              justifyContent: "center",
              paddingVertical: 7,
              paddingHorizontal: 8,
              borderRadius: c.radius - 2,
              backgroundColor: on ? c.surface : "transparent",
            }}
          >
            <Text
              style={{
                color: on ? c.text : c.textDim,
                fontWeight: "600",
                fontSize: 13,
                textAlign: "center",
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A choice from a list, picked in a sheet. */
export function Picker<T extends string | number>({
  value,
  options,
  onChange,
  title,
}: Selection<T> & { title?: string }) {
  const c = usePalette();
  const [open, setOpen] = useState(false);
  const label = options.find(([v]) => String(v) === String(value))?.[1] ?? String(value);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        disabled={!options.length}
        onPress={() => setOpen(true)}
        style={{
          backgroundColor: c.surface2,
          borderRadius: c.radius,
          paddingHorizontal: 12,
          paddingVertical: 8,
          minHeight: 44,
          ...(title
            ? ({ flexDirection: "row", alignItems: "center", gap: 8 } as const)
            : ({ justifyContent: "center", maxWidth: 170 } as const)),
        }}
      >
        {title && <Text style={{ color: c.textDim, flex: 1 }}>{title}</Text>}
        <Text
          numberOfLines={1}
          style={{ color: c.text, fontWeight: "600", flexShrink: 1 }}
        >{`${label}  ▾`}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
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
          <FlatList
            data={options}
            keyExtractor={([v]) => String(v)}
            contentContainerStyle={{ paddingVertical: 8, paddingBottom: 32 }}
            renderItem={({ item: [v, text] }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: String(v) === String(value) }}
                onPress={() => {
                  setOpen(false);
                  onChange(v);
                }}
                style={{ paddingHorizontal: 20, paddingVertical: 14 }}
              >
                <Text
                  style={{
                    color: String(v) === String(value) ? c.accentText : c.text,
                    fontWeight: String(v) === String(value) ? "700" : "500",
                    fontSize: 16,
                  }}
                >
                  {text}
                </Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </>
  );
}
