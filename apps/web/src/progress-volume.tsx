import { isoWeek, weekday, weekStartOf } from "@trainio/core/dates";
import { kindOf, muscles } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { previousRange, type Range } from "@trainio/core/progress";
import { linearRegression } from "@trainio/core/strength";
import { fromUnit, toUnit } from "@trainio/core/units";
import {
  cumulative,
  meanDone,
  volumeItems,
  weeksOf,
  workoutTypes,
  type Bins,
} from "@trainio/core/volume";
import type { ChartConfiguration } from "chart.js";
import {
  alpha,
  barChart,
  barDS,
  chartColors,
  ChartCard,
  lineDS,
  meanLine,
  nf,
  timeAvg,
  timeLine,
} from "./charts.tsx";
import { uiState, type UiState } from "./store.ts";
import { Delta, Dropdown, t } from "./ui.tsx";

type Props = { model: Model; ui: UiState; f: Format; today: number; range: Range; full: boolean };

const pick = (patch: Partial<UiState>) => uiState.set({ ...uiState.get(), ...patch });
const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const mean = (list: readonly number[]) => sum(list) / list.length;
const weekdayKeys = ["wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6", "wd.0"] as const;
const binLabels = ["1–5", "6–10", "11–15", "16+"] as const;

export function Volume({ model, ui, f, today, range, full }: Props) {
  const { index, settings } = model;
  const c = chartColors();
  const unit = settings.unit;
  const kg = unit === "kg";
  const u = (v: number) => toUnit(v, unit);
  const tons = (v: number) => f.volume(fromUnit(v, unit));
  const name = (id: string) => model.exerciseById.get(id)?.name ?? "";
  const scope = ui.volScope;
  const primaryOf = (id: string) => model.exerciseById.get(id)?.muscleGroups[0];
  const options = [...index.sessions.keys()]
    .filter((id) => {
      const ex = model.exerciseById.get(id);
      return ex !== undefined && kindOf(ex) !== "cardio";
    })
    .sort((a, b) => name(a).localeCompare(name(b), "de"));
  const exId = options.includes(ui.volEx)
    ? ui.volEx
    : (options.find((id) => kindOf(model.exerciseById.get(id)) === "kg") ?? options[0] ?? "");
  const muscle = ui.volMuscle;
  const items = volumeItems(index, scope, exId, muscle, primaryOf, name);
  const prev = previousRange(range);
  const inRange = items.filter((x) => x.day >= range.from && x.day <= range.to);
  const inPrev = prev ? items.filter((x) => x.day >= prev.from && x.day <= prev.to) : null;
  const start = settings.weekStart;
  const weeks = weeksOf(range, start);
  const running = weeks.indexOf(weekStartOf(today, start));
  const weekly = (of: (x: (typeof items)[number]) => number) =>
    weeks.map((w) => sum(inRange.filter((x) => x.day >= w && x.day < w + 7).map(of)));
  const labels = weeks.map((w) => t("pg.cw", { n: isoWeek(w).week }));
  const tonW = weekly((x) => x.volume);
  const setsW = weekly((x) => x.sets);
  const repsW = weekly((x) => x.reps);
  const total = (of: (x: (typeof items)[number]) => number) => sum(inRange.map(of));
  const totalPrev = (of: (x: (typeof items)[number]) => number) =>
    inPrev ? sum(inPrev.map(of)) : null;
  const avgLine = (values: readonly number[]) => meanLine(values, meanDone(values, running));
  const perWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const x of inRange)
    perWeekday[(weekday(x.day) + 6) % 7] = (perWeekday[(weekday(x.day) + 6) % 7] ?? 0) + x.volume;
  const rowsIn = index.rows.filter((w) => w.day >= range.from && w.day <= range.to);
  const byExercise = new Map<string, number>();
  for (const w of rowsIn)
    for (const [id, v] of Object.entries(w.exerciseVolume)) {
      if (scope === "muscle" && primaryOf(id) !== muscle) continue;
      byExercise.set(id, (byExercise.get(id) ?? 0) + v);
    }
  const top10 = [...byExercise]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  const year = new Date(today * 864e5).getUTCFullYear();
  const curWeek = isoWeek(today).week;
  const thisYear = cumulative(items, year).map((v, i) => (i < curWeek ? u(v) : null));
  const lastYear = cumulative(items, year - 1).map(u);
  const types = workoutTypes(index.rows, range);
  const typeColor = (i: number) => c.series[i] ?? c.accent;
  const density = rowsIn
    .filter((w) => !w.estimatedDuration && w.volume > 0 && w.durationSec >= 600 && !w.cardioOnly)
    .map((w) => {
      const perMin = u(w.volume) / (w.durationSec / 60);
      return {
        x: w.day,
        y: Math.round(perMin * 10) / 10,
        label: `${nf(perMin, 0)} ${unit}/min · ${w.name}`,
      };
    });
  const helpW =
    scope === "muscle"
      ? weeks.map((w) =>
          sum(
            rowsIn.filter((x) => x.day >= w && x.day < w + 7).map((x) => x.secondary[muscle] ?? 0),
          ),
        )
      : [];
  const helpEx = new Map<string, number>();
  if (scope === "muscle")
    for (const w of rowsIn)
      for (const [id, n] of Object.entries(w.exerciseSets))
        if ((model.exerciseById.get(id)?.muscleGroups.findIndex((m) => m === muscle) ?? -1) > 0)
          helpEx.set(id, (helpEx.get(id) ?? 0) + n);
  const helpTop = [...helpEx]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => name(id));
  const scopeName =
    scope === "exercise"
      ? name(exId)
      : scope === "muscle"
        ? t("vo.scopeMuscle", { muscle })
        : t("vo.scopeAll");
  const version = [range.from, range.to, index, scope, exId, muscle];
  const delta = (a: number, b: number | null) =>
    b === null ? null : <Delta current={a} previous={b} f={f} />;
  const tickTons = (v: number) => (kg && v >= 1000 ? `${nf(v / 1000, 0)} t` : nf(v, 0));
  const exercisePicker = (
    className: string,
    style?: { minHeight: number; paddingTop: number; paddingBottom: number },
  ) => (
    <Dropdown
      className={className}
      {...(style ? { style } : {})}
      ariaLabel={t("st.exercise")}
      value={exId}
      options={options}
      label={name}
      onChange={(volEx) => pick({ volEx })}
    />
  );
  const dots = (label: string, pts: { x: number; y: number; label: string }[]) => [
    Object.assign(lineDS(label, pts, c.faint), {
      showLine: false,
      fill: false,
      pointRadius: 3,
      pointBackgroundColor: c.faint,
      pointBorderWidth: 0,
    }),
    Object.assign(lineDS(t("pg.avg3w"), timeAvg(pts), c.accent), { fill: false, pointRadius: 0 }),
  ];
  const mix = () => {
    const perWeek = weeks.map((w) =>
      inRange
        .filter((x) => x.day >= w && x.day < w + 7)
        .reduce<Bins>(
          (b, x) => [b[0] + x.bins[0], b[1] + x.bins[1], b[2] + x.bins[2], b[3] + x.bins[3]],
          [0, 0, 0, 0],
        ),
    );
    if (!sum(perWeek.map(sum))) return null;
    const share = (i: number) =>
      perWeek.map((b) => (sum(b) ? Math.round(((b[i] ?? 0) / sum(b)) * 1000) / 10 : 0));
    return barChart(
      labels,
      binLabels.map((l, i) =>
        barDS(t("vo.repsRange", { range: l }), share(i), c.series[i] ?? c.accent, {
          borderRadius: 0,
          borderColor: c.surface,
          borderWidth: { top: 2 },
        }),
      ),
      {
        stacked: true,
        legend: true,
        max: 100,
        running,
        yFmt: (v) => `${v} %`,
        tooltipFmt: (v) => `${nf(v, 0)} %`,
      },
    );
  };
  const yearChart = (): ChartConfiguration<"line", (number | null)[]> | null =>
    sum(lastYear) || (thisYear[curWeek - 1] ?? 0)
      ? {
          type: "line",
          data: {
            labels: Array.from({ length: 53 }, (_, i) => t("pg.cw", { n: i + 1 })),
            datasets: [
              {
                label: String(year),
                data: thisYear,
                borderColor: c.accent,
                backgroundColor: alpha(c.accent, 0.1),
                fill: true,
                tension: 0.3,
                pointRadius: 0,
                borderWidth: 2.5,
              },
              {
                label: String(year - 1),
                data: lastYear,
                borderColor: c.series[0] ?? c.accent,
                fill: false,
                tension: 0.3,
                pointRadius: 0,
                borderWidth: 2,
              },
            ],
          },
          options: {
            interaction: { mode: "index", intersect: false },
            plugins: {
              legend: { display: true, position: "bottom" },
              tooltip: {
                callbacks: {
                  label: (ctx) => `${ctx.dataset.label ?? ""}: ${tons(ctx.parsed.y ?? 0)}`,
                },
              },
            },
            scales: {
              x: { grid: { display: false }, ticks: { maxTicksLimit: 7, maxRotation: 0 } },
              y: {
                grid: { color: c.grid },
                ticks: {
                  maxTicksLimit: 5,
                  callback: (v) => `${nf(Number(v) / 1000, 0)}${kg ? " t" : "k"}`,
                },
              },
            },
          },
        }
      : null;
  const v1Fmt = (v: number) =>
    `${nf(v / (kg && v >= 1000 ? 1000 : 1), 1)}${kg && v >= 1000 ? " t" : ""}`;
  return (
    <>
      <div className="card mt-12">
        <div className="seg fit">
          {(["total", "exercise", "muscle"] as const).map((k) => (
            <button
              key={k}
              className={scope === k ? "active" : ""}
              data-act="volScope"
              data-v={k}
              onClick={() => pick({ volScope: k })}
            >
              {t(`st.scope.${k}`)}
            </button>
          ))}
        </div>
        {scope === "exercise" ? exercisePicker("select mt-12") : null}
        {scope === "muscle" ? (
          <Dropdown
            className="select mt-12"
            ariaLabel={t("st.muscle")}
            value={muscle}
            options={muscles.filter((m) => m !== "Ausdauer")}
            label={(m) => m}
            onChange={(volMuscle) => pick({ volMuscle })}
          />
        ) : null}
      </div>
      <div className="charts-grid">
        <ChartCard
          id="v1"
          wide
          title={t("vo.tonnage")}
          info={t("vo.tonnageInfo", { scope: scopeName })}
          big={f.volume(total((x) => x.volume))}
          small={t("vo.inRange")}
          delta={delta(
            total((x) => x.volume),
            totalPrev((x) => x.volume),
          )}
          version={version}
          full={full}
          draw={() =>
            inRange.length
              ? barChart(
                  labels,
                  [barDS(t("vo.tonnageLabel"), tonW.map(u), c.accent), avgLine(tonW.map(u))],
                  {
                    running,
                    tooltipFmt: (v) => tons(v),
                    yFmt: v1Fmt,
                  },
                )
              : null
          }
        />
        {scope === "muscle" ? (
          <ChartCard
            id="v2"
            title={t("vo.sets")}
            info={t("vo.setsMuscleInfo", { muscle })}
            big={f.number(
              total((x) => x.sets),
              0,
            )}
            small={t("vo.directSets")}
            delta={delta(
              total((x) => x.sets),
              totalPrev((x) => x.sets),
            )}
            sub={
              sum(helpW)
                ? `${t("vo.helped", { n: f.number(sum(helpW), 0) })}${helpTop.length ? ` (${helpTop.join(", ")})` : ""}`
                : ""
            }
            version={version}
            full={full}
            draw={() =>
              inRange.length || sum(helpW)
                ? barChart(
                    labels,
                    [
                      barDS(t("vo.direct"), setsW, c.accent, { borderRadius: 0 }),
                      barDS(t("vo.assisting"), helpW, alpha(c.accent, 0.3), { runAlpha: 0.12 }),
                      avgLine(setsW),
                    ],
                    {
                      stacked: true,
                      legend: true,
                      running,
                      tooltipFmt: (v) => t("pg.nSets", { n: nf(v, 0) }),
                    },
                  )
                : null
            }
          />
        ) : (
          <ChartCard
            id="v2"
            title={t("vo.sets")}
            info={t("vo.setsInfo")}
            big={f.number(
              total((x) => x.sets),
              0,
            )}
            small={t("pg.sets")}
            delta={delta(
              total((x) => x.sets),
              totalPrev((x) => x.sets),
            )}
            version={version}
            full={full}
            draw={() =>
              inRange.length
                ? barChart(labels, [barDS(t("pg.sets"), setsW, c.accent), avgLine(setsW)], {
                    running,
                    tooltipFmt: (v) => nf(v, 0),
                  })
                : null
            }
          />
        )}
        <ChartCard
          id="v3"
          title={t("vo.reps")}
          info={t("vo.repsInfo")}
          big={f.number(
            total((x) => x.reps),
            0,
          )}
          small={t("vo.repsShort")}
          delta={delta(
            total((x) => x.reps),
            totalPrev((x) => x.reps),
          )}
          version={version}
          full={full}
          draw={() =>
            inRange.length
              ? barChart(labels, [barDS(t("vo.repsLabel"), repsW, c.accent), avgLine(repsW)], {
                  running,
                  tooltipFmt: (v) => nf(v, 0),
                })
              : null
          }
        />
        <ChartCard
          id="v4"
          wide
          title={t(scope === "total" ? "vo.perWorkout" : "vo.perSession")}
          info={t("vo.perWorkoutInfo")}
          big={inRange.length ? f.volume(mean(inRange.map((x) => x.volume))) : "–"}
          small={t("pg.avg")}
          delta={
            inPrev?.length && inRange.length ? (
              <Delta
                current={mean(inRange.map((x) => x.volume))}
                previous={mean(inPrev.map((x) => x.volume))}
                f={f}
              />
            ) : null
          }
          version={version}
          full={full}
          draw={() =>
            inRange.length < 2
              ? null
              : timeLine(
                  dots(
                    t("pg.workout"),
                    inRange.map((x) => ({
                      x: x.day,
                      y: u(x.volume),
                      label: `${f.volume(x.volume)}${x.name ? ` · ${x.name}` : ""}`,
                    })),
                  ),
                  { legend: true, tooltipFmt: tons },
                )
          }
        />
        {scope === "total" ? (
          <>
            <ChartCard
              id="vt"
              wide
              title={t("vo.types")}
              info={t("vo.typesInfo")}
              big={types.length ? f.number(types.length, 0) : "–"}
              small={types.length ? t("vo.typeCount", { count: types.length }) : t("vo.typesNeed")}
              version={version}
              full={full}
              draw={() =>
                types.length
                  ? timeLine(
                      types.map((tp, i) =>
                        Object.assign(
                          lineDS(
                            tp.name,
                            tp.rows.map((w) => ({
                              x: w.day,
                              y: u(w.volume),
                              label: f.volume(w.volume),
                            })),
                            typeColor(i),
                          ),
                          { fill: false, pointRadius: 3 },
                        ),
                      ),
                      { legend: true, tooltipFmt: tons },
                    )
                  : null
              }
              extra={
                types.length ? (
                  <div className="mt-8">
                    {types.map((tp, i) => (
                      <div className="ratio-row small" key={tp.name}>
                        <span className="ampel-dot" style={{ background: typeColor(i) }} />
                        <span className="grow">
                          {`${tp.name} `}
                          <span className="dim">{`${tp.rows.length}×`}</span>
                        </span>
                        <span className="dim">{`Ø ${f.volume(tp.mean)}`}</span>
                        <Delta current={tp.last} previous={tp.first} f={f} />
                      </div>
                    ))}
                  </div>
                ) : null
              }
            />
            <ChartCard
              id="v12"
              title={t("vo.density")}
              info={t("vo.densityInfo")}
              big={density.length ? f.number(mean(density.map((p) => p.y)), 0) : "–"}
              small={t("vo.densityUnit", { unit })}
              version={version}
              full={full}
              draw={() =>
                density.length > 1
                  ? timeLine(dots(t("pg.workout"), density), {
                      legend: true,
                      tooltipFmt: (v) => `${nf(v, 0)} ${unit}/min`,
                    })
                  : null
              }
            />
          </>
        ) : null}
        <ChartCard
          id="v5"
          title={t("vo.weekday")}
          info={t("vo.weekdayInfo")}
          version={version}
          full={full}
          draw={() =>
            sum(perWeekday)
              ? barChart(
                  weekdayKeys.map((k) => t(k)),
                  [barDS(t("vo.tonnageLabel"), perWeekday.map(u), c.accent)],
                  { tooltipFmt: tons, yFmt: tickTons },
                )
              : null
          }
        />
        <ChartCard
          id="v6"
          title={scope === "muscle" ? t("vo.topMuscle", { muscle }) : t("vo.top10")}
          info={t("vo.top10Info")}
          size="lg"
          version={version}
          full={full}
          draw={() =>
            top10.length
              ? barChart(
                  top10.map(([id]) => name(id)),
                  [
                    barDS(
                      t("vo.tonnageLabel"),
                      top10.map(([, v]) => u(v)),
                      c.accent,
                    ),
                  ],
                  { horizontal: true, tooltipFmt: tons, yFmt: tickTons },
                )
              : null
          }
        />
        <ChartCard
          id="v7"
          title={t("vo.trend")}
          info={t("vo.trendInfo")}
          top={
            scope === "exercise"
              ? null
              : exercisePicker("select mt-8", { minHeight: 38, paddingTop: 4, paddingBottom: 4 })
          }
          version={version}
          full={full}
          draw={() => {
            const ss = (index.sessions.get(exId) ?? []).filter(
              (s) =>
                s.kind === "strength" && s.day >= range.from && s.day <= range.to && s.volume > 0,
            );
            if (!ss.length) return null;
            const pts = ss.map((s) => ({ x: s.day, y: u(s.kind === "strength" ? s.volume : 0) }));
            const lr = pts.length >= 3 ? linearRegression(pts) : null;
            const first = pts[0];
            const last = pts.at(-1);
            return timeLine(
              [
                lineDS(name(exId), pts, c.accent),
                ...(lr && first && last
                  ? [
                      {
                        label: t("st.trend"),
                        data: [
                          { x: first.x, y: lr.slope * first.x + lr.intercept },
                          { x: last.x, y: lr.slope * last.x + lr.intercept },
                        ],
                        borderColor: c.dim,
                        borderDash: [6, 4],
                        borderWidth: 1.5,
                        pointRadius: 0,
                        fill: false,
                        tension: 0,
                      },
                    ]
                  : []),
              ],
              { tooltipFmt: tons },
            );
          }}
        />
        <ChartCard
          id="v8"
          wide
          title={t("vo.mix")}
          info={t("vo.mixInfo")}
          version={version}
          full={full}
          draw={mix}
        />
        <ChartCard
          id="v9"
          wide
          title={t("vo.years", { year: String(year), last: String(year - 1) })}
          info={t("vo.yearsInfo")}
          big={f.volume(fromUnit(thisYear[curWeek - 1] ?? 0, unit))}
          small={t("vo.untilWeek", { n: curWeek })}
          delta={
            <Delta
              current={thisYear[curWeek - 1] ?? 0}
              previous={lastYear[curWeek - 1] ?? 0}
              f={f}
            />
          }
          sub={t("vo.vsYear", { year: String(year - 1), n: curWeek })}
          version={version}
          full={full}
          draw={yearChart}
        />
      </div>
    </>
  );
}
