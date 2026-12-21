import {
  bodyEntryLabel,
  bodyRatios,
  fatSeries,
  goalWeightOut,
  measureSeries,
  rateRuleAt,
  rateState,
  rateText,
  validBodyWeight,
  weeklyChanges,
  weightEntry,
  weightTrend,
} from "@trainio/core/body";
import { dayNumber, isoDate, weekStartOf } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import type { IconName } from "@trainio/core/icons";
import type { Model } from "@trainio/core/model";
import { phasesOf } from "@trainio/core/progress";
import { feature } from "@trainio/core/settings";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, toUnit, weightInput } from "@trainio/core/units";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { BarChart, dateLabel, LineChart } from "./charts.tsx";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { Prompt, type PromptSpec } from "./prompt.tsx";
import { Big, Card, type ProgressProps } from "./progress-ui.tsx";
import { saveSettings, store } from "./store.ts";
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

/** Körper: today's weight, its trend and goal, the change per week against its goal, body fat,
 *  measurements and the history. */
export function Body({ model, f, today, range, c }: ProgressProps) {
  const { settings, settingsFields } = model;
  const unit = settings.unit;
  const on = (k: string) => feature(settingsFields, k);
  const u = (kg: number) => toUnit(kg, unit);
  const [text, setText] = useState("");
  const [prompt, setPrompt] = useState<PromptSpec | null>(null);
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
  const phases = phasesOf(settingsFields);
  const rule = (w: number) => rateRuleAt(w, phases, settingsFields, dayNumber);
  const rate = rule(weekStartOf(range.to, settings.weekStart));
  const rules = changes.map((x) => rule(x.w));
  const state = changes.map((x, i) => rateState(x.d, rules[i] ?? null));
  const ruled = rules.filter(Boolean).length;
  const rateName = rate?.phase?.name || (rate?.type ? t(`body.goal.${rate.type}`) : t("hr.goal"));
  const rateLabel = rate
    ? `${rateName}: ${t("body.rateRange", { lo: rateText(rate.lo, unit, f.number), hi: rateText(rate.hi, unit, f.number) })}`
    : t("body.setRate");
  const pick = (...keys: string[]) =>
    changes.map((x, i) => (keys.includes(state[i] ?? "") ? u(x.d) : 0));
  const { fat, lean } = fatSeries(model.bodyEntries, range.from, range.to);
  const sizes = measureSeries(model.bodyEntries, range.from, range.to);
  const ratios = bodyRatios(model.bodyEntries, settingsFields.sex);
  const goalWeight = () =>
    setPrompt({
      title: t("body.goalTitle"),
      label: t("body.goalLabel", { unit }),
      value: goal ? weightInput(goal, unit) : "",
      numeric: true,
      okLabel: t("phase.save"),
      ok: (v) => void saveSettings({ bwGoal: goalWeightOut(v, unit) }),
    });
  const chip = (label: string, onPress: () => void, icon?: IconName) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        alignSelf: "flex-start",
        backgroundColor: c.surface2,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: c.radius,
      }}
    >
      {icon ? <Icon name={icon} size={16} color={c.textDim} /> : null}
      <Text style={{ color: c.text, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
  const ratioRow = (label: string, value: number | null, note = "") => (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, paddingVertical: 4 }}>
      <Text style={{ color: c.text, flex: 1 }}>{label}</Text>
      <Text style={{ color: c.text, fontWeight: "700" }}>{value ? f.number(value, 2) : "–"}</Text>
      {note ? <Text style={{ color: c.textDim, fontSize: 12 }}>{note}</Text> : null}
    </View>
  );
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
        {chip(
          goal ? t("body.goalChip", { weight: f.weight(goal) }) : t("body.setGoal"),
          goalWeight,
          "target",
        )}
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
      <Card
        title={t("body.perWeek")}
        info={t(rate || ruled ? "body.perWeekInfoGoal" : "body.perWeekInfo")}
        c={c}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {chip(
            rateLabel,
            () =>
              rate?.phase
                ? router.push({ pathname: "/phase/[id]", params: { id: rate.phase.id } })
                : router.push("/body-rate"),
            "target",
          )}
          {rate?.phase ? chip(t("body.generalRate"), () => router.push("/body-rate")) : null}
        </View>
        {ruled ? (
          <Text style={{ color: c.textDim, fontSize: 13 }}>
            {t("body.hits", { hits: state.filter((k) => k === "ok").length, total: ruled })}
          </Text>
        ) : null}
        {changes.length ? (
          <BarChart
            unit={unit}
            labels={changes.map((x) => dateLabel(x.w))}
            guides={[{ value: 0 }]}
            bars={
              ruled
                ? [
                    { label: t("body.inRange"), values: pick("ok") },
                    { label: t("body.outside"), values: pick("low", "high") },
                    ...(state.includes("none")
                      ? [{ label: t("body.noRate"), values: pick("none") }]
                      : []),
                  ]
                : [{ label: t("body.perWeek"), values: changes.map((x) => u(x.d)) }]
            }
          />
        ) : (
          <Text style={{ color: c.textFaint }}>{t("body.needWeeks")}</Text>
        )}
      </Card>
      {on("f_bodyFat") && fat.length ? (
        <>
          <Card title={t("body.fat")} info={t("body.fatInfo")} c={c}>
            <Big value={`${f.number(fat.at(-1)?.y ?? 0, 1)} %`} small="" c={c} />
            <LineChart unit="%" series={[{ label: t("body.fatLegend"), points: fat }]} />
          </Card>
          {lean.length ? (
            <Card title={t("body.lean")} info={t("body.leanInfo")} c={c}>
              <Big value={f.weight(lean.at(-1)?.y ?? 0)} small="" c={c} />
              <LineChart
                unit={unit}
                series={[
                  { label: t("body.lean"), points: lean.map((p) => ({ x: p.x, y: u(p.y) })) },
                ]}
              />
            </Card>
          ) : null}
        </>
      ) : null}
      {on("f_measures") ? (
        <>
          {sizes.length ? (
            <Card title={t("body.sizesTitle")} info={t("body.sizesInfo")} c={c}>
              <Text style={{ color: c.textDim, fontSize: 13 }}>{t("body.sizesSub")}</Text>
              <LineChart
                unit="cm"
                guides={[{ value: 0 }]}
                series={sizes.map((s) => ({
                  label: t(`measure.${s.k}`),
                  points: s.data.map((p) => ({ x: p.x, y: p.y - (s.data[0]?.y ?? 0) })),
                  dots: s.data.length <= 30,
                }))}
              />
            </Card>
          ) : null}
          <Card title={t("body.ratios")} info={t("body.ratiosInfo")} c={c}>
            {ratioRow(t("body.shoulderWaist"), ratios.shoulderWaist)}
            {ratioRow(
              t("body.waistHip"),
              ratios.waistHip,
              ratios.waistHipHealthy === null
                ? ""
                : t(ratios.waistHipHealthy ? "body.healthy" : "body.raised"),
            )}
            {ratioRow(t("body.armThigh"), ratios.armThigh)}
          </Card>
        </>
      ) : null}
      {on("f_photos") ? (
        <Card title={t("body.photos")} info={t("body.photosInfo")} c={c}>
          {model.photos.length ? (
            <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
              {model.photos.map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={t("body.photoOf", { date: dateLabel(dayNumber(p.date)) })}
                  onPress={() => router.push({ pathname: "/photo-compare", params: { id: p.id } })}
                  style={{ gap: 4, alignItems: "center" }}
                >
                  <Image
                    source={{ uri: p.data }}
                    style={{ width: 84, aspectRatio: 3 / 4, borderRadius: c.radius }}
                    resizeMode="cover"
                  />
                  <Text style={{ color: c.textDim, fontSize: 12 }}>
                    {dateLabel(dayNumber(p.date))}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Text style={{ color: c.textFaint }}>{t("body.noPhotos")}</Text>
          )}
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
                {bodyEntryLabel(t, f, p, { fat: on("f_bodyFat"), measures: on("f_measures") })}
              </Text>
            </View>
            <Icon name="chevR" size={16} color={c.textFaint} />
          </Pressable>
        ))}
      </Card>
      {prompt ? <Prompt spec={prompt} onClose={() => setPrompt(null)} /> : null}
    </>
  );
}
