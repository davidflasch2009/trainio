import { exerciseName } from "@trainio/core/i18n";
import { useState } from "react";
import { Text, View } from "react-native";
import { isoWeek } from "@trainio/core/dates";
import { muscles } from "@trainio/core/exercises";
import { timeAvg } from "@trainio/core/progress";
import { trendLine } from "@trainio/core/strength";
import { toUnit, fromUnit } from "@trainio/core/units";
import { meanDone } from "@trainio/core/volume";
import { volumeProgress, mean, sum } from "@trainio/core/volume-progress";
import { LineChart, BarChart, RankedBars } from "./charts.tsx";
import { Big, Card, scopeOptions, type Scope, type ProgressProps } from "./progress-ui.tsx";
import { t } from "./i18n.ts";
import { Segments, Picker } from "./choices.tsx";
import { Delta } from "./ui.tsx";

const weekdays = ["wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6", "wd.0"] as const;
const bins = ["1–5", "6–10", "11–15", "16+"];
const weekLabel = (n: number) => t("pg.cw", { n });
const muscleOptions = muscles.filter((m) => m !== "Ausdauer");
const muscleName = (m: (typeof muscleOptions)[number]) => t(`muscle.${m}`);
const dots = (points: { x: number; y: number }[]) =>
  points.length > 1
    ? [
        { label: t("pg.workout"), points, dots: true },
        { label: t("pg.avg3w"), points: timeAvg(points) },
      ]
    : [];
const comparisonYear = (values: (number | null)[]) =>
  values.flatMap((v, i) => (v === null ? [] : [{ x: i + 1, y: v }]));

