import { WorkoutRow } from "../../src/history.tsx";
import { dayNumber, isoDate } from "@trainio/core/dates";
import { formatter } from "@trainio/core/format";
import { tilesOf } from "@trainio/core/tiles";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDraft, useMinute } from "../../src/draft.ts";
import { Goals } from "../../src/goals.tsx";
import { HeartCard } from "../../src/heart-plan.tsx";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { useModel } from "../../src/store.ts";
import { StartTile, startNext } from "../../src/start-tiles.tsx";
import { usePalette } from "../../src/theme.ts";

/** Start: today's figures, starting, the recent workouts. */
export default function Start() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const draft = useDraft();
  const now = useMinute();
  const f = formatter(language, model.settings.unit);
  const today = dayNumber(isoDate(new Date(now)));
  const count = model.settings.homeRecent;
  const recent = count ? model.index.rows.slice(-count).toReversed() : [];
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 14, padding: 16, paddingTop: insets.top + 16 }}
    >
      <Text style={{ color: c.text, fontSize: 26, fontWeight: "700" }}>
        {new Date(now).toLocaleDateString(language, {
          weekday: "long",
          day: "numeric",
          month: "long",
        })}
      </Text>
      {draft ? (
        <Pressable
          onPress={() => router.navigate("/training")}
          style={{
            backgroundColor: c.surface,
            borderColor: c.accent,
            borderWidth: 1,
            borderRadius: c.radius,
            padding: 14,
            gap: 6,
          }}
        >
          <Text style={{ color: c.accentText, fontWeight: "700", fontSize: 12 }}>LIVE</Text>
          <Text style={{ color: c.text, fontWeight: "700", fontSize: 18 }}>{draft.name}</Text>
        </Pressable>
      ) : null}
      {model.settings.homeStats ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {tilesOf(model.settings.homeTiles, model.settingsFields).on.map((k) => (
            <StartTile key={k} kind={k} model={model} today={today} now={now} f={f} c={c} />
          ))}
        </View>
      ) : null}
      <Pressable
        onPress={() => startNext(model, today)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          ...c.btn,
          borderRadius: c.radius,
          paddingVertical: 15,
        }}
      >
        <Icon name="play" size={18} color={c.btnFg} />
        <Text style={{ color: c.btnFg, fontWeight: "700", fontSize: 16 }}>
          {draft ? t("start.continue") : t("start.workout")}
        </Text>
      </Pressable>
      <HeartCard model={model} today={today} c={c} />
      <Goals model={model} f={f} c={c} />
      {count ? (
        <>
          <Text style={{ color: c.text, fontSize: 20, fontWeight: "700", marginTop: 6 }}>
            {t("start.recent")}
          </Text>
          {recent.length ? (
            recent.map((r) => <WorkoutRow key={r.id} row={r} f={f} />)
          ) : (
            <View style={{ backgroundColor: c.surface, borderRadius: c.radius, padding: 20 }}>
              <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>
                {t("start.emptyTitle")}
              </Text>
              <Text style={{ color: c.textDim, marginTop: 6 }}>{t("start.emptyText")}</Text>
            </View>
          )}
        </>
      ) : null}
    </ScrollView>
  );
}
