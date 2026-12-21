import { exerciseName } from "@trainio/core/i18n";
import { cardioProgress } from "@trainio/core/cardio-progress";
import { isoWeek } from "@trainio/core/dates";
import { cardioOf } from "@trainio/core/exercises";
import { linearRegression } from "@trainio/core/strength";
import { meanDone } from "@trainio/core/volume";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { BarChart, dateLabel, LineChart, RankedBars } from "./charts.tsx";
import { Picker } from "./choices.tsx";
import { t } from "./i18n.ts";
import { Big, Card, type ProgressProps } from "./progress-ui.tsx";
import { Delta } from "./ui.tsx";

/** Cardio: minutes and distance per week, speed per exercise, the split and the bests. */
export function Cardio({ model, f, today, range, c }: ProgressProps) {
  const [picked, pick] = useState("");
  const p = cardioProgress(model, range, today, picked);
  const name = (id: string) => exerciseName(t, model.exerciseById.get(id));
  const km = (v: number) => `${f.number(v, v < 100 ? 2 : 1)} km`;
  const kmh = (v: number) => `${f.number(v, 1)} km/h`;
  if (!p.ids.length)
    return (
      <Card title={t("cdp.emptyTitle")} c={c}>
        <Text style={{ color: c.textDim }}>{t("cdp.emptyText")}</Text>
      </Card>
    );
  const labels = p.weeks.map((w) => t("pg.cw", { n: isoWeek(w).week }));
  const mean = (values: readonly number[]) => {
    const m = meanDone(values, p.running);
    return Number.isFinite(m) ? [{ value: m, label: "Ø" }] : [];
  };
  const pts = p.speed.map((x) => ({ x: x.day, y: Math.round(x.kmh * 100) / 100 }));
  const lr = pts.length >= 3 ? linearRegression(pts) : null;
  const first = pts[0];
  const last = pts.at(-1);
  const firstSpeed = p.speed[0];
  const lastSpeed = p.speed.at(-1);
  return (
    <>
      <Card title={t("cdp.minutes")} info={t("cdp.minutesInfo")} c={c}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Big value={f.duration(p.minutes * 60)} small={t("vo.inRange")} c={c} />
          {p.minutesBefore === null ? null : (
            <Delta current={p.minutes} previous={p.minutesBefore} f={f} c={c} />
          )}
        </View>
        {p.minutesWeekly.some(Boolean) ? (
          <BarChart
            labels={labels}
            running={p.running}
            unit="min"
            guides={mean(p.minutesWeekly)}
            bars={[{ label: t("cdp.minutesLabel"), values: p.minutesWeekly }]}
          />
        ) : null}
      </Card>
      <Card title={t("cdp.distance")} info={t("cdp.distanceInfo")} c={c}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Big value={p.km ? km(p.km) : "–"} small={t("vo.inRange")} c={c} />
          {p.kmBefore === null ? null : <Delta current={p.km} previous={p.kmBefore} f={f} c={c} />}
        </View>
        {p.kmWeekly.some(Boolean) ? (
          <BarChart
            labels={labels}
            running={p.running}
            unit="km"
            guides={mean(p.kmWeekly)}
            bars={[{ label: "km", values: p.kmWeekly }]}
          />
        ) : null}
      </Card>
      {p.speedIds.length ? (
        <Card title={t("cdp.pace")} info={t("cdp.paceInfo")} c={c}>
          <Picker
            title={t("cdp.kind")}
            value={p.speedId}
            options={p.speedIds.map((id) => [id, name(id)] as const)}
            onChange={pick}
          />
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <Big
              value={lastSpeed ? kmh(lastSpeed.kmh) : "–"}
              small={lastSpeed ? t("cdp.last") : t("cdp.noneInRange")}
              c={c}
            />
            {p.speed.length > 1 && lastSpeed && firstSpeed ? (
              <Delta current={lastSpeed.kmh} previous={firstSpeed.kmh} f={f} c={c} />
            ) : null}
          </View>
          {p.speed.length > 1 && firstSpeed ? (
            <Text
              style={{ color: c.textDim, fontSize: 13 }}
            >{`vs. ${dateLabel(firstSpeed.day)}`}</Text>
          ) : null}
          {pts.length ? (
            <LineChart
              unit="km/h"
              series={[
                { label: name(p.speedId), points: pts, dots: true },
                ...(lr && first && last
                  ? [
                      {
                        label: t("st.trend"),
                        dashed: true,
                        points: [first, last].map((q) => ({
                          x: q.x,
                          y: lr.slope * q.x + lr.intercept,
                        })),
                      },
                    ]
                  : []),
              ]}
            />
          ) : null}
        </Card>
      ) : null}
      {p.top6.length ? (
        <Card title={t("cdp.split")} info={t("cdp.splitInfo")} c={c}>
          <RankedBars
            items={[
              ...p.top6.map(([id, v]) => ({ id, label: name(id), value: v })),
              ...(p.rest ? [{ id: "other", label: t("pg.other"), value: p.rest }] : []),
            ]}
            format={(v) => `${f.number(v, 0)} min`}
          />
        </Card>
      ) : null}
      <Card title={t("cdp.bests")} info={t("cdp.bestsInfo")} c={c}>
        {p.bests.slice(0, 8).map((b) => {
          const ex = model.exerciseById.get(b.id);
          const dist = ex ? cardioOf(ex).mode === "dist" : false;
          const bests = [
            b.dur ? [t("cdp.longest"), b.dur.day, f.duration(b.dur.seconds)] : null,
            dist && b.far?.km ? [t("cdp.farthest"), b.far.day, km(b.far.km)] : null,
            dist && b.fast ? [t("cdp.fastest"), b.fast.day, kmh(b.fast.kmh)] : null,
          ].filter((x) => x !== null);
          return (
            <View key={b.id} style={{ gap: 6, paddingVertical: 4 }}>
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push({ pathname: "/exercise/[id]", params: { id: b.id } })}
                style={{ minHeight: 32, justifyContent: "center" }}
              >
                <Text style={{ color: c.text, fontWeight: "700" }}>
                  {`${name(b.id)} `}
                  <Text
                    style={{ color: c.textDim, fontSize: 12, fontWeight: "400" }}
                  >{`${b.n}×`}</Text>
                </Text>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {bests.map(([label, day, text]) => (
                  <View
                    key={label}
                    style={{
                      flex: 1,
                      backgroundColor: c.surface2,
                      borderRadius: c.radius,
                      padding: 8,
                      gap: 2,
                    }}
                  >
                    <Text style={{ color: c.textDim, fontSize: 11 }}>{label}</Text>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{text}</Text>
                    <Text style={{ color: c.textFaint, fontSize: 11 }}>
                      {dateLabel(Number(day))}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </Card>
    </>
  );
}
