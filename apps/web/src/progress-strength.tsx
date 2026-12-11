import type { StrengthSession } from "@trainio/core/analytics";
import { isoWeek } from "@trainio/core/dates";

import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import type { Range } from "@trainio/core/progress";
import { gainMinWeeks, trendLine } from "@trainio/core/strength";
import {
  strengthSelection,
  groupStrength,
  exerciseStrength,
  strengthComparison,
  sinceRecord,
} from "@trainio/core/strength-progress";
import { fromUnit, toUnit } from "@trainio/core/units";
import type { ChartConfiguration } from "chart.js";
import {
  barChart,
  barDS,
  chartColors,
  ChartCard,
  fixLines,
  formatDay,
  lineDS,
  nf,
  timeLine,
  yAuto,
} from "./charts.tsx";
import { uiState, type UiState } from "./store.ts";
import { Delta, Dropdown, EmptyState, InfoBtn, t } from "./ui.tsx";

type Props = { model: Model; ui: UiState; f: Format; today: number; range: Range; full: boolean };

const short = { day: "2-digit", month: "2-digit", year: "2-digit" } as const;
const pick = (patch: Partial<UiState>) => uiState.set({ ...uiState.get(), ...patch });
const big3Labels = ["ms.bench3", "ms.squat3", "ms.deadlift3"] as const;
const signed = (v: number, digits: number) => `${v >= 0 ? "+" : ""}${nf(v, digits)}`;

function SincePr({
  model,
  f,
  today,
  ids,
  firstDay,
}: {
  model: Model;
  f: Format;
  today: number;
  ids: readonly string[];
  firstDay: number;
}) {
  const { last, fix, fixNewer, since } = sinceRecord(model, ids, today, firstDay);
  const name = (id: string) => model.exerciseById.get(id)?.name ?? "";
  return (
    <div className="chart-card">
      <div className="cc-head">
        <span className="cc-title">{t("st.sincePr")}</span>
        <InfoBtn text={t(ids.length > 1 ? "st.sincePrInfoMany" : "st.sincePrInfoOne")} />
      </div>
      <div className="cc-big">
        <b style={{ fontSize: 46 }}>{since}</b>
        <small>{t("st.days", { count: since })}</small>
      </div>
      <div className="cc-sub">
        {fixNewer && fix
          ? t("st.sinceFixNoPr", { date: formatDay(fix.day, short) })
          : last
            ? t("st.lastPr", {
                name: ids.length > 1 ? `${name(last.exerciseId)} ` : "",
                set: `${f.weight(last.weight)} × ${last.reps}`,
                date: formatDay(last.day, short),
              })
            : t("st.noPr")}
      </div>
    </div>
  );
}

