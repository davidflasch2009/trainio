import { formatter } from "@trainio/core/format";
import { muscleLabel } from "@trainio/core/i18n";
import { muscles } from "@trainio/core/exercises";
import {
  frequencyMuscles,
  isLongDay,
  planDayName,
  planOk,
  planTip,
  type PlanCheck,
} from "@trainio/core/plans";
import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { analysisOf, checkLabel, Mark, perWeek, type Analysis } from "../src/plan-analysis.tsx";
import { useModel } from "../src/store.ts";
import { usePalette, type Palette } from "../src/theme.ts";
import { days } from "../src/week.ts";

const scheduleOf = (json: string | undefined) => {
  try {
    const value: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(value)
      ? days.map((i) => {
          const id: unknown = value[i];
          return typeof id === "string" ? id : null;
        })
      : [];
  } catch {
    return [];
  }
};

function Gauge({
  value,
  lo,
  hi,
  max,
  ok,
  c,
}: {
  value: number;
  lo: number;
  hi: number;
  max: number;
  ok: boolean | null;
  c: Palette;
}) {
  const pc = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%` as const;
  return (
    <View style={{ height: 10, borderRadius: 5, backgroundColor: c.surface3, marginVertical: 6 }}>
      <View
        style={{
          position: "absolute",
          left: pc(lo),
          width: `${Math.max(0, Math.min(100, ((hi - lo) / max) * 100))}%`,
          height: 10,
          backgroundColor: ok ? c.accentSoft : c.surface2,
          borderRadius: 5,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: pc(value),
          top: -3,
          width: 4,
          height: 16,
          marginLeft: -2,
          borderRadius: 2,
          backgroundColor: ok ? c.success : c.danger,
        }}
      />
    </View>
  );
}

function Check({
  a,
  k,
  extra,
  info,
  c,
  children,
}: {
  a: Analysis;
  k: PlanCheck;
  extra?: string;
  info?: string;
  c: Palette;
  children?: ReactNode;
}) {
  const tip = planTip(a, k, t);
  return (
    <View style={{ ...c.card, padding: 14, gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ color: c.text, fontWeight: "700", flex: 1 }}>{checkLabel(k)}</Text>
        {info ? (
          <Pressable accessibilityRole="button" onPress={() => Alert.alert(checkLabel(k), info)}>
            <Icon name="info" size={18} color={c.textDim} />
          </Pressable>
        ) : null}
        {extra ? <Text style={{ color: c.text, fontWeight: "700" }}>{extra}</Text> : null}
        <Mark ok={planOk(a, k)} c={c} />
      </View>
      {children}
      {tip ? (
        <Text style={{ color: tip.tip ? c.text : c.textDim, fontSize: 13 }}>
          {tip.tip ? "ⓘ " : ""}
          {tip.text}
        </Text>
      ) : null}
    </View>
  );
}

/** Plan-Analyse: balance, frequency, recovery, volume and duration of a weekly plan. */
export default function PlanAnalysisScreen() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const params = useLocalSearchParams<{ name?: string; schedule?: string }>();
  const schedule = scheduleOf(params.schedule);
  const a = analysisOf(model, schedule);
  const f = formatter(language, model.settings.unit);
  const head = {
    color: c.textDim,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginTop: 8,
  } as const;
  const average = (pick: (d: Analysis["loads"][number]) => number) =>
    a.loads.reduce((sum, d) => sum + pick(d), 0) / a.loads.length;
  const cell = (text: string | number, flex = 1, right = true) => (
    <Text style={{ flex, color: c.text, fontSize: 13, textAlign: right ? "right" : "left" }}>
      {text}
    </Text>
  );
  return (
    <ScrollView
      style={{ flex: 1, marginTop: insets.top, backgroundColor: c.bg }}
      contentContainerStyle={{
        gap: 12,
        padding: 16,
        paddingTop: 8,
        paddingBottom: insets.bottom + 32,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, justifyContent: "center" }}
        >
          <Icon name="chevL" size={22} color={c.text} />
        </Pressable>
        <Text numberOfLines={1} style={{ color: c.text, fontSize: 20, fontWeight: "700", flex: 1 }}>
          {t("pa.sheetTitle", { name: params.name || t("plan.title") })}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => Alert.alert(t("pa.title"), t("pa.info"))}
        >
          <Icon name="info" size={20} color={c.textDim} />
        </Pressable>
      </View>
      {!a.days.length ? (
        <View style={{ ...c.card, padding: 20, gap: 6 }}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("pa.noDaysTitle")}</Text>
          <Text style={{ color: c.textDim }}>{t("pa.noDaysText")}</Text>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: 4 }}>
            {days.map((i) => {
              const id = schedule[i];
              const tpl = id ? model.templateById.get(id) : undefined;
              return (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    minHeight: 52,
                    borderRadius: 8 * c.rs,
                    padding: 4,
                    alignItems: "center",
                    backgroundColor: tpl ? c.accentSoft : c.surface2,
                  }}
                >
                  <Text style={{ color: c.textDim, fontSize: 11, fontWeight: "600" }}>
                    {planDayName(t, i)}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={{ color: tpl ? c.text : c.textFaint, fontSize: 10, textAlign: "center" }}
                  >
                    {tpl ? tpl.name : "–"}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={{ color: c.textDim }}>{perWeek(a, f.number)}</Text>
          <Text style={head}>{t("pa.balance").toUpperCase()}</Text>
          <Check
            a={a}
            k="pushPull"
            info={t("pa.pushPullInfo")}
            {...(a.pushPull.value === null ? {} : { extra: f.number(a.pushPull.value, 2) })}
            c={c}
          >
            <Text style={{ color: c.textDim, fontSize: 13 }}>
              {t("pa.pushPullSets", { pull: a.pull, push: a.push })}
            </Text>
            {a.pushPull.value === null ? null : (
              <Gauge value={a.pushPull.value} lo={0.8} hi={1.2} max={2} ok={a.pushPull.ok} c={c} />
            )}
          </Check>
          <Check
            a={a}
            k="legsUpper"
            info={t("pa.legsUpperInfo")}
            {...(a.legsUpper.value === null ? {} : { extra: f.number(a.legsUpper.value, 2) })}
            c={c}
          >
            <Text style={{ color: c.textDim, fontSize: 13 }}>
              {t("pa.legsUpperSets", { legs: a.legs, upper: a.push + a.pull })}
            </Text>
            {a.legsUpper.value === null ? null : (
              <Gauge
                value={a.legsUpper.value}
                lo={0.4}
                hi={0.8}
                max={1.5}
                ok={a.legsUpper.ok}
                c={c}
              />
            )}
          </Check>
          <Text style={head}>{t("pa.frequencyRecovery").toUpperCase()}</Text>
          <Check a={a} k="frequency" info={t("pa.frequencyInfo")} c={c}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {frequencyMuscles(a).map((m) => {
                const n = a.frequency.get(m) ?? 0;
                return (
                  <Text
                    key={m}
                    style={{
                      color: n >= 2 ? c.success : n ? c.gold : c.danger,
                      borderWidth: 1,
                      borderColor: n >= 2 ? c.success : n ? c.gold : c.danger,
                      borderRadius: 999,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      fontSize: 12,
                    }}
                  >
                    {`${muscleLabel(t, m)} `}
                    <Text style={{ fontWeight: "700" }}>{`${n}×`}</Text>
                  </Text>
                );
              })}
            </View>
          </Check>
          <Check a={a} k="recovery" c={c}>
            {a.overlaps.length ? (
              a.overlaps.map((r) => {
                const known = muscles.find((m) => m === r.muscle);
                const muscle = known ? muscleLabel(t, known) : r.muscle;
                return (
                  <Text key={`${r.muscle}-${r.from}`} style={{ color: c.text, fontSize: 13 }}>
                    <Text style={{ fontWeight: "700" }}>{muscle}</Text>
                    <Text style={{ color: c.textDim }}>
                      {` ${t("pa.overlap", { from: planDayName(t, r.from), to: planDayName(t, r.to), a: r.sets[0], b: r.sets[1] })}`}
                    </Text>
                  </Text>
                );
              })
            ) : (
              <Text style={{ color: c.textDim, fontSize: 13 }}>{t("pa.recoveryOk")}</Text>
            )}
          </Check>
          <Text style={head}>{t("pa.volumeDuration").toUpperCase()}</Text>
          <Check a={a} k="volume" c={c}>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {cell(t("pa.day"), 1, false)}
              {cell(t("pa.workout"), 2.5, false)}
              {cell(t("pa.exercises"), 1.2)}
              {cell(t("pa.sets"), 1)}
              {cell(t("pa.minutes"), 1)}
            </View>
            {a.loads.map((d) => (
              <View
                key={d.day}
                style={{
                  flexDirection: "row",
                  gap: 6,
                  paddingVertical: 4,
                  borderTopWidth: 1,
                  borderColor: c.border,
                  backgroundColor: isLongDay(d) ? c.accentSoft : "transparent",
                }}
              >
                {cell(planDayName(t, d.day), 1, false)}
                {cell(d.template.name, 2.5, false)}
                {cell(d.exercises, 1.2)}
                {cell(d.sets, 1)}
                {cell(d.minutes, 1)}
              </View>
            ))}
            <View
              style={{
                flexDirection: "row",
                gap: 6,
                paddingVertical: 4,
                borderTopWidth: 1,
                borderColor: c.border,
              }}
            >
              {cell(t("pa.average"), 3.5, false)}
              {cell(
                f.number(
                  average((d) => d.exercises),
                  1,
                ),
                1.2,
              )}
              {cell(
                f.number(
                  average((d) => d.sets),
                  1,
                ),
                1,
              )}
              {cell(Math.round(average((d) => d.minutes)), 1)}
            </View>
          </Check>
        </>
      )}
    </ScrollView>
  );
}
