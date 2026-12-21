import { comparePair } from "@trainio/core/body";
import { dayNumber } from "@trainio/core/dates";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dateLabel } from "../src/charts.tsx";
import { Picker } from "../src/choices.tsx";
import { t } from "../src/i18n.ts";
import { useModel } from "../src/store.ts";
import { usePalette } from "../src/theme.ts";

/** Vorher / Nachher: 2 progress photos on top of each other, split where the finger is. */
export default function PhotoCompare() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const photos = useModel().photos;
  const [pair, setPair] = useState(() => comparePair(photos, id));
  const [cut, setCut] = useState(0.5);
  const [width, setWidth] = useState(0);
  const before = photos.find((p) => p.id === pair.before);
  const after = photos.find((p) => p.id === pair.after);
  const options = photos.map((p) => [p.id, dateLabel(dayNumber(p.date))] as const);
  const slide = (x: number) => {
    if (width) setCut(Math.min(1, Math.max(0, x / width)));
  };
  const tag = {
    position: "absolute",
    top: 10,
    color: "#fff",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: "600",
  } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
        >
          <Text style={{ color: c.textDim, fontSize: 16 }}>{t("dialog.close")}</Text>
        </Pressable>
        <Text
          style={{ color: c.text, fontSize: 17, fontWeight: "700", flex: 1, textAlign: "center" }}
        >
          {t("body.compareTitle")}
        </Text>
        <View style={{ width: 60 }} />
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["before", "after"] as const).map((k) => (
            <View key={k} style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>
                {t(`body.${k}`)}
              </Text>
              <Picker
                title={t(`body.${k}`)}
                options={options}
                value={pair[k]}
                onChange={(v) => setPair({ ...pair, [k]: v })}
              />
            </View>
          ))}
        </View>
        {before && after ? (
          <>
            <View
              accessibilityLabel={t("body.compareSlider")}
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderGrant={(e) => slide(e.nativeEvent.locationX)}
              onResponderMove={(e) => slide(e.nativeEvent.locationX)}
              onResponderTerminationRequest={() => false}
              style={{ aspectRatio: 3 / 4, borderRadius: c.radius, overflow: "hidden" }}
            >
              <View style={{ ...StyleSheet.absoluteFill, pointerEvents: "none" }}>
                <Image
                  source={{ uri: after.data }}
                  style={{ position: "absolute", width, height: "100%" }}
                  resizeMode="cover"
                />
                <View
                  style={{
                    position: "absolute",
                    width: width * cut,
                    height: "100%",
                    overflow: "hidden",
                  }}
                >
                  <Image
                    source={{ uri: before.data }}
                    style={{ width, height: "100%" }}
                    resizeMode="cover"
                  />
                </View>
                <View
                  style={{
                    position: "absolute",
                    left: width * cut - 1,
                    width: 2,
                    height: "100%",
                    backgroundColor: "#fff",
                  }}
                />
                <Text style={[tag, { left: 10 }]}>{dateLabel(dayNumber(before.date))}</Text>
                <Text style={[tag, { right: 10 }]}>{dateLabel(dayNumber(after.date))}</Text>
              </View>
            </View>
            <Text style={{ color: c.textDim, fontSize: 13, textAlign: "center" }}>
              {t("body.daysApart", {
                count: Math.abs(Math.round(dayNumber(after.date) - dayNumber(before.date))),
              })}
            </Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
