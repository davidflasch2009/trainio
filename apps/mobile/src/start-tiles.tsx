import { streak, weekVolume } from "@trainio/core/analytics";
import { weekday, weekStartOf } from "@trainio/core/dates";
import { relativeDay, type Format } from "@trainio/core/format";
import { heartOf } from "@trainio/core/heart-view";
import { exerciseName } from "@trainio/core/i18n";
import type { IconName } from "@trainio/core/icons";
import type { Model } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { nextPlanDay } from "@trainio/core/templates";
import {
  consistency,
  latestAnd4wBefore,
  liftSessions,
  monthCounts,
  recentScore,
  weekPair,
  type TileKey,
} from "@trainio/core/tiles";
import { toUnit } from "@trainio/core/units";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { workoutDraft } from "./draft.ts";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { vo2Labels } from "./progress-heart.tsx";
import type { Palette } from "./theme.ts";
import { Delta } from "./ui.tsx";
import { startWorkout } from "./workouts.tsx";

const weekdays = ["wd.0", "wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6"] as const;
const longDays = [
  "weekday.0",
  "weekday.1",
  "weekday.2",
  "weekday.3",
  "weekday.4",
  "weekday.5",
  "weekday.6",
] as const;

export const nextOf = (model: Model, today: number) =>
  model.activePlan
    ? nextPlanDay(
        model.activePlan,
        model.templateById,
        today,
        model.index.rows.some((r) => r.day === today),
      )
    : null;

/** The next plan day starts at once; without one, or while a workout runs, Training opens. */
export function startNext(model: Model, today: number) {
  const next = nextOf(model, today);
  if (next && !workoutDraft.get()) startWorkout(model, next.template);
  router.navigate("/training");
}

