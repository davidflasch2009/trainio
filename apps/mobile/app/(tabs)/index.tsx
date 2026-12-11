import { streak, weekVolume } from "@trainio/core/analytics";
import { dayNumber, isoDate, weekday, weekStartOf } from "@trainio/core/dates";
import { formatter, type Format } from "@trainio/core/format";
import type { IconName } from "@trainio/core/icons";
import type { Model } from "@trainio/core/model";
import { nextPlanDay } from "@trainio/core/templates";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDraft, useMinute, workoutDraft } from "../../src/draft.ts";
import { language, t } from "../../src/i18n.ts";
import { Icon } from "../../src/icon.tsx";
import { useModel } from "../../src/store.ts";
import { radius, usePalette, type Palette } from "../../src/theme.ts";
import { startWorkout } from "../../src/workouts.tsx";

const weekdays = ["wd.0", "wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6"] as const;
const months = [
  "month.0",
  "month.1",
  "month.2",
  "month.3",
  "month.4",
  "month.5",
  "month.6",
  "month.7",
  "month.8",
  "month.9",
  "month.10",
  "month.11",
] as const;

const nextOf = (model: Model, today: number) =>
  model.activePlan
    ? nextPlanDay(
        model.activePlan,
        model.templateById,
        today,
        model.index.rows.some((r) => r.day === today),
      )
    : null;

/** The next plan day starts at once; without one, or while a workout runs, Training opens. */
function startNext(model: Model, today: number) {
  const next = nextOf(model, today);
  if (next && !workoutDraft.get()) startWorkout(model, next.template);
  router.navigate("/training");
}

function Tile({
  icon,
  label,
  c,
  children,
  onPress,
}: {
  icon: IconName;
  label: string;
  c: Palette;
  children: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={{
        flexBasis: "47%",
        flexGrow: 1,
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: radius,
        padding: 14,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name={icon} size={15} color={c.textDim} />
        <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      </View>
      {children}
    </Pressable>
  );
}

function Delta({
  current,
  previous,
  f,
  c,
}: {
  current: number;
  previous: number;
  f: Format;
  c: Palette;
}) {
  if (!previous) return null;
  const d = (current - previous) / Math.abs(previous);
  const flat = Math.abs(d) < 0.005;
  return (
    <Text
      style={{
        color: flat ? c.textDim : d > 0 ? c.success : c.danger,
        fontSize: 12,
        fontWeight: "600",
      }}
    >
      {flat ? `${f.number(d * 100, 0)} %` : `${d > 0 ? "↑ +" : "↓ "}${f.number(d * 100, 0)} %`}
    </Text>
  );
}

/** Start: today's figures, starting, the recent workouts. */
export default function Start() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const draft = useDraft();
  const now = useMinute();
  const f = formatter(language, model.settings.unit);
  const today = dayNumber(isoDate(new Date(now)));
  const { rows } = model.index;
  const { weekStart } = model.settings;
  const week = weekStartOf(today, weekStart);
  const run = streak(rows, today, weekStart);
  const { volume, before } = weekVolume(rows, today, weekStart);
  const next = nextOf(model, today);
  const recent = rows.slice(-3).toReversed();
  const value = { color: c.text, fontSize: 24, fontWeight: "700" } as const;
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
            borderRadius: radius,
            padding: 14,
            gap: 6,
          }}
        >
          <Text style={{ color: c.accentText, fontWeight: "700", fontSize: 12 }}>LIVE</Text>
          <Text style={{ color: c.text, fontWeight: "700", fontSize: 18 }}>{draft.name}</Text>
        </Pressable>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Tile icon="flame" label={t("tile.streak")} c={c}>
          <Text style={value}>
            {`${run.current} `}
            <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>
              {t("unit.weeks", { count: run.current })}
            </Text>
          </Text>
          <View style={{ flexDirection: "row", gap: 5 }}>
            {Array.from({ length: 7 }, (_, i) => (
              <View
                key={weekdays[weekday(week + i)]}
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: run.days.has(week + i) ? c.accent : c.surface3,
                  borderWidth: week + i === today ? 1.5 : 0,
                  borderColor: c.accent,
                }}
              />
            ))}
          </View>
        </Tile>
        <Tile icon="bolt" label={t("tile.volume")} c={c}>
          <Text style={value}>{f.volume(volume)}</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Text style={{ color: c.textDim, fontSize: 12 }}>{t("tile.thisWeek")}</Text>
            <Delta current={volume} previous={before} f={f} c={c} />
          </View>
        </Tile>
        <Tile icon="trophy" label={t("tile.workouts")} c={c}>
          <Text style={value}>{rows.length}</Text>
          {rows.length ? null : (
            <Text style={{ color: c.textDim, fontSize: 12 }}>{t("tile.letsGo")}</Text>
          )}
        </Tile>
        <Tile icon="calendar" label={t("tile.next")} c={c} onPress={() => startNext(model, today)}>
          <Text numberOfLines={1} style={{ ...value, fontSize: 18 }}>
            {next ? next.template.name : model.activePlan ? t("tile.noDays") : t("tile.makePlan")}
          </Text>
        </Tile>
      </View>
      <Pressable
        onPress={() => startNext(model, today)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          backgroundColor: c.accent,
          borderRadius: radius,
          paddingVertical: 15,
        }}
      >
        <Icon name="play" size={18} color={c.accentInk} />
        <Text style={{ color: c.accentInk, fontWeight: "700", fontSize: 16 }}>
          {draft ? t("start.continue") : t("start.workout")}
        </Text>
      </Pressable>
      <Text style={{ color: c.text, fontSize: 20, fontWeight: "700", marginTop: 6 }}>
        {t("start.recent")}
      </Text>
      {recent.length ? (
        recent.map((r) => {
          const [, month = 1, day = 1] = r.date.split("-").map(Number);
          return (
            <View
              key={r.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                backgroundColor: c.surface,
                borderColor: c.border,
                borderWidth: 1,
                borderRadius: radius,
                padding: 12,
              }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: radius,
                  backgroundColor: c.surface2,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>{day}</Text>
                <Text style={{ color: c.textDim, fontSize: 10, fontWeight: "700" }}>
                  {t(months[month - 1] ?? "month.0").toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: c.text, fontWeight: "700", fontSize: 15 }}>
                  {r.name}
                </Text>
                <Text style={{ color: c.textDim, fontSize: 13, marginTop: 2 }}>
                  {`${f.duration(r.durationSec)}${r.sets || !r.cardioSec ? `  ·  ${f.volume(r.volume)}` : ""}`}
                </Text>
              </View>
            </View>
          );
        })
      ) : (
        <View style={{ backgroundColor: c.surface, borderRadius: radius, padding: 20 }}>
          <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>
            {t("start.emptyTitle")}
          </Text>
          <Text style={{ color: c.textDim, marginTop: 6 }}>{t("start.emptyText")}</Text>
        </View>
      )}
    </ScrollView>
  );
}