export function Strength({ model, ui, f, today, range, full }: Props) {
  const { index, settings } = model;
  const c = chartColors();
  const unit = settings.unit;
  const name = (id: string) => model.exerciseById.get(id)?.name ?? "";
  const {
    ids,
    count,
    muscleOptions,
    muscle,
    exId,
    chips,
    list: muscleIds,
  } = strengthSelection(model, ui.kraftEx, ui.kraftMuscle);
  if (!ids.length)
    return (
      <div className="card mt-16">
        <EmptyState icon="chart" title={t("st.emptyTitle")} text={t("st.emptyText")} />
      </div>
    );
  const scope = ui.kraftScope;
  const start = settings.weekStart;
  const version = [range.from, range.to, index, scope, exId, muscle];
  const gainNeed = t("st.gainNeed", { n: gainMinWeeks });

  const compareCard = (list: readonly string[]) => {
    const { series, leader: top } = strengthComparison(index, list, range, start);
    const cmp = series.map((x, i) => ({
      id: x.id,
      color: c.series[i] ?? c.accent,
      pts: x.points.map((p) => ({
        x: p.x,
        y: p.y,
        label: p.start
          ? t("st.cmpStart", { e1rm: f.weight(p.v), k: x.k })
          : t("st.cmpPoint", {
              pct: nf((p.v / (x.points[0]?.v ?? 1)) * 100, 0),
              e1rm: f.weight(p.v),
              k: x.k,
            }),
      })),
    }));
    return (
      <ChartCard
        id="k13"
        wide
        title={t("st.compared")}
        info={t("st.comparedInfo")}
        big={top ? `${top.gain >= 0 ? "+" : ""}${nf(top.gain, 0)} %` : "–"}
        small={top ? name(top.id) : gainNeed}
        version={version}
        full={full}
        draw={() =>
          cmp.length
            ? timeLine(
                cmp.map((x) => Object.assign(lineDS(name(x.id), x.pts, x.color), { fill: false })),
                {
                  legend: true,
                  tooltipFmt: (v) => `${nf(v, 0)} %`,
                  yFmt: (v) => `${nf(v, 0)} %`,
                  thresholds: {
                    axis: "y",
                    lines: [{ value: 100, label: t("st.start"), color: c.faint }],
                  },
                },
              )
            : null
        }
      />
    );
  };

  const head = (
    <div className="card mt-12">
      <div className="seg fit">
        {(["total", "exercise", "muscle"] as const).map((k) => (
          <button
            key={k}
            className={scope === k ? "active" : ""}
            data-act="kraftScope"
            data-v={k}
            onClick={() => pick({ kraftScope: k })}
          >
            {t(`st.scope.${k}`)}
          </button>
        ))}
      </div>
      {scope === "exercise" ? (
        <>
          <Dropdown
            className="select mt-12"
            ariaLabel={t("st.exercise")}
            value={exId}
            options={ids}
            label={(id) => `${name(id)} (${count(id)}×)`}
            onChange={(kraftEx) => pick({ kraftEx })}
          />
          {chips.length ? (
            <div className="chips mt-12">
              {chips.map(([id, label]) => (
                <button
                  key={id}
                  className={`chip ${id === exId ? "active" : ""}`}
                  data-act="kraftEx"
                  data-v={id}
                  onClick={() => pick({ kraftEx: id })}
                >
                  {t(big3Labels[label] ?? "ms.bench3")}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
      {scope === "muscle" && muscle ? (
        <Dropdown
          className="select mt-12"
          ariaLabel={t("st.muscle")}
          value={muscle}
          options={muscleOptions}
          label={(m) => t(`muscle.${m}`)}
          onChange={(kraftMuscle) => pick({ kraftMuscle })}
        />
      ) : null}
    </div>
  );

  if (scope !== "exercise") {
    const list = scope === "muscle" ? muscleIds : ids;
    const what =
      scope === "muscle"
        ? t("st.whatMuscle", { muscle: muscle ? t(`muscle.${muscle}`) : "" })
        : t("st.whatAll");
    const { gains, points, now, top, weeks, running, prs, prsBefore, perWeek, firstDay } =
      groupStrength(index, list, range, start, today);
    return (
      <>
        {head}
        <div className="charts-grid">
          <ChartCard
            id="kx"
            wide
            title={t("st.gain")}
            info={t("st.gainInfo", { what })}
            big={now === null ? "–" : `${signed(now, 1)} %`}
            small={gains.length ? t("st.gainOf", { count: gains.length }) : gainNeed}
            version={version}
            full={full}
            draw={() =>
              points.length > 1
                ? timeLine(
                    [
                      lineDS(
                        t("st.gain"),
                        points.map((p) => ({
                          x: p.x,
                          y: p.y,
                          label: t("st.gainPoint", { pct: signed(p.y, 1), n: p.n }),
                        })),
                        c.accent,
                      ),
                    ],
                    {
                      tooltipFmt: (v) => `${nf(v, 1)} %`,
                      yFmt: (v) => `${nf(v, 0)} %`,
                      thresholds: { axis: "y", lines: [{ value: 0, label: "", color: c.faint }] },
                    },
                  )
                : null
            }
          />
          <ChartCard
            id="kt"
            title={t("st.risers")}
            info={t("st.risersInfo")}
            size={top.length > 5 ? "lg" : ""}
            big={top[0] ? name(top[0].id) : "–"}
            small={top[0] ? `${signed(top[0].gain, 0)} %` : gainNeed}
            version={version}
            full={full}
            draw={() =>
              top.length
                ? barChart(
                    top.map((g) => name(g.id)),
                    [
                      barDS(
                        t("st.riseLabel"),
                        top.map((g) => Math.round(g.gain * 10) / 10),
                        top.map((g) => (g.gain > 0.05 ? c.accent : c.faint)),
                      ),
                    ],
                    {
                      horizontal: true,
                      yFmt: (v) => `${nf(v, 0)} %`,
                      tooltipFmt: (v, i) =>
                        `${signed(v, 1)} % · ${f.weight(top[i]?.base ?? 0)} → ${f.weight(top[i]?.cur ?? 0)}`,
                    },
                  )
                : null
            }
          />
          {compareCard(list)}
          <ChartCard
            id="kp"
            wide
            title={t("st.prTimeline")}
            info={t("st.prTimelineInfo", { what })}
            big={prs.length}
            small={t("st.prsInRange")}
            delta={
              prsBefore === null ? null : (
                <Delta current={prs.length} previous={prsBefore} f={f} text={(d) => signed(d, 0)} />
              )
            }
            version={version}
            full={full}
            draw={() =>
              prs.length
                ? barChart(
                    weeks.map((w) => t("pg.cw", { n: isoWeek(w).week })),
                    [
                      barDS(
                        t("pg.prs"),
                        perWeek.map((x) => x.length),
                        c.accent,
                      ),
                    ],
                    {
                      running,
                      tooltipFmt: (v, i) => {
                        const names = [
                          ...new Set((perWeek[i] ?? []).map((p) => name(p.exerciseId))),
                        ].slice(0, 3);
                        return `${v}${names.length ? ` · ${names.join(", ")}` : ""}`;
                      },
                    },
                  )
                : null
            }
          />
          <SincePr model={model} f={f} today={today} ids={list} firstDay={firstDay} />
        </div>
      </>
    );
  }

  const {
    sessions,
    inRange,
    fix,
    fixDay,
    fixInRange,
    sinceFixInRange,
    bestNow,
    bestPrev,
    prs,
    bench,
    hasWeight,
    weightsIn,
    reps,
    sinceFixAll,
    newest,
    e1Delta,
    weightDelta,
    lastSession,
    lastWeight,
    avg7,
    relative,
    intensity,
    lastIntensity,
    maxWeight,
  } = exerciseStrength(model, exId, range);
  const marks = fixLines(sessions, range.from, range.to);
  const signKg = (d: number) =>
    `${d > 0.005 ? "+" : d < -0.005 ? "−" : "±"}${f.weight(Math.abs(d))}`;
  const u = (kg: number) => toUnit(kg, unit);
  const pt = (s: StrengthSession) => ({
    x: s.day,
    y: u(s.best),
    label: `${f.weight(s.best)} (${f.weight(s.bestSet?.weight ?? 0)} × ${s.bestSet?.reps ?? 0})`,
  });
  const formula = t(`st.formula.${settings.e1rmFormula}`);
  return (
    <>
      {head}
      <div className="charts-grid">
        <ChartCard
          id="k1"
          wide
          title={t("st.e1rm")}
          info={t("st.e1rmInfo", { formula })}
          big={bestNow === null ? "–" : f.weight(bestNow)}
          small={
            fix && fixInRange
              ? t("st.bestSinceFix", {
                  date: formatDay(fix.day, { day: "2-digit", month: "2-digit" }),
                })
              : t("st.bestInRange")
          }
          delta={
            bestNow !== null && bestPrev !== null ? (
              <Delta current={bestNow} previous={bestPrev} f={f} />
            ) : null
          }
          version={version}
          full={full}
          draw={() => {
            if (!inRange.length) return null;
            const pts = sinceFixInRange.map(pt);
            const old = inRange.filter((s) => s.day < fixDay).map(pt);
            const sets = [
              ...(old.length ? [{ ...lineDS(t("st.beforeFix"), old, c.faint), fill: false }] : []),
              lineDS(t("st.e1rmShort"), pts, c.accent),
            ];
            const trend = trendLine(pts);
            if (trend.length)
              sets.push({
                label: t("st.trend"),
                data: trend,
                borderColor: c.dim,
                borderDash: [6, 4],
                borderWidth: 1.5,
                pointRadius: 0,
                fill: false,
                tension: 0,
              });
            return timeLine(sets, {
              tooltipFmt: (v) => f.weight(fromUnit(v, unit)),
              legend: Boolean(trend.length) || old.length > 0,
              thresholds: marks,
            });
          }}
        />
        <ChartCard
          id="k12"
          wide
          title={t("st.repMax")}
          info={t("st.repMaxInfo")}
          big={reps[0] ? f.weight(reps[0].weight) : "–"}
          small={
            reps[0]
              ? reps[0].n === 1 && reps[0].reps === 1
                ? t("st.true1rm")
                : t("st.heaviest", { reps: reps[0].reps })
              : ""
          }
          sub={`${newest ? t("st.newestRep", { set: `${f.weight(newest.weight)} × ${newest.reps}`, date: formatDay(newest.day, short) }) : ""}${sinceFixAll.length !== sessions.length && sinceFixAll[0] ? ` · ${t("st.sinceFixOn", { date: formatDay(sinceFixAll[0].day, short) })}` : ""}`}
          version={version}
          full={full}
          draw={() =>
            reps.length
              ? barChart(
                  reps.map((x) => `${x.n}×`),
                  [
                    barDS(
                      t("st.bestWeight"),
                      reps.map((x) => u(x.weight)),
                      c.accent,
                    ),
                  ],
                  {
                    tooltipFmt: (v, i) =>
                      t("st.repTip", {
                        weight: f.weight(fromUnit(v, unit)),
                        n: reps[i]?.n ?? 0,
                        date: formatDay(reps[i]?.day ?? 0, short),
                      }),
                    yFmt: (v) => nf(v, 0),
                  },
                )
              : null
          }
        />
        {compareCard(ids)}
        <ChartCard
          id="k2"
          title={t("st.maxWeight")}
          info={t("st.maxWeightInfo")}
          big={maxWeight !== null ? f.weight(maxWeight) : "–"}
          small={fixInRange ? t("st.sinceFix") : ""}
          version={version}
          full={full}
          draw={() =>
            inRange.length
              ? timeLine(
                  [
                    {
                      ...lineDS(
                        t("st.maxWeight"),
                        inRange.map((s) => ({
                          x: s.day,
                          y: u(s.maxWeight),
                          label: `${f.weight(s.maxWeight)} × ${s.repsAtMax}`,
                        })),
                        c.accent,
                      ),
                      pointRadius: 4,
                      fill: false,
                    },
                  ],
                  { tooltipFmt: (v) => f.weight(fromUnit(v, unit)), thresholds: marks },
                )
              : null
          }
        />
        <ChartCard
          id="k4"
          title={t("st.intensity")}
          info={t("st.intensityInfo")}
          big={lastSession ? `${nf(lastIntensity ?? 0, 0)} %` : "–"}
          small={t("st.lastSession")}
          version={version}
          full={full}
          draw={() =>
            inRange.length
              ? timeLine([lineDS(t("st.intensity"), intensity, c.accent)], {
                  tooltipFmt: (v) => `${nf(v, 0)} %`,
                  yFmt: (v) => `${v} %`,
                  yMax: 100,
                })
              : null
          }
        />
        <ChartCard
          id="k5"
          title={t("st.relative")}
          info={t("st.relativeInfo")}
          big={
            hasWeight && lastSession && lastWeight
              ? `${nf(lastSession.best / lastWeight, 2)} ×`
              : "–"
          }
          small={hasWeight ? t("st.bodyWeight") : t("st.enterWeight")}
          version={version}
          full={full}
          draw={() => {
            if (!hasWeight) return null;
            const pts = relative;
            if (!pts.length) return null;
            const ys = pts.map((p) => p.y);
            return timeLine([lineDS(t("st.relative"), pts, c.accent)], {
              tooltipFmt: (v) => `${nf(v, 2)} × ${t("st.bw")}`,
              yFmt: (v) => nf(v, 1),
              ...(bench
                ? {
                    thresholds: {
                      axis: "y" as const,
                      lines: [
                        { value: bench[0], label: t("st.solid"), color: c.faint },
                        { value: bench[1], label: t("st.advanced"), color: c.dim },
                        { value: bench[2], label: t("st.elite"), color: c.accent },
                      ],
                    },
                    yMax: Math.max(...ys, bench[2]) + 0.15,
                  }
                : {}),
              yMin: Math.max(0, Math.min(...ys, bench ? bench[0] : 99) - 0.2),
            });
          }}
        />
        <ChartCard
          id="kgw"
          wide
          title={t("st.weightVsStrength")}
          info={t("st.weightVsStrengthInfo")}
          big={e1Delta === null ? "–" : signKg(e1Delta)}
          small={e1Delta === null ? t("st.weeksNeeded", { n: gainMinWeeks }) : t("st.strengthE1rm")}
          sub={
            hasWeight
              ? weightDelta === null
                ? t("st.fewWeights")
                : t("st.weightSame", { delta: signKg(weightDelta) })
              : t("st.enterWeight")
          }
          version={version}
          full={full}
          draw={() => {
            if (!inRange.length || !weightsIn.length) return null;
            const config: ChartConfiguration<"line", { x: number; y: number }[]> = timeLine(
              [
                {
                  ...lineDS(
                    t("st.e1rmShort"),
                    inRange.map((s) => ({ x: s.day, y: u(s.best) })),
                    c.accent,
                  ),
                  fill: false,
                },
                {
                  ...lineDS(
                    t("st.bodyWeight"),
                    avg7.map((p) => ({ x: p.x, y: u(p.y) })),
                    c.series[0] ?? c.accent,
                  ),
                  fill: false,
                  pointRadius: 0,
                  yAxisID: "y2",
                },
              ],
              { legend: true, tooltipFmt: (v) => f.weight(fromUnit(v, unit)) },
            );
            const scales = config.options?.scales;
            if (scales)
              scales.y2 = {
                position: "right",
                grid: { display: false },
                border: { display: false },
                ticks: { maxTicksLimit: 5, callback: yAuto() },
              };
            return config;
          }}
        />
        <ChartCard
          id="k6"
          title={t("st.prTimeline")}
          info={t("st.prTimelineOne")}
          big={prs.filter((p) => p.day >= range.from).length}
          small={t("st.prsInRange")}
          version={version}
          full={full}
          draw={() => {
            const pts = prs
              .filter((p) => p.day >= range.from && p.day <= range.to)
              .map((p) => ({
                x: p.day,
                y: u(p.e1rm),
                label: t("st.prPoint", {
                  set: `${f.weight(p.weight)} × ${p.reps}`,
                  date: formatDay(p.day, short),
                }),
              }));
            if (!pts.length) return null;
            const line = timeLine(
              [
                {
                  label: t("st.pr"),
                  data: pts,
                  backgroundColor: c.accent,
                  borderColor: c.surface,
                  borderWidth: 2,
                  pointRadius: 6,
                  pointHoverRadius: 8,
                  showLine: false,
                },
              ],
              { thresholds: marks },
            );
            // Points only, picked by distance as in a scatter chart.
            if (line.options) line.options.interaction = { mode: "nearest", intersect: false };
            return line;
          }}
        />
        <SincePr
          model={model}
          f={f}
          today={today}
          ids={[exId]}
          firstDay={sessions[0]?.day ?? today}
        />
      </div>
    </>
  );
}
