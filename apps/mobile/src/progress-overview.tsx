import type { Row } from "@trainio/core/analytics";
import { weekday, weekStartOf } from "@trainio/core/dates";
import { kindOf } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import { exerciseName, monthLabel, weekdayLabel } from "@trainio/core/i18n";
import type { Model } from "@trainio/core/model";
import {
  activePrs,
  durationBins,
  durationsOf,
  favourite,
  heatLevels,
  lastDays,
  nextPrAttempt,
  pplSplit,
  previousRange,
  prsPerMonth,
  recordWorkout,
  rowsIn,
  scoredRows,
  timeAvg,
  trafficLights,
  type Range,
} from "@trainio/core/progress";
import { feature } from "@trainio/core/settings";
import { fromUnit, toUnit } from "@trainio/core/units";
import { router } from "expo-router";
import { useRef, type ComponentRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Rect, Text as Label } from "react-native-svg";
import { BarChart, dateLabel, LineChart, RankedBars } from "./charts.tsx";
import { t } from "./i18n.ts";
import { Big, Card } from "./progress-ui.tsx";
import type { Palette } from "./theme.ts";
import { Delta } from "./ui.tsx";

type Props = { model: Model; f: Format; today: number; range: Range; c: Palette };

const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const mean = (list: readonly number[]) => (list.length ? sum(list) / list.length : 0);
const wd = (day: number) => weekdayLabel(t, weekday(day));
const heat = [0, 0.28, 0.5, 0.75, 1] as const;
const openWorkout = (id: string) => router.push({ pathname: "/workout/[id]", params: { id } });
const openExercise = (id: string) => router.push({ pathname: "/exercise/[id]", params: { id } });

