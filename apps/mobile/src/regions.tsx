import { regionOf, regions, type Exercise, type Region } from "@trainio/core/exercises";
import { regionLabel } from "@trainio/core/i18n";
import { Pressable, ScrollView, Text, View } from "react-native";
import { t } from "./i18n.ts";
import type { Palette } from "./theme.ts";

export type RegionFilter = Region | "all";
const regionKeys = regions.map(([region]) => region);
/** The region dot's colour, as `.reg-0` … `.reg-6` pick it from the chart series. */
const regionSeries = [0, 1, 6, 3, 2, 7, 4] as const;

/** A colour at 18 % on transparent, as `color-mix(in srgb, c 18%, transparent)`. */
const soft = (hex: string, alpha = 0.18) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

export function RegionDot({ exercise, c }: { exercise: Exercise; c: Palette }) {
  const region = regionOf(exercise);
  const i = region ? regionKeys.indexOf(region) : -1;
  const color = i < 0 ? c.textFaint : c.series[regionSeries[i] ?? 0];
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 12 * c.rs,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: i < 0 ? c.surface2 : soft(color ?? c.textFaint, i === 2 ? 0.2 : 0.18),
      }}
    >
      <Text style={{ color, fontWeight: "700", fontSize: 13 }}>
        {region ? t(`region.short.${region}`) : "·"}
      </Text>
    </View>
  );
}

/** The library's region filter. */
export function RegionChips({
  region,
  onChange,
  c,
}: {
  region: RegionFilter;
  onChange: (region: RegionFilter) => void;
  c: Palette;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0, marginTop: 12 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
    >
      {(["all", ...regionKeys] as const).map((r) => {
        const on = region === r;
        return (
          <Pressable
            key={r}
            onPress={() => onChange(r)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: on ? c.accent : c.border,
              backgroundColor: on ? c.accent : c.surface,
            }}
          >
            <Text style={{ color: on ? c.accentInk : c.textDim, fontWeight: "600", fontSize: 14 }}>
              {r === "all" ? t("exercises.all") : regionLabel(t, r)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
