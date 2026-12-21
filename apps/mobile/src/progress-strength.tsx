import { exerciseName } from "@trainio/core/i18n";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { isoWeek } from "@trainio/core/dates";
import { gainMinWeeks, trendLine } from "@trainio/core/strength";
import {
  groupStrength,
  exerciseStrength,
  strengthComparison,
  strengthSelection,
  sinceRecord,
} from "@trainio/core/strength-progress";
import { toUnit } from "@trainio/core/units";
import { BarChart, LineChart, RankedBars, dateLabel } from "./charts.tsx";
import { Card, Big, scopeOptions, type Scope, type ProgressProps } from "./progress-ui.tsx";
import { t } from "./i18n.ts";
import { Segments, Picker } from "./choices.tsx";
import { Delta } from "./ui.tsx";

const chipNames = ["ms.bench3", "ms.squat3", "ms.deadlift3"] as const;
export function Strength({ model, f, today, range, c }: ProgressProps) {
  const [scope, setScope] = useState<Scope>("total");
  const [exercise, setExercise] = useState("");
  const [group, setGroup] = useState("");
  const { index, settings } = model;
  const {
    ids,
    exId,
    muscle,
    muscleOptions,
    list: muscleIds,
    count,
    chips,
  } = strengthSelection(model, exercise, group);
  if (!ids.length)
    return (
      <Card c={c} title={t("st.emptyTitle")}>
        <Text style={{ color: c.textDim }}>{t("st.emptyText")}</Text>
      </Card>
    );
  const name = (id: string) => exerciseName(t, model.exerciseById.get(id));
  const list = scope === "muscle" ? muscleIds : ids;
  const what =
    scope === "muscle" && muscle
      ? t("st.whatMuscle", { muscle: t(`muscle.${muscle}`) })
      : t("st.whatAll");
  const start = settings.weekStart;
  const { series, leader } = strengthComparison(index, list, range, start);
  const signed = (v: number, digits = 1) => `${v >= 0 ? "+" : ""}${f.number(v, digits)} %`;
  const gainNeed = t("st.gainNeed", { n: gainMinWeeks });
  const compare = (
    <Card c={c} title={t("st.compared")} info={t("st.comparedInfo")}>
      <Big
        c={c}
        value={leader ? signed(leader.gain, 0) : "–"}
        small={leader ? name(leader.id) : gainNeed}
      />
      <LineChart
        unit="%"
        guides={[{ value: 100, label: t("st.start") }]}
        series={series.map((s) => ({ label: name(s.id), points: s.points }))}
      />
    </Card>
  );
  const header = (
    <>
      <Segments options={scopeOptions} value={scope} onChange={setScope} />
      {scope === "exercise" && (
        <>
          <Picker
            title={t("st.exercise")}
            options={ids.map((id) => [id, `${name(id)} (${count(id)}×)`] as const)}
            value={exId}
            onChange={setExercise}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {chips.map(([id, i]) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected: id === exId }}
                onPress={() => setExercise(id)}
                style={{
                  backgroundColor: id === exId ? c.accent : c.surface2,
                  padding: 10,
                  borderRadius: c.radius,
                }}
              >
                <Text style={{ color: id === exId ? c.accentInk : c.text }}>
                  {t(chipNames[i] ?? "ms.bench3")}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {scope === "muscle" && muscle && (
        <Picker
          title={t("st.muscle")}
          options={muscleOptions.map((m) => [m, t(`muscle.${m}`)] as const)}
          value={muscle}
          onChange={setGroup}
        />
      )}
    </>
  );
  const sinceCard = (scoped: readonly string[], firstDay: number) => {
    const { since, fixNewer, fix, last } = sinceRecord(model, scoped, today, firstDay);
    return (
      <Card
        c={c}
        title={t("st.sincePr")}
        info={t(scoped.length > 1 ? "st.sincePrInfoMany" : "st.sincePrInfoOne")}
      >
        <Big c={c} value={since} small={t("st.days", { count: since })} />
        <Text style={{ color: c.textDim }}>
          {fixNewer && fix
            ? t("st.sinceFixNoPr", { date: dateLabel(fix.day) })
            : last
              ? t("st.lastPr", {
                  name: scoped.length > 1 ? `${name(last.exerciseId)} ` : "",
                  set: `${f.weight(last.weight)} × ${last.reps}`,
                  date: dateLabel(last.day),
                })
              : t("st.noPr")}
        </Text>
      </Card>
    );
  };
  if (scope !== "exercise") {
    const { gains, points, now, top, weeks, running, prs, prsBefore, perWeek, firstDay } =
      groupStrength(index, list, range, start, today);
    return (
      <>
        {header}
        <Card c={c} title={t("st.gain")} info={t("st.gainInfo", { what })}>
          <Big
            c={c}
            value={now === null ? "–" : signed(now)}
            small={gains.length ? t("st.gainOf", { count: gains.length }) : gainNeed}
          />
          <LineChart series={[{ label: t("st.gain"), points }]} unit="%" guides={[{ value: 0 }]} />
        </Card>
        <Card c={c} title={t("st.risers")} info={t("st.risersInfo")}>
          <RankedBars
            items={top.map((g) => ({ id: g.id, label: name(g.id), value: g.gain }))}
            format={(v) => signed(v)}
          />
        </Card>
        {compare}
        <Card c={c} title={t("st.prTimeline")} info={t("st.prTimelineInfo", { what })}>
          <Big c={c} value={prs.length} small={t("st.prsInRange")} />
          {prsBefore !== null && (
            <Delta
              current={prs.length}
              previous={prsBefore}
              c={c}
              f={f}
              text={(d) => `${d >= 0 ? "+" : ""}${f.number(d, 0)}`}
            />
          )}
          <BarChart
            running={running}
            labels={prs.length ? weeks.map((w) => t("pg.cw", { n: isoWeek(w).week })) : []}
            bars={[{ label: t("pg.prs"), values: perWeek.map((ps) => ps.length) }]}
          />
        </Card>
        {sinceCard(list, firstDay)}
      </>
    );
  }
  const d = exerciseStrength(model, exId, range);
  const unit = settings.unit;
  const u = (kg: number) => toUnit(kg, unit);
  const bestPoint = (s: (typeof d.sessions)[number]) => ({ x: s.day, y: u(s.best) });
  const before = d.beforeFixInRange.map(bestPoint);
  const after = d.sinceFixInRange.map(bestPoint);
  const marks = d.inRange.filter((s) => s.fix).map((s) => s.day);
  const trend = trendLine(after);
  const { prs } = d;
  const signKg = (v: number) =>
    `${v > 0.005 ? "+" : v < -0.005 ? "−" : "±"}${f.weight(Math.abs(v))}`;
  const thresholds = [t("st.solid"), t("st.advanced"), t("st.elite")];
  const first = d.reps[0];
  return (
    <>
      {header}
      <Card
        c={c}
        title={t("st.e1rm")}
        info={t("st.e1rmInfo", { formula: t(`st.formula.${settings.e1rmFormula}`) })}
      >
        <Big
          c={c}
          value={d.bestNow === null ? "–" : f.weight(d.bestNow)}
          small={
            d.fix && d.fixInRange
              ? t("st.bestSinceFix", { date: dateLabel(d.fix.day) })
              : t("st.bestInRange")
          }
        />
        {d.bestNow !== null && d.bestPrev !== null && (
          <Delta c={c} f={f} current={d.bestNow} previous={d.bestPrev} />
        )}
        <LineChart
          unit={unit}
          marks={marks}
          series={[
            { label: t("st.e1rmShort"), points: after },
            ...(before.length ? [{ label: t("st.beforeFix"), points: before }] : []),
            ...(trend.length ? [{ label: t("st.trend"), points: trend, dashed: true }] : []),
          ]}
        />
      </Card>
      <Card c={c} title={t("st.repMax")} info={t("st.repMaxInfo")}>
        <Big
          c={c}
          value={first ? f.weight(first.weight) : "–"}
          small={
            first
              ? first.reps === 1
                ? t("st.true1rm")
                : t("st.heaviest", { reps: first.reps })
              : ""
          }
        />
        {d.newest && (
          <Text style={{ color: c.textDim }}>
            {t("st.newestRep", {
              set: `${f.weight(d.newest.weight)} × ${d.newest.reps}`,
              date: dateLabel(d.newest.day),
            })}
          </Text>
        )}
        {d.sinceFixAll.length !== d.sessions.length && d.sinceFixAll[0] && (
          <Text style={{ color: c.textDim }}>
            {t("st.sinceFixOn", { date: dateLabel(d.sinceFixAll[0].day) })}
          </Text>
        )}
        <BarChart
          labels={d.reps.map((p) => `${p.n}×`)}
          bars={[{ label: t("st.bestWeight"), values: d.reps.map((p) => u(p.weight)) }]}
          unit={unit}
        />
      </Card>
      {compare}
      <Card c={c} title={t("st.maxWeight")} info={t("st.maxWeightInfo")}>
        <Big
          c={c}
          value={d.maxWeight === null ? "–" : f.weight(d.maxWeight)}
          small={d.fixInRange ? t("st.sinceFix") : ""}
        />
        <LineChart
          unit={unit}
          marks={marks}
          series={[
            {
              label: t("st.maxWeight"),
              points: d.inRange.map((s) => ({ x: s.day, y: u(s.maxWeight) })),
            },
          ]}
        />
      </Card>
      <Card c={c} title={t("st.intensity")} info={t("st.intensityInfo")}>
        <Big
          c={c}
          value={d.lastIntensity === null ? "–" : `${f.number(d.lastIntensity, 0)} %`}
          small={t("st.lastSession")}
        />
        <LineChart unit="%" series={[{ label: t("st.intensity"), points: d.intensity }]} />
      </Card>
      <Card c={c} title={t("st.relative")} info={t("st.relativeInfo")}>
        <Big
          c={c}
          value={d.lastRelative !== null ? `${f.number(d.lastRelative, 2)} ×` : "–"}
          small={t(d.hasWeight ? "st.bodyWeight" : "st.enterWeight")}
        />
        <LineChart
          series={[{ label: t("st.relative"), points: d.relative }]}
          guides={d.bench?.map((value, i) => ({ value, label: thresholds[i] ?? "" })) ?? []}
        />
      </Card>
      <Card c={c} title={t("st.weightVsStrength")} info={t("st.weightVsStrengthInfo")}>
        <Big
          c={c}
          value={d.e1Delta === null ? "–" : signKg(d.e1Delta)}
          small={
            d.e1Delta === null ? t("st.weeksNeeded", { n: gainMinWeeks }) : t("st.strengthE1rm")
          }
        />
        <Text style={{ color: c.textDim }}>
          {d.hasWeight
            ? d.weightDelta === null
              ? t("st.fewWeights")
              : t("st.weightSame", { delta: signKg(d.weightDelta) })
            : t("st.enterWeight")}
        </Text>
        <LineChart
          unit={unit}
          series={
            d.avg7.length && d.inRange.length
              ? [
                  { label: t("st.e1rmShort"), points: d.inRange.map(bestPoint) },
                  {
                    label: t("st.bodyWeight"),
                    rightAxis: true,
                    points: d.avg7.map((p) => ({ x: p.x, y: u(p.y) })),
                  },
                ]
              : []
          }
        />
      </Card>
      <Card c={c} title={t("st.prTimeline")} info={t("st.prTimelineOne")}>
        <Big c={c} value={prs.length} small={t("st.prsInRange")} />
        <LineChart
          unit={unit}
          marks={marks}
          series={[
            { label: t("st.pr"), dots: true, points: prs.map((p) => ({ x: p.day, y: u(p.e1rm) })) },
          ]}
        />
      </Card>
      {sinceCard([exId], d.sessions[0]?.day ?? today)}
    </>
  );
}
