import { formatter } from "@trainio/core/format";
import { warmupPresets } from "@trainio/core/settings";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EditorHead } from "../src/editor-head.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { saveSettings, useModel } from "../src/store.ts";
import { usePalette, type Palette } from "../src/theme.ts";

type Step = readonly [number, number];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sorted = (steps: readonly Step[]) => steps.toSorted((a, b) => a[0] - b[0]);

function Stepper({
  text,
  less,
  more,
  onLess,
  onMore,
  c,
}: {
  text: string;
  less: string;
  more: string;
  onLess: () => void;
  onMore: () => void;
  c: Palette;
}) {
  const button = (icon: "minus" | "plus", label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name={icon} size={18} color={c.text} />
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: c.surface2,
        borderRadius: c.radius,
      }}
    >
      {button("minus", less, onLess)}
      <Text style={{ color: c.text, fontWeight: "600", minWidth: 44, textAlign: "center" }}>
        {text}
      </Text>
      {button("plus", more, onMore)}
    </View>
  );
}

/** Aufwärmsätze: percent of the work weight and reps per warm-up set, the empty bar first. */
export default function WarmupConfig() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { settings } = useModel();
  const f = formatter(language, settings.unit);
  const [steps, setSteps] = useState<readonly Step[]>(() => sorted(settings.warmupSteps));
  const [bar, setBar] = useState(settings.warmupBar);
  const change = (i: number, pct: number, reps: number) =>
    setSteps((s) =>
      sorted(
        s.map((x, j) => (j === i ? [clamp(x[0] + pct, 5, 95), clamp(x[1] + reps, 1, 20)] : x)),
      ),
    );
  const add = () =>
    setSteps((s) => {
      const last = s.at(-1);
      return sorted([
        ...s,
        last ? [Math.min(95, last[0] + 10), Math.max(1, last[1] - 1)] : [50, 5],
      ]);
    });
  const save = () => {
    void saveSettings({ warmupSteps: steps.map((s) => [...s]), warmupBar: bar });
    router.back();
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead title={t("wu.title")} save={t("wo.save")} onSave={save} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("wu.info")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {warmupPresets.map(([k, list]) => (
            <Pressable
              key={k}
              accessibilityRole="button"
              onPress={() => setSteps(list)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <Text style={{ color: c.text }}>{t(`wu.preset.${k}`)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ ...c.card, paddingHorizontal: 12 }}>
          {steps.length ? (
            steps.map(([pct, reps], i) => (
              <View
                // oxlint-disable-next-line react/no-array-index-key -- a step is its position
                key={i}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingVertical: 8,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.border,
                }}
              >
                <Text style={{ color: c.text, fontWeight: "600", flex: 1 }}>
                  {t("wu.set", { n: i + 1 })}
                </Text>
                <Stepper
                  text={`${pct} %`}
                  less={t("wu.lessPct")}
                  more={t("wu.morePct")}
                  onLess={() => change(i, -5, 0)}
                  onMore={() => change(i, 5, 0)}
                  c={c}
                />
                <Stepper
                  text={`${reps}×`}
                  less={t("wu.lessReps")}
                  more={t("wu.moreReps")}
                  onLess={() => change(i, 0, -1)}
                  onMore={() => change(i, 0, 1)}
                  c={c}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("wu.remove")}
                  onPress={() => setSteps((s) => s.filter((_, j) => j !== i))}
                  style={{ width: 32, height: 36, alignItems: "center", justifyContent: "center" }}
                >
                  <Icon name="x" size={18} color={c.textDim} />
                </Pressable>
              </View>
            ))
          ) : (
            <Text style={{ color: c.textDim, paddingVertical: 12 }}>{t("wu.none")}</Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={steps.length >= 6}
          onPress={add}
          style={{
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
            borderRadius: c.radius,
            borderWidth: 1,
            borderColor: c.border,
            opacity: steps.length >= 6 ? 0.4 : 1,
          }}
        >
          <Icon name="plus" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: "600" }}>{t("wu.add")}</Text>
        </Pressable>
        <View
          style={{ ...c.card, flexDirection: "row", alignItems: "center", gap: 10, padding: 14 }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontWeight: "600" }}>{t("wu.barFirst")}</Text>
            <Text style={{ color: c.textDim, fontSize: 12 }}>
              {t("wu.barFirstSub", { w: f.weight(settings.barKg) })}
            </Text>
          </View>
          <Switch
            value={bar}
            onValueChange={setBar}
            trackColor={{ true: c.accent, false: c.surface3 }}
            thumbColor={bar ? c.accentInk : c.surface}
          />
        </View>
      </ScrollView>
    </View>
  );
}
