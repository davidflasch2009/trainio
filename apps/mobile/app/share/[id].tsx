import { entryName, exerciseName } from "@trainio/core/i18n";
import { workoutScore } from "@trainio/core/analytics";
import { app } from "@trainio/core/app";
import { formatter } from "@trainio/core/format";
import { feature } from "@trainio/core/settings";
import { shareBest, workoutRecordIds, workoutText } from "@trainio/core/summary";
import { router, useLocalSearchParams } from "expo-router";
import { shareAsync } from "expo-sharing";
import { useRef, useState, type ComponentRef } from "react";
import { Alert, Image, Pressable, ScrollView, Share, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { captureRef } from "react-native-view-shot";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { useModel } from "../../src/store.ts";
import { usePalette } from "../../src/theme.ts";

const W = 360;
const H = 640;

/** Workout teilen: the story image (9:16) in the design's colours, shared as a picture or as text. */
export default function ShareWorkout() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const { id } = useLocalSearchParams<{ id: string }>();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const workout = model.workouts.find((w) => w.id === id);
  const [logoReady, setLogoReady] = useState(false);
  if (!workout) return null;
  const f = formatter(language, model.settings.unit);
  const row = model.index.rows.find((r) => r.id === workout.id);
  const score = feature(model.settingsFields, "f_score")
    ? workoutScore(model.index, workout.id)
    : null;
  const prIds = workoutRecordIds(model, workout.id);
  const items = workout.entries.flatMap((en) => {
    const best = shareBest(model, en, f, t);
    return best ? [{ en, best }] : [];
  });
  const shown = items.length > 7 ? items.slice(0, 6) : items;
  const more = items.length - shown.length;
  const tiles: (readonly [string, string])[] = row?.cardioOnly
    ? [
        ...(workout.durationSec
          ? [[t("sum.duration"), f.duration(workout.durationSec)] as const]
          : []),
        ...(row.cardioSec ? [[t("sum.cardio"), f.duration(row.cardioSec)] as const] : []),
        ...(row.cardioKm
          ? [
              [
                t("sum.distance"),
                `${f.number(row.cardioKm, row.cardioKm < 100 ? 2 : 1)} km`,
              ] as const,
            ]
          : []),
        [t("ov.exercises"), String(workout.entries.length)],
      ]
    : [
        [t("sum.duration"), f.duration(workout.durationSec)],
        [t("sum.volume"), f.volume(row?.volume ?? 0)],
        [t("sum.sets"), String(row?.sets ?? 0)],
        ...(feature(model.settingsFields, "f_prs")
          ? [[t("share.prs"), String(prIds.size)] as const]
          : row?.avgRpe
            ? [[t("sum.rpe"), f.number(row.avgRpe, 1)] as const]
            : []),
      ];
  const name = (en: (typeof items)[number]["en"]) =>
    exerciseName(t, model.exerciseById.get(en.exerciseId)) ||
    entryName(t, en) ||
    t("exercise.unknown");
  const perfect = (score?.score ?? 0) >= 100;
  const R = 52;
  const ring = 2 * Math.PI * R;
  const shareImage = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(card, {
        format: "png",
        width: 1080,
        height: 1920,
        result: "tmpfile",
      });
      await shareAsync(uri, { mimeType: "image/png", dialogTitle: t("share.title") });
    } catch {
      Alert.alert(t("share.impossible"));
    } finally {
      setBusy(false);
    }
  };
  const tile = {
    flex: 1,
    padding: 10,
    borderRadius: 10 * c.rs,
    backgroundColor: c.design === "schlicht" ? "transparent" : c.surface,
    gap: 2,
  } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" }}
        >
          <Icon name="x" size={22} color={c.text} />
        </Pressable>
        <Text
          style={{
            color: c.text,
            fontSize: 17,
            fontWeight: "700",
            flex: 1,
            textAlign: "center",
            marginRight: 44,
          }}
        >
          {t("share.title")}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={{
          alignItems: "center",
          padding: 16,
          gap: 14,
          paddingBottom: insets.bottom + 24,
        }}
      >
        <View
          ref={card}
          collapsable={false}
          accessibilityLabel={t("share.preview")}
          style={{
            width: W,
            height: H,
            backgroundColor: c.bg,
            padding: 26,
            borderRadius: 16,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <View
            style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Image
                source={require("../../assets/icon.png")}
                style={{ width: 26, height: 26 }}
                onLoad={() => setLogoReady(true)}
              />
              <Text style={{ color: c.text, fontWeight: "800", fontSize: 14 }}>{app.name}</Text>
            </View>
            <Text style={{ color: c.textDim, fontSize: 11 }}>
              {f.day(workout.date, { day: "2-digit", month: "2-digit", year: "numeric" })}
            </Text>
          </View>
          <Text
            numberOfLines={2}
            style={{ color: c.text, fontWeight: "800", fontSize: 30, marginTop: 28 }}
          >
            {workout.name || t("sum.untitled")}
          </Text>
          <Text style={{ color: c.textDim, fontSize: 12, marginTop: 4 }}>
            {f.day(workout.date, { weekday: "long", day: "numeric", month: "long" })}
          </Text>
          {score ? (
            <View
              style={{
                alignSelf: "center",
                width: 128,
                height: 128,
                marginVertical: 18,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Svg width={128} height={128} viewBox="0 0 120 120" style={{ position: "absolute" }}>
                {perfect ? (
                  <Defs>
                    <LinearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
                      <Stop offset="0" stopColor="#ffe9a8" />
                      <Stop offset=".45" stopColor="#f6bb2a" />
                      <Stop offset="1" stopColor="#d38800" />
                    </LinearGradient>
                  </Defs>
                ) : null}
                <Circle cx={60} cy={60} r={R} fill="none" strokeWidth={10} stroke={c.surface3} />
                <Circle
                  cx={60}
                  cy={60}
                  r={R}
                  fill="none"
                  strokeWidth={10}
                  strokeLinecap="round"
                  stroke={perfect ? "url(#gold)" : c.accent}
                  strokeDasharray={`${(ring * Math.max(0.5, score.score)) / 100} ${ring}`}
                  transform="rotate(-90 60 60)"
                />
              </Svg>
              <Text style={{ color: perfect ? c.gold : c.text, fontSize: 40, fontWeight: "800" }}>
                {score.score}
              </Text>
            </View>
          ) : (
            <View style={{ height: 24 }} />
          )}
          <View style={{ flexDirection: "row", gap: 6 }}>
            {tiles.map(([label, value]) => (
              <View key={label} style={tile}>
                <Text numberOfLines={1} style={{ color: c.textDim, fontSize: 9 }}>
                  {label}
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    color: label === t("share.prs") && value !== "0" ? c.accentText : c.text,
                    fontWeight: "800",
                    fontSize: 16,
                  }}
                >
                  {value}
                </Text>
              </View>
            ))}
          </View>
          {items.length ? (
            <View
              style={{
                marginTop: 14,
                padding: 12,
                borderRadius: 12 * c.rs,
                backgroundColor: c.design === "schlicht" ? "transparent" : c.surface,
                gap: 6,
                flexShrink: 1,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text
                  style={{ color: c.textFaint, fontSize: 9, fontWeight: "700", letterSpacing: 1.5 }}
                >
                  {t("share.exercisesHead")}
                </Text>
                <Text style={{ color: c.textFaint, fontSize: 9 }}>
                  {t("share.exercises", { count: items.length })}
                </Text>
              </View>
              {shown.map(({ en, best }) => {
                const pr = prIds.has(en.exerciseId);
                return (
                  <View
                    key={en.exerciseId + best.best}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      borderTopWidth: 1,
                      borderColor: c.border,
                      paddingTop: 5,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={{ color: c.text, fontWeight: "600", fontSize: 12 }}
                      >
                        {name(en)}
                      </Text>
                      <Text style={{ color: c.textDim, fontSize: 9 }}>{best.sub}</Text>
                    </View>
                    {pr ? <Icon name="trophy" size={12} color={c.accentText} /> : null}
                    <Text
                      numberOfLines={1}
                      style={{
                        color: pr ? c.accentText : c.text,
                        fontWeight: "800",
                        fontSize: 12,
                        maxWidth: 150,
                      }}
                    >
                      {best.best}
                    </Text>
                  </View>
                );
              })}
              {more ? (
                <Text
                  style={{
                    color: c.textDim,
                    fontSize: 11,
                    borderTopWidth: 1,
                    borderColor: c.border,
                    paddingTop: 5,
                  }}
                >
                  {t("share.more", { count: more })}
                </Text>
              ) : null}
            </View>
          ) : null}
          <Text
            style={{
              position: "absolute",
              bottom: 18,
              left: 0,
              right: 0,
              textAlign: "center",
              color: c.textFaint,
              fontSize: 10,
              fontWeight: "600",
            }}
          >
            {t("share.trackedImage", { app: app.name })}
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8, width: W }}>
          <Pressable
            accessibilityRole="button"
            disabled={busy || !logoReady}
            onPress={() => void shareImage()}
            style={{
              flex: 1,
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              justifyContent: "center",
              padding: 13,
              borderRadius: c.radius,
              backgroundColor: c.btnBg,
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Icon name="share" size={18} color={c.btnFg} />
            <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("share.image")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void Share.share({
                title: app.name,
                message: workoutText(model, workout, f, t, app.name),
              })
            }
            style={{
              flex: 1,
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              justifyContent: "center",
              padding: 13,
              borderRadius: c.radius,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Icon name="file" size={18} color={c.text} />
            <Text style={{ color: c.text, fontWeight: "600" }}>{t("share.text")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
