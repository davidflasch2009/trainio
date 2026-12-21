import {
  bodyEntryLabel,
  validBodyWeight,
  weeklyChanges,
  weightEntry,
  weightTrend,
} from "@trainio/core/body";
import { dayNumber, isoDate } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import type { Model } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, toUnit, weightInput } from "@trainio/core/units";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { BarChart, dateLabel, LineChart } from "./charts.tsx";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { Big, Card, type ProgressProps } from "./progress-ui.tsx";
import { store } from "./store.ts";
import { Delta } from "./ui.tsx";

const round2 = (v: number) => Math.round(v * 100) / 100;
const mean = (list: readonly number[]) =>
  list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;

/** Saves today's weight into today's body entry, as the web app's quick field does. */
function saveWeight(model: Model, text: string) {
  const unit = model.settings.unit;
  const v = parseNumber(text);
  if (!v) return Alert.alert(t("body.needWeight"));
  const kg = round2(fromUnit(v, unit));
  if (!validBodyWeight(kg))
    return Alert.alert(
      t("body.weightRange", {
        range: t("body.between", {
          lo: Math.round(toUnit(20, unit)),
          hi: Math.round(toUnit(400, unit)),
          unit,
        }),
      }),
    );
  const raw = new Map(store.docs().map((d) => [d.id, d.data]));
  const { id, fields } = weightEntry(
    model.bodyEntries,
    (entry) => raw.get(keyOf("progress", entry)),
    isoDate(),
    kg,
    Date.now(),
    newId,
  );
  void store.put(fields, keyOf("progress", id));
  return undefined;
}

/** Körper: today's weight, its trend and goal, the change per week and the history. */
export function Body({ model, f, today, range, c }: ProgressProps) {
  const { settings, settingsFields } = model;
  const unit = settings.unit;
  const u = (kg: number) => toUnit(kg, unit);
  const [text, setText] = useState("");
  const all = model.bodyWeights;
  const inRange = all.filter((p) => p.day >= range.from && p.day <= range.to);
  const latest = all.at(-1) ?? null;
  const monthAgo = latest ? all.findLast((p) => p.day <= latest.day - 28) : undefined;
  const goal =
    typeof settingsFields.bwGoal === "number" && settingsFields.bwGoal > 0
      ? settingsFields.bwGoal
      : null;
  const { perWeek, eta } = weightTrend(inRange, goal, latest, today);
  const signed = (d: number) =>
    `${d > 0.005 ? "+" : d < -0.005 ? "−" : "±"}${f.number(Math.abs(u(d)), Math.abs(d) < 1 ? 2 : 1)} ${unit}`;
  const sub = [
    perWeek === null ? "" : t("body.trend", { delta: signed(perWeek) }),
    goal
      ? `${t("body.goalIs", { weight: f.weight(goal) })}${latest ? ` · ${t("body.toGo", { weight: f.weight(Math.abs(goal - latest.kg)) })}` : ""}${eta ? ` · ${t("body.eta", { date: dateLabel(eta) })}` : ""}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const avg7 = inRange.map((p) => ({
    x: p.day,
    y: u(mean(all.filter((q) => q.day <= p.day && q.day > p.day - 7).map((q) => q.kg))),
  }));
  const changes = weeklyChanges(all, settings.weekStart, range.from, range.to);
  const entries = model.bodyEntries.toReversed().slice(0, 20);
  return (
    <>
      <Card title={t("body.todayAria", { unit })} c={c}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            placeholder={latest ? weightInput(latest.kg, unit) : t("body.weightPh")}
            placeholderTextColor={c.textFaint}
            onSubmitEditing={() => {
              saveWeight(model, text);
              setText("");
            }}
            style={{
              flex: 1,
              color: c.text,
              fontSize: 17,
              fontWeight: "600",
              backgroundColor: c.surface2,
              borderRadius: c.radius,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
          />
          <Text style={{ color: c.textDim }}>{unit}</Text>
          <Pressable
            onPress={() => {
              saveWeight(model, text);
              setText("");
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: c.btnBg,
              borderRadius: c.radius,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
          >
            <Icon name="check" size={18} color={c.btnFg} />
            <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("phase.save")}</Text>
          </Pressable>
        </View>
      </Card>
      <Card title={t("body.weight")} info={t("body.weightInfo")} c={c}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Big value={latest ? f.weight(latest.kg) : "–"} small="" c={c} />
          {latest && monthAgo ? (
            <Delta
              current={latest.kg}
              previous={monthAgo.kg}
              f={f}
              c={c}
              neutral
              text={(d) => `${d > 0 ? "+" : ""}${f.weight(d)}`}
            />
          ) : null}
        </View>
        {sub ? <Text style={{ color: c.textDim, fontSize: 13 }}>{sub}</Text> : null}
        {inRange.length ? (
          <LineChart
            unit={unit}
            series={[
              {
                label: t("body.measured"),
                points: inRange.map((p) => ({ x: p.day, y: u(p.kg) })),
                dots: inRange.length <= 90,
              },
              { label: t("hr.avg7Label"), points: avg7 },
            ]}
            {...(goal ? { guides: [{ value: u(goal), label: t("hr.goal") }] } : {})}
          />
        ) : null}
      </Card>
      {changes.length ? (
        <Card title={t("body.perWeek")} info={t("body.perWeekInfo")} c={c}>
          <BarChart
            unit={unit}
            labels={changes.map((x) => dateLabel(x.w))}
            guides={[{ value: 0 }]}
            bars={[{ label: t("body.perWeek"), values: changes.map((x) => u(x.d)) }]}
          />
        </Card>
      ) : null}
      <Card title={t("body.history")} c={c}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/body-entry")}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 }}
        >
          <Icon name="plus" size={18} color={c.accentText} />
          <Text style={{ color: c.accentText, fontWeight: "700" }}>{t("body.entry")}</Text>
        </Pressable>
        {entries.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/body-entry", params: { id: p.id } })}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              paddingVertical: 8,
              borderTopWidth: 1,
              borderTopColor: c.border,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "600" }}>
                {dateLabel(dayNumber(p.date))}
              </Text>
              <Text numberOfLines={1} style={{ color: c.textDim, fontSize: 12.5 }}>
                {bodyEntryLabel(t, f, p, {
                  fat: feature(settingsFields, "f_bodyFat"),
                  measures: feature(settingsFields, "f_measures"),
                })}
              </Text>
            </View>
            <Icon name="chevR" size={16} color={c.textFaint} />
          </Pressable>
        ))}
      </Card>
    </>
  );
}