function Tile({
  icon,
  label,
  info,
  c,
  children,
  onPress,
}: {
  icon: IconName | null;
  label: string;
  info?: string | undefined;
  c: Palette;
  children: ReactNode;
  onPress?: (() => void) | undefined;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={{ flexBasis: "47%", flexGrow: 1, ...c.card, padding: 14, gap: 6 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {icon ? <Icon name={icon} size={15} color={c.textDim} /> : null}
        <Text
          numberOfLines={1}
          style={{ color: c.textDim, fontSize: 13, fontWeight: "600", flexShrink: 1 }}
        >
          {label}
        </Text>
        {info ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={8}
            onPress={() => Alert.alert(label, info)}
          >
            <Icon name="info" size={14} color={c.textFaint} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </Pressable>
  );
}

/** One start page tile, as web's. */
export function StartTile({
  kind,
  model,
  today,
  now,
  f,
  c,
}: {
  kind: TileKey;
  model: Model;
  today: number;
  now: number;
  f: Format;
  c: Palette;
}) {
  const { index, settings, settingsFields } = model;
  const rows = index.rows;
  const unit = settings.unit;
  const on = (k: string) => feature(settingsFields, k);
  const plain = settings.design === "schlicht";
  const value = { color: c.text, fontSize: 24, fontWeight: "700" } as const;
  const small = { color: c.textDim, fontSize: 13, fontWeight: "600" } as const;
  const sub = { color: c.textDim, fontSize: 12 } as const;
  const big = (v: ReactNode, unitText?: string) => (
    <Text numberOfLines={1} style={value}>
      {v}
      {unitText ? <Text style={small}>{` ${unitText}`}</Text> : null}
    </Text>
  );
  const vsLastWeek = (a: number, b: number) => (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
      <Text style={sub}>{t("tile.thisWeek")}</Text>
      <Delta current={a} previous={b} f={f} c={c} />
    </View>
  );
  const in4w = (current: number, old: number) => {
    const x = toUnit(current - old, unit);
    return t("tile.in4w", { delta: `${x > 0 ? "+" : ""}${f.number(x, 1)}`, unit });
  };
  const rel = (day: number) => relativeDay(t, day, today);
  const progress = (tab?: string) =>
    on("f_progress")
      ? () => router.navigate(tab ? `/progress?tab=${tab}` : "/progress")
      : undefined;
  switch (kind) {
    case "streak": {
      const run = streak(rows, today, settings.weekStart);
      const week = weekStartOf(today, settings.weekStart);
      return (
        <Tile
          icon={plain ? null : "flame"}
          label={t("tile.streak")}
          info={plain ? undefined : t("tile.streakInfo")}
          c={c}
        >
          {big(run.current, t("unit.weeks", { count: run.current }))}
          {plain ? null : (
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
          )}
        </Tile>
      );
    }
    case "volume": {
      const { volume, before } = weekVolume(rows, today, settings.weekStart);
      return (
        <Tile
          icon={plain ? null : "bolt"}
          label={t(plain ? "tile.volumeWeek" : "tile.volume")}
          info={plain ? undefined : t("tile.volumeInfo")}
          c={c}
        >
          {big(f.volume(volume))}
          {plain ? null : vsLastWeek(volume, before)}
        </Tile>
      );
    }
    case "workouts":
      return (
        <Tile icon={plain ? null : "trophy"} label={t("tile.workouts")} c={c}>
          {big(rows.length)}
          {rows.length || plain ? null : <Text style={sub}>{t("tile.letsGo")}</Text>}
        </Tile>
      );
    case "next": {
      const next = nextOf(model, today);
      const when = next
        ? next.inDays === 0
          ? t("start.today")
          : next.inDays === 1
            ? t("start.tomorrow")
            : t(longDays[next.dow] ?? "weekday.0")
        : t("tile.next");
      return (
        <Tile
          icon="calendar"
          label={plain ? t("tile.next") : when}
          c={c}
          onPress={() => startNext(model, today)}
        >
          <Text numberOfLines={1} style={{ ...value, fontSize: 18 }}>
            {next
              ? next.template.name
              : plain
                ? t(model.activePlan ? "tile.noDays" : "tile.makePlanPlain")
                : "–"}
          </Text>
          {next || plain ? null : (
            <Text numberOfLines={1} style={sub}>
              {t(model.activePlan ? "tile.noDays" : "tile.makePlan")}
            </Text>
          )}
        </Tile>
      );
    }
    case "score": {
      const score = recentScore(index, today);
      return (
        <Tile icon="target" label={t("tile.score")} info={t("tile.scoreInfo")} c={c}>
          {big(score.mean === null ? "–" : f.number(score.mean, 0))}
          <Text style={sub}>
            {score.last === null ? t("tile.noScore") : t("tile.lastScore", { score: score.last })}
          </Text>
        </Tile>
      );
    }
    case "sets":
    case "time":
    case "cardio": {
      const key = kind === "sets" ? "sets" : kind === "time" ? "durationSec" : "cardioSec";
      const p = weekPair(rows, today, settings.weekStart, key);
      return (
        <Tile
          icon={kind === "sets" ? "layers" : kind === "time" ? "timer" : "heart"}
          label={t(`tile.${kind}`)}
          c={c}
          {...(kind === "cardio" && (on("f_cardio") || on("f_heart"))
            ? { onPress: progress("cardio") }
            : {})}
        >
          {big(kind === "sets" ? p.now : p.now ? f.duration(p.now) : "0 min")}
          {vsLastWeek(p.now, p.before)}
        </Tile>
      );
    }
    case "month": {
      const m = monthCounts(rows, today, new Date(now));
      return (
        <Tile icon="calendar" label={t("tile.month")} c={c}>
          {big(m.now)}
          <Text style={sub}>{t("tile.lastMonth", { count: m.before })}</Text>
        </Tile>
      );
    }
    case "last": {
      const r = rows.at(-1);
      return (
        <Tile
          icon="history"
          label={t("tile.last")}
          c={c}
          {...(r
            ? { onPress: () => router.push({ pathname: "/workout/[id]", params: { id: r.id } }) }
            : {})}
        >
          <Text numberOfLines={1} style={{ ...value, fontSize: 18 }}>
            {r ? r.name : "–"}
          </Text>
          <Text numberOfLines={1} style={sub}>
            {r ? `${rel(r.day)} · ${f.duration(r.durationSec)}` : t("tile.noneYet")}
          </Text>
        </Tile>
      );
    }
    case "consistency": {
      const { goal, hit } = consistency(model, today);
      return (
        <Tile icon="target" label={t("tile.consistency")} c={c}>
          {big(hit, t("tile.of8"))}
          <Text style={sub}>{t("tile.goalHit", { goal })}</Text>
        </Tile>
      );
    }
    case "prs": {
      const events = index.prEvents.filter((p) => p.day > today - 30);
      const last = events.at(-1);
      return (
        <Tile
          icon="trophy"
          label={t("tile.prs")}
          c={c}
          {...(on("f_strength") ? { onPress: progress("strength") } : {})}
        >
          {big(events.length, t("tile.in30"))}
          <Text numberOfLines={1} style={sub}>
            {last
              ? `${exerciseName(t, model.exerciseById.get(last.exerciseId))} · ${rel(last.day)}`
              : t("tile.noneYetPl")}
          </Text>
        </Tile>
      );
    }
    case "lift": {
      const ex = model.exerciseById.get(settings.homeLiftEx);
      const { last: l, old } = ex
        ? latestAnd4wBefore(liftSessions(index, ex.id))
        : { last: undefined, old: undefined };
      return (
        <Tile
          icon="trendUp"
          label={ex ? exerciseName(t, ex) : t("tile.lift")}
          c={c}
          {...(ex
            ? { onPress: () => router.push({ pathname: "/exercise/[id]", params: { id: ex.id } }) }
            : {})}
        >
          {big(l ? f.number(toUnit(l.best, unit), 1) : "–", l ? unit : undefined)}
          <Text numberOfLines={1} style={sub}>
            {!ex
              ? t("tile.pickExercise")
              : l
                ? old
                  ? in4w(l.best, old.best)
                  : t("tile.estimated", { when: rel(l.day) })
                : t("tile.notTrained")}
          </Text>
        </Tile>
      );
    }
    case "bw": {
      const { last: l, old } = latestAnd4wBefore(model.bodyWeights);
      return (
        <Tile icon="scale" label={t("tile.bodyWeight")} c={c} onPress={progress("body")}>
          {big(l ? f.number(toUnit(l.kg, unit), 1) : "–", l ? unit : undefined)}
          <Text style={sub}>
            {l ? (old ? in4w(l.kg, old.kg) : rel(l.day)) : t("tile.notEntered")}
          </Text>
        </Tile>
      );
    }
    case "rhr":
    case "vo2":
    case "heart": {
      const h = heartOf(model, today, workoutDraft.get());
      if (kind === "rhr")
        return (
          <Tile
            icon="heart"
            label={t("hr.rhr")}
            c={c}
            onPress={() => router.push("/heart-measure")}
          >
            {big(h.now ? h.now.last.bpm : "–", "/min")}
            <Text numberOfLines={1} style={sub}>
              {h.now
                ? h.now.today
                  ? t("hr.measuredToday")
                  : `${rel(h.now.last.day)} · ${t("hr.measureNow")}`
                : t("hr.tapToMeasure")}
            </Text>
          </Tile>
        );
      if (kind === "vo2")
        return (
          <Tile icon="heart" label="VO2max" c={c} onPress={progress("cardio")}>
            {big(h.vo2 ? f.number(h.vo2.v, 1) : "–", h.vo2 ? "ml/kg/min" : undefined)}
            <Text numberOfLines={1} style={sub}>
              {h.vo2
                ? `${h.vo2Class === null ? "" : `${t(vo2Labels[h.vo2Class] ?? "vo2.0")} · `}${t(h.vo2.estimated ? "hr.estimated" : "hr.measured")}`
                : !h.max
                  ? t("hr.noBirthYear")
                  : t("hr.measureFirst")}
            </Text>
          </Tile>
        );
      if (h.planWeek)
        return (
          <Tile icon="heart" label={t("hp.week")} c={c} onPress={progress("cardio")}>
            {big(h.planWeek.sessions, t("hp.ofSessions", { n: h.planWeek.plan.sessions }))}
            <Text numberOfLines={1} style={sub}>
              {t("hp.weekSub", {
                z2: h.planWeek.z2,
                z2Goal: h.planWeek.plan.z2,
                hard: h.planWeek.hard,
                hardGoal: h.planWeek.plan.hard,
              })}
            </Text>
          </Tile>
        );
      const byWorkout = new Map<string, number>();
      for (const it of h.thisWeek)
        byWorkout.set(it.workoutId, (byWorkout.get(it.workoutId) ?? 0) + it.seconds);
      return (
        <Tile icon="heart" label={t("hp.week")} c={c} onPress={() => router.push("/heart-plan")}>
          {big([...byWorkout.values()].filter((s) => s >= 600).length, t("hp.sessionsSmall"))}
          <Text numberOfLines={1} style={sub}>
            {t("hp.setUp")}
          </Text>
        </Tile>
      );
    }
  }
  return null;
}
