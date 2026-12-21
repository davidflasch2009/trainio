import { isoWeek, weekStartOf } from "@trainio/core/dates";
import { restingAt } from "@trainio/core/heart";
import { heartOf } from "@trainio/core/heart-view";
import { weeksOf } from "@trainio/core/volume";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { BarChart, dateLabel, LineChart } from "./charts.tsx";
import { useDraft } from "./draft.ts";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { PlanCard, quickHiit } from "./heart-plan.tsx";
import { Big, Card, type ProgressProps } from "./progress-ui.tsx";
import type { Palette } from "./theme.ts";
import { Delta } from "./ui.tsx";

const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
export const vo2Labels = ["vo2.0", "vo2.1", "vo2.2", "vo2.3", "vo2.4", "vo2.5", "vo2.6"] as const;
const zoneKeys = [1, 2, 3, 4, 5] as const;
const zoneColors = ["#3987e5", "#199e70", "#eda100", "#d95926", "#e5484d"] as const;

function Small({
  icon,
  label,
  onPress,
  c,
  primary = false,
}: {
  icon: "heart" | "list" | "plus" | "user" | "timer";
  label: string;
  onPress: () => void;
  c: Palette;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: primary ? 12 : 8,
        borderRadius: c.radius,
        backgroundColor: primary ? c.btnBg : "transparent",
        borderWidth: primary ? 0 : 1,
        borderColor: c.border,
        alignSelf: primary ? "stretch" : "flex-start",
      }}
    >
      <Icon name={icon} size={16} color={primary ? c.btnFg : c.text} />
      <Text style={{ color: primary ? c.btnFg : c.text, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

/** Herz: resting pulse, VO2max, zones and how hard the cardio was, over the chosen range. */
export function HeartSection({ model, f, today, range, c }: ProgressProps) {
  const draft = useDraft();
  const h = heartOf(model, today, draft);
  const p = h.plan;
  const inRange = h.rates.filter((x) => x.day >= range.from && x.day <= range.to);
  const first = inRange[0];
  const baseFirst = first ? restingAt(h.rates, first.day) : null;
  const estR = h.estimates.filter((x) => x.x >= range.from && x.x <= range.to);
  const measR = h.measured.filter((x) => x.x >= range.from && x.x <= range.to);
  const start = model.settings.weekStart;
  const weeks = weeksOf(range, start);
  const running = weeks.indexOf(weekStartOf(today, start));
  const items = h.items(range.from, range.to);
  const per = (k: string) =>
    weeks.map((w) =>
      Math.round(
        sum(
          items.filter((i) => i.effort === k && i.day >= w && i.day < w + 7).map((i) => i.seconds),
        ) / 60,
      ),
    );
  const eff = { easy: per("easy"), mod: per("mod"), hard: per("hard"), none: per("none") };
  const rated = sum(eff.easy) + sum(eff.mod) + sum(eff.hard);
  const showDelta = h.now && baseFirst !== null && first && first.day < h.now.last.day;
  const ageCta = (
    <Small
      icon="user"
      label={t("hr.enterBirthYear")}
      onPress={() => router.navigate("/more")}
      c={c}
    />
  );
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Small
            icon="heart"
            label={t("hr.measure")}
            onPress={() => router.push("/heart-measure")}
            c={c}
            primary
          />
        </View>
        <View style={{ flex: 1 }}>
          <Small
            icon="timer"
            label={t("hiit.title")}
            onPress={() => quickHiit(model)}
            c={c}
            primary
          />
        </View>
      </View>
      <PlanCard week={h.planWeek} title={t("hp.thisWeekTitle")} c={c} />
      <Card title={t("hr.rhr")} info={t("hr.rhrInfo")} c={c}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Big
            value={h.now ? f.number(h.now.base, 0) : "–"}
            small={
              h.now
                ? t("hr.rhrSmall", { bpm: h.now.last.bpm, when: dateLabel(h.now.last.day) })
                : t("hr.notMeasured")
            }
            c={c}
          />
          {showDelta && h.now && baseFirst !== null ? (
            <Delta
              current={h.now.base}
              previous={baseFirst}
              f={f}
              c={c}
              invert
              text={(x) => `${x > 0 ? "+" : ""}${f.number(x, 0)}`}
            />
          ) : null}
        </View>
        {showDelta && first ? (
          <Text style={{ color: c.textDim, fontSize: 12 }}>
            {t("hr.since", { date: dateLabel(first.day) })}
          </Text>
        ) : null}
        {inRange.length ? (
          <LineChart
            unit="/min"
            series={[
              {
                label: t("hr.avg7Label"),
                points: inRange.map((x) => ({
                  x: x.day,
                  y: Math.round((restingAt(h.rates, x.day) ?? x.bpm) * 10) / 10,
                })),
              },
              {
                label: t("hr.measurement"),
                points: inRange.map((x) => ({ x: x.day, y: x.bpm })),
                dots: true,
              },
            ]}
            {...(p?.rhrGoal ? { guides: [{ value: p.rhrGoal, label: t("hr.goal") }] } : {})}
          />
        ) : null}
        <Small
          icon="list"
          label={t("hr.allValues")}
          onPress={() => router.push("/heart-history")}
          c={c}
        />
      </Card>
      <Card title="VO2max" info={t("hr.vo2CardInfo")} c={c}>
        <Big
          value={h.vo2 ? f.number(h.vo2.v, 1) : "–"}
          small={
            h.vo2
              ? `ml/kg/min · ${t(h.vo2.estimated ? "hr.estimated" : "hr.measured")}`
              : !h.max
                ? t("hr.noBirthYear")
                : t("hr.measureFirst")
          }
          c={c}
        />
        {h.vo2Class !== null && h.age ? (
          <>
            <View style={{ flexDirection: "row", gap: 3 }}>
              {vo2Labels.map((k, i) => (
                <View
                  key={k}
                  style={{
                    flex: 1,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: i === h.vo2Class ? c.accent : c.surface3,
                  }}
                />
              ))}
            </View>
            <Text style={{ color: c.textDim, fontSize: 12 }}>
              <Text style={{ color: c.text, fontWeight: "700" }}>
                {t(vo2Labels[h.vo2Class] ?? "vo2.0")}
              </Text>
              {` ${t("hr.forAge", { age: h.age })}${h.age < 20 ? ` ${t("hr.from20")}` : ""}`}
            </Text>
          </>
        ) : null}
        {estR.length || measR.length ? (
          <LineChart
            series={[
              ...(estR.length ? [{ label: t("hr.estimatedLabel"), points: estR }] : []),
              ...(measR.length
                ? [{ label: t("hr.measuredLabel"), points: measR, dots: true }]
                : []),
            ]}
            {...(p?.vo2Goal ? { guides: [{ value: p.vo2Goal, label: t("hr.goal") }] } : {})}
          />
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {h.max ? null : ageCta}
          <Small
            icon="plus"
            label={t("hr.enterVo2")}
            onPress={() => router.push("/vo2-entry")}
            c={c}
          />
        </View>
      </Card>
      <Card title={t("hr.zones")} info={t("hr.zonesInfo")} c={c}>
        {h.zones && h.max ? (
          <>
            {h.zones.map((z) => (
              <View
                key={z.i}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: zoneColors[z.i - 1],
                  }}
                >
                  <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 12 }}>{z.i}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "600" }}>
                    {t(`hz.${zoneKeys[z.i - 1] ?? 1}`)}
                  </Text>
                  <Text style={{ color: c.textDim, fontSize: 11 }}>
                    {t(`hz.${zoneKeys[z.i - 1] ?? 1}.feel`)}
                  </Text>
                </View>
                <Text style={{ color: c.text, fontWeight: "700" }}>{`${z.lo}–${z.hi}`}</Text>
              </View>
            ))}
            <Text style={{ color: c.textDim, fontSize: 11 }}>
              {`${t("hr.maxPulse", { bpm: h.max.bpm })}${h.max.estimated ? ` ${t("hr.estimatedParen")}` : ""}${h.now ? ` · ${t("hr.restPulse", { bpm: Math.round(h.now.base) })}` : ` · ${t("hr.withoutRest")}`}`}
            </Text>
          </>
        ) : (
          <>
            <Text style={{ color: c.textDim }}>{t("hr.needAge")}</Text>
            {ageCta}
          </>
        )}
      </Card>
      <Card title={t("hr.intensity")} info={t("hr.intensityInfo")} c={c}>
        <Big
          value={rated ? `${Math.round((sum(eff.easy) / rated) * 100)} %` : "–"}
          small={rated ? t("hr.easyInRange") : t("hr.noIntensity")}
          c={c}
        />
        {items.length ? (
          <BarChart
            labels={weeks.map((w) => t("pg.cw", { n: isoWeek(w).week }))}
            running={running}
            unit="min"
            bars={[
              { label: t("effort.easy"), values: eff.easy },
              { label: t("effort.mod"), values: eff.mod },
              { label: t("effort.hard"), values: eff.hard },
              ...(sum(eff.none) ? [{ label: t("hr.noEffort"), values: eff.none }] : []),
            ]}
          />
        ) : null}
      </Card>
    </>
  );
}