function Button({ label, onPress, c }: { label: string; onPress: () => void; c: Palette }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignSelf: "flex-start",
        backgroundColor: c.surface2,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: c.radius,
      }}
    >
      <Text style={{ color: c.text, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

const dayVolume = (rows: readonly Row[], volume: number, f: Format) =>
  rows.every((r) => r.cardioOnly) ? t("pg.cardioDay") : f.volume(volume);

/** The overview cards after the comparisons: score, push/pull/legs, the next record, active
 *  records, the last 7 days and the year of training. */
export function Highlights({ model, f, today, range, c }: Props) {
  const { index, settings, settingsFields } = model;
  const cur = scoredRows(index, rowsIn(index.rows, range));
  const prv = scoredRows(index, rowsIn(index.rows, previousRange(range)));
  const a = cur.length ? mean(cur.map((o) => o.s.score)) : null;
  const b = prv.length ? mean(prv.map((o) => o.s.score)) : null;
  const points = cur.map((o) => ({ x: o.x.day, y: o.s.score }));
  const ppl = pplSplit(index.rows, today);
  const attempt = nextPrAttempt(
    index,
    (id) => kindOf(model.exerciseById.get(id)) === "kg",
    today,
    fromUnit(settings.weightSteps, settings.unit),
  );
  const active = activePrs(index, today);
  return (
    <>
      {feature(settingsFields, "f_score") ? (
        <Card title={t("pg.score")} info={t("pg.scoreInfo")} c={c}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <Big value={a === null ? "–" : f.number(a, 0)} small={t("pg.avgInRange")} c={c} />
            {a !== null && b !== null ? (
              <Delta
                current={a}
                previous={b}
                f={f}
                c={c}
                text={(d) => `${d > 0 ? "+" : ""}${f.number(d, 0)}`}
              />
            ) : null}
          </View>
          {cur.length >= 2 ? (
            <LineChart
              series={[
                { label: t("pg.workout"), points, dots: true },
                { label: t("pg.avg3w"), points: timeAvg(points) },
              ]}
            />
          ) : null}
        </Card>
      ) : null}
      <Card title={t("pg.ppl")} info={t("pg.pplInfo")} c={c}>
        {sum(ppl) ? (
          <RankedBars
            items={[t("category.Push"), t("category.Pull"), t("category.Legs"), t("pg.other")].map(
              (label, i) => ({ id: label, label, value: ppl[i] ?? 0 }),
            )}
            format={(v) => t("sets.count", { count: f.number(v, 0) })}
          />
        ) : (
          <Text style={{ color: c.textFaint }}>{t("chart.notEnough")}</Text>
        )}
      </Card>
      <Card title={t("pg.nextPr")} info={t("pg.nextPrInfo")} c={c}>
        {attempt ? (
          <>
            <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>
              {exerciseName(t, model.exerciseById.get(attempt.exerciseId))}
            </Text>
            <Text style={{ color: c.textDim }}>
              {`${t("pg.try")} `}
              <Text style={{ color: c.accentText, fontWeight: "700" }}>
                {`${f.weight(attempt.weight)} × ${attempt.reps}`}
              </Text>
            </Text>
            <Button
              label={t("pg.seeHistory")}
              onPress={() => openExercise(attempt.exerciseId)}
              c={c}
            />
          </>
        ) : (
          <Text style={{ color: c.textDim, fontSize: 13 }}>{t("pg.nextPrNone")}</Text>
        )}
      </Card>
      <Card title={t("pg.activePrs")} info={t("pg.activePrsInfo")} c={c}>
        <Big value={active} small={t("pg.activePrsSmall")} c={c} />
        {active ? null : (
          <Text style={{ color: c.textDim, fontSize: 13 }}>{t("pg.newRecords")}</Text>
        )}
      </Card>
      <Card title={t("pg.last7")} info={t("pg.last7Info")} c={c}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {lastDays(index.rows, today).map((d) => {
            const last = d.rows.at(-1);
            const names = d.rows.map((r) => r.name).join(", ");
            return (
              <Pressable
                key={d.day}
                accessibilityRole="button"
                accessibilityLabel={`${wd(d.day)}: ${last ? `${names}, ${dayVolume(d.rows, d.volume, f)}` : t("pg.rest")}`}
                disabled={!last}
                onPress={() => last && openWorkout(last.id)}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: c.radius,
                  backgroundColor: c.surface2,
                  borderWidth: d.day === today ? 2 : 0,
                  borderColor: c.text,
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundColor: c.accent,
                    opacity: heat[d.level] ?? 0,
                  }}
                />
                <Text
                  style={{
                    color: d.level >= 3 ? c.accentInk : c.text,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  {wd(d.day)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Card title={t("pg.consistency")} info={t("pg.consistencyInfo")} c={c}>
        <Heatmap model={model} today={today} c={c} />
      </Card>
    </>
  );
}

/** The last 53 weeks, a cell per day shaded by its volume; a tap opens the day's workout. */
function Heatmap({ model, today, c }: { model: Model; today: number; c: Palette }) {
  const start = weekStartOf(today, model.settings.weekStart) - 52 * 7;
  const byDay = new Map<number, Row[]>();
  for (const r of model.index.rows)
    if (r.day >= start) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);
  const level = heatLevels([...byDay.values()].map((rs) => sum(rs.map((r) => r.volume))));
  const cs = 12;
  const gap = 3;
  const left = 22;
  const top = 16;
  const labels =
    model.settings.weekStart === "sunday"
      ? [null, 1, null, 3, null, 5, null]
      : [1, null, 3, null, 5, null, 0];
  const weeks = Array.from({ length: 53 }, (_, wi) => start + wi * 7);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      ref={scroller}
      onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
      accessibilityLabel={t("pg.heatAria")}
    >
      <Svg width={left + 53 * (cs + gap)} height={top + 7 * (cs + gap)}>
        {weeks.map((w0, wi) => {
          const d0 = new Date(w0 * 864e5);
          return d0.getUTCDate() <= 7 ? (
            <Label key={w0} x={left + wi * (cs + gap)} y={10} fontSize={10} fill={c.textFaint}>
              {monthLabel(t, d0.getUTCMonth())}
            </Label>
          ) : null;
        })}
        {labels.map((l, i) =>
          l === null ? null : (
            <Label key={l} x={0} y={top + i * (cs + gap) + 10} fontSize={10} fill={c.textFaint}>
              {weekdayLabel(t, l)}
            </Label>
          ),
        )}
        {weeks.flatMap((w0, wi) =>
          Array.from({ length: 7 }, (_, di) => {
            const day = w0 + di;
            if (day > today) return null;
            const rows = byDay.get(day);
            const last = rows?.at(-1);
            const lv = rows ? level(sum(rows.map((r) => r.volume))) : 0;
            return (
              <Rect
                key={day}
                x={left + wi * (cs + gap)}
                y={top + di * (cs + gap)}
                width={cs}
                height={cs}
                rx={3}
                fill={lv ? c.accent : c.surface2}
                fillOpacity={lv ? heat[lv] : 1}
                {...(last ? { onPress: () => openWorkout(last.id) } : {})}
              />
            );
          }),
        )}
      </Svg>
    </ScrollView>
  );
}

/** Weitere Statistiken: favourite exercise, workout lengths, sets per workout, records per month,
 *  the biggest workout, all weight moved and the traffic lights. */
export function MoreStats({ model, f, today, range, c }: Props) {
  const { index, settings } = model;
  const rows = rowsIn(index.rows, range);
  const strengthRows = rows.filter((w) => !w.cardioOnly);
  const name = (id: string) => exerciseName(t, model.exerciseById.get(id));
  const lengths = durationsOf(rows);
  const now = new Date(today * 864e5);
  const prMonth = prsPerMonth(
    index,
    new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const record = recordWorkout(index.rows);
  const total = sum(index.rows.map((w) => w.volume));
  const lights = trafficLights(index, (id) => kindOf(model.exerciseById.get(id)) === "kg", today);
  const lightColor = { green: c.success, yellow: c.gold, red: c.danger };
  const one = (kg: number) => f.number(toUnit(kg, settings.unit), 1);
  const row = (label: string, value: string, note: string) => (
    <View key={label} style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
      <Text style={{ color: c.text, flex: 1 }}>{label}</Text>
      <Text style={{ color: c.text, fontWeight: "700", flexShrink: 1 }}>{value}</Text>
      <Text style={{ color: c.textDim, fontSize: 12 }}>{note}</Text>
    </View>
  );
  return (
    <>
      <Text style={{ color: c.text, fontSize: 20, fontWeight: "700", marginTop: 8 }}>
        {t("pg.moreStats")}
      </Text>
      <Card title={t("pg.favourite")} info={t("pg.favouriteInfo")} c={c}>
        {(
          [
            [t("pg.overall"), favourite(index.rows)],
            [t("pg.inRange"), favourite(rows)],
          ] as const
        ).map(([label, fav]) => row(label, fav ? name(fav[0]) : "–", fav ? `${fav[1]}×` : ""))}
      </Card>
      <Card title={t("pg.duration")} info={t("pg.durationInfo")} c={c}>
        <Big
          value={lengths.minutes.length ? f.number(mean(lengths.minutes), 0) : "–"}
          small={t("pg.minAvg")}
          c={c}
        />
        {lengths.minutes.length ? (
          <BarChart
            labels={durationBins.map((x) => x[2])}
            bars={[{ label: t("pg.workouts"), values: lengths.bins }]}
          />
        ) : null}
      </Card>
      <Card title={t("pg.setsPerWorkout")} info={t("pg.setsPerWorkoutInfo")} c={c}>
        <Big
          value={strengthRows.length ? f.number(mean(strengthRows.map((w) => w.sets)), 1) : "–"}
          small={t("pg.avg")}
          c={c}
        />
        {strengthRows.length ? (
          <LineChart
            series={[
              { label: t("pg.sets"), points: strengthRows.map((w) => ({ x: w.day, y: w.sets })) },
            ]}
          />
        ) : null}
      </Card>
      <Card title={t("pg.prsPerMonth")} info={t("pg.prsPerMonthInfo")} c={c}>
        <Big value={sum(prMonth.map((m) => m.count))} small={t("pg.prsIn12")} c={c} />
        <BarChart
          labels={prMonth.map((m) => monthLabel(t, m.month))}
          bars={[{ label: t("pg.prs"), values: prMonth.map((m) => m.count) }]}
          running={11}
        />
      </Card>
      <Card title={t("pg.recordWorkout")} info={t("pg.recordWorkoutInfo")} c={c}>
        {record ? (
          <>
            <Big value={f.volume(record.volume)} small="" c={c} />
            <Text style={{ color: c.textDim, fontSize: 13 }}>
              {`${record.name} · ${dateLabel(record.day)}`}
            </Text>
            <Button label={t("pg.open")} onPress={() => openWorkout(record.id)} c={c} />
          </>
        ) : (
          <Text style={{ color: c.textDim }}>–</Text>
        )}
      </Card>
      <Card title={t("pg.totalMoved")} info={t("pg.totalMovedInfo")} c={c}>
        <Big value={f.volume(total)} small={t("pg.inTotal")} c={c} />
        <Text style={{ color: c.textDim, fontSize: 13 }}>
          {t("pg.fun", {
            macs: f.number(total / 0.23, 0),
            cars: f.number(total / 1500, 1),
            elephants: f.number(total / 6000, 1),
          })}
        </Text>
      </Card>
      <Card title={t("pg.lights")} info={t("pg.lightsInfo")} c={c}>
        {lights.length ? (
          lights.map((x) => (
            <Pressable
              key={x.exerciseId}
              accessibilityRole="button"
              onPress={() => openExercise(x.exerciseId)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingVertical: 8,
                borderTopWidth: 1,
                borderTopColor: c.border,
              }}
            >
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: lightColor[x.light],
                }}
              />
              <Text style={{ color: c.text, flex: 1 }} numberOfLines={1}>
                {name(x.exerciseId)}
              </Text>
              <Text style={{ color: c.textDim, fontSize: 12 }}>{t(`pg.light.${x.light}`)}</Text>
              <Text style={{ color: c.text, fontSize: 12 }}>
                {`${x.recentMax ? one(x.recentMax) : "–"} ← ${x.priorMax ? one(x.priorMax) : "–"} ${settings.unit}`}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text style={{ color: c.textDim, fontSize: 13 }}>{t("pg.lightsNone")}</Text>
        )}
      </Card>
    </>
  );
}
