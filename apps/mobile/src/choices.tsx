import { useRef, useState, type ComponentRef } from "react";
import { FlatList, Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { usePalette } from "./theme.ts";

type Selection<T extends string | number> = {
  value: string | number;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
};

/** Fills its line, or with `fit` only as wide as its labels; what does not fit scrolls sideways,
 * and a tab cut off at the edge comes into view when picked. */
export function Segments<T extends string | number>({
  value,
  options,
  onChange,
  fit = false,
}: Selection<T> & { fit?: boolean }) {
  const c = usePalette();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const lefts = useRef(new Map<T, number>());
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0, backgroundColor: c.surface2, borderRadius: c.radius }}
      contentContainerStyle={{ flexGrow: fit ? 0 : 1, padding: 3 }}
    >
      {options.map(([v, label]) => {
        const on = String(value) === String(v);
        return (
          <Pressable
            key={String(v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onLayout={(e) => {
              lefts.current.set(v, e.nativeEvent.layout.x);
            }}
            onPress={() => {
              scroller.current?.scrollTo({ x: Math.max(0, (lefts.current.get(v) ?? 0) - 48) });
              onChange(v);
            }}
            style={{
              flexGrow: fit ? 0 : 1,
              alignItems: "center",
              minHeight: 36,
              justifyContent: "center",
              paddingVertical: 7,
              paddingHorizontal: 12,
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
    </ScrollView>
  );
}

/** A switch. Android's thumb is larger than its track, so it must stand out from the card too. */
export function OnOff({
  value,
  onChange,
  label,
}: {
  value: boolean;
  onChange: (on: boolean) => void;
  label?: string;
}) {
  const c = usePalette();
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColor={{ true: `${c.accent}66`, false: c.surface3 }}
      thumbColor={value ? c.accent : c.textFaint}
    />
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