export function Volume({ model, today, range, f, c }: ProgressProps) {
  const [scope, setScope] = useState<Scope>("total");
  const [exercise, setExercise] = useState("");
  const [muscle, setMuscle] = useState<(typeof muscleOptions)[number]>("Brust");
  const d = volumeProgress(model, scope, exercise, muscle, range, today, t);
  const unit = model.settings.unit;
  const u = (kg: number) => toUnit(kg, unit);
  const name = (id: string) => exerciseName(t, model.exerciseById.get(id));
  const labels = d.weeks.map((w) => weekLabel(isoWeek(w).week));
  const delta = (current: number, previous: number | null) =>
    previous === null ? null : <Delta c={c} f={f} current={current} previous={previous} />;
  const picker = (
    <Picker
      title={t("st.exercise")}
      options={d.options.map((id) => [id, name(id)] as const)}
      value={d.exId}
      onChange={setExercise}
    />
  );
  const fields = [
    {
      key: "volume",
      info: t("vo.tonnageInfo", {
        scope:
          scope === "muscle"
            ? t("vo.scopeMuscle", { muscle: muscleName(muscle) })
            : scope === "exercise"
              ? name(d.exId)
              : t("vo.scopeAll"),
      }),
      title: t("vo.tonnage"),
      small: t("vo.inRange"),
      label: t("vo.tonnageLabel"),
      values: d.tonW.map(u),
    },
    {
      key: "sets",
      info:
        scope === "muscle"
          ? t("vo.setsMuscleInfo", { muscle: muscleName(muscle) })
          : t("vo.setsInfo"),
      title: t("vo.sets"),
      small: t(scope === "muscle" ? "vo.directSets" : "pg.sets"),
      label: t(scope === "muscle" ? "vo.direct" : "pg.sets"),
      values: d.setsW,
    },
    {
      key: "reps",
      info: t("vo.repsInfo"),
      title: t("vo.reps"),
      small: t("vo.repsShort"),
      label: t("vo.repsLabel"),
      values: d.repsW,
    },
  ] as const;
  const average = d.inRange.length ? mean(d.inRange.map((x) => x.volume)) : null;
  const yearNow = d.thisYear[d.curWeek - 1] ?? 0;
  const yearBefore = d.lastYear[d.curWeek - 1] ?? 0;
  const trend = trendLine(d.trend);
  return (
    <>
      <Segments options={scopeOptions} value={scope} onChange={setScope} />
      {scope === "exercise" && picker}
      {scope === "muscle" && (
        <Picker
          title={t("st.muscle")}
          options={muscleOptions.map((m) => [m, t(`muscle.${m}`)] as const)}
          value={muscle}
          onChange={setMuscle}
        />
      )}
      {fields.map(({ key, title, info, small, label, values }) => {
        const total = d.total((x) => x[key]);
        const assisting = key === "sets" && scope === "muscle";
        const helped = assisting ? sum(d.helpW) : 0;
        return (
          <Card key={key} title={title} info={info} c={c}>
            <Big
              c={c}
              value={key === "volume" ? f.volume(total) : f.number(total, 0)}
              small={small}
            />
            {delta(
              total,
              d.totalPrev((x) => x[key]),
            )}
            {helped > 0 && (
              <Text style={{ color: c.textDim }}>
                {[t("vo.helped", { n: f.number(helped, 0) }), d.helpTop.join(", ")]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            )}
            <BarChart
              labels={d.inRange.length || helped ? labels : []}
              running={d.running}
              unit={key === "volume" ? unit : ""}
              guides={[{ value: meanDone(values, d.running), label: t("pg.avg") }]}
              bars={[
                { label, values },
                ...(assisting ? [{ label: t("vo.assisting"), values: d.helpW }] : []),
              ]}
            />
          </Card>
        );
      })}
      <Card
        c={c}
        info={t("vo.perWorkoutInfo")}
        title={t(scope === "total" ? "vo.perWorkout" : "vo.perSession")}
      >
        <Big c={c} value={average === null ? "–" : f.volume(average)} small={t("pg.avg")} />
        {average !== null && d.inPrev?.length
          ? delta(average, mean(d.inPrev.map((x) => x.volume)))
          : null}
        <LineChart
          unit={unit}
          series={dots(d.inRange.map((p) => ({ x: p.day, y: u(p.volume) })))}
        />
      </Card>
      {scope === "total" && (
        <>
          <Card c={c} title={t("vo.types")} info={t("vo.typesInfo")}>
            <Big
              c={c}
              value={d.types.length || "–"}
              small={
                d.types.length ? t("vo.typeCount", { count: d.types.length }) : t("vo.typesNeed")
              }
            />
            <LineChart
              unit={unit}
              series={d.types.map((tp) => ({
                label: tp.name,
                points: tp.rows.map((r) => ({ x: r.day, y: u(r.volume) })),
              }))}
            />
            {d.types.map((tp) => (
              <View key={tp.name} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ flex: 1, color: c.text }}>
                  {tp.name} {tp.rows.length}×
                </Text>
                <Text style={{ color: c.textDim }}>Ø {f.volume(tp.mean)}</Text>
                {delta(tp.last, tp.first)}
              </View>
            ))}
          </Card>
          <Card c={c} title={t("vo.density")} info={t("vo.densityInfo")}>
            <Big
              c={c}
              value={d.density.length ? f.number(mean(d.density.map((p) => p.y)), 0) : "–"}
              small={t("vo.densityUnit", { unit })}
            />
            <LineChart unit={t("vo.densityUnit", { unit })} series={dots(d.density)} />
          </Card>
        </>
      )}
      <Card c={c} title={t("vo.weekday")} info={t("vo.weekdayInfo")}>
        <BarChart
          unit={unit}
          labels={sum(d.perWeekday) ? weekdays.map((k) => t(k)) : []}
          bars={[{ label: t("vo.tonnageLabel"), values: d.perWeekday.map(u) }]}
        />
      </Card>
      <Card
        c={c}
        info={t("vo.top10Info")}
        title={
          scope === "muscle" ? t("vo.topMuscle", { muscle: muscleName(muscle) }) : t("vo.top10")
        }
      >
        <RankedBars
          items={d.top10.map(([id, value]) => ({ id, label: name(id), value }))}
          format={f.volume}
        />
      </Card>
      <Card c={c} title={t("vo.trend")} info={t("vo.trendInfo")}>
        {scope !== "exercise" && picker}
        <LineChart
          unit={unit}
          series={[
            { label: name(d.exId), points: d.trend },
            ...(trend.length ? [{ label: t("st.trend"), points: trend, dashed: true }] : []),
          ]}
        />
      </Card>
      <Card c={c} title={t("vo.mix")} info={t("vo.mixInfo")}>
        <BarChart
          running={d.running}
          unit="%"
          labels={sum(d.perWeek.map(sum)) ? labels : []}
          bars={bins.map((bin, i) => ({
            label: t("vo.repsRange", { range: bin }),
            values: d.share(i),
          }))}
        />
      </Card>
      <Card
        c={c}
        info={t("vo.yearsInfo")}
        title={t("vo.years", { year: String(d.year), last: String(d.year - 1) })}
      >
        <Big
          c={c}
          value={f.volume(fromUnit(yearNow, unit))}
          small={t("vo.untilWeek", { n: d.curWeek })}
        />
        {delta(yearNow, yearBefore)}
        <Text style={{ color: c.textDim }}>
          {t("vo.vsYear", { year: String(d.year - 1), n: d.curWeek })}
        </Text>
        <LineChart
          unit={unit}
          xLabel={weekLabel}
          series={
            sum(d.lastYear) || yearNow
              ? [
                  { label: String(d.year), points: comparisonYear(d.thisYear) },
                  { label: String(d.year - 1), points: comparisonYear(d.lastYear) },
                ]
              : []
          }
        />
      </Card>
    </>
  );
}
