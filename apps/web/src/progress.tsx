import { streak, workoutScore, type Index, type Row } from "@trainio/core/analytics";
import { dayNumber, isoDate, isoWeek, weekday, weekStartOf } from "@trainio/core/dates";
import { kindOf } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import {
  big3,
  favourite,
  heatLevels,
  nextPrAttempt,
  phaseColors,
  phasesOf,
  previousRange,
  rangeOf,
  rowsIn,
  startPeriod,
  statsBetween,
  tierColors,
  tierOf,
  trafficLights,
  type Range,
} from "@trainio/core/progress";
import { feature } from "@trainio/core/settings";
import { fromUnit, toUnit } from "@trainio/core/units";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  barChart,
  barDS,
  chartColors,
  ChartCard,
  donut,
  formatDay,
  heatColor,
  lineDS,
  nf,
  timeAvg,
  timeLine,
} from "./charts.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { openWorkoutDetail } from "./history.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { choosePeriod, periodLabel } from "./period.tsx";
import { Body } from "./progress-body.tsx";
import { Cardio } from "./progress-cardio.tsx";
import { Muscles } from "./progress-muscles.tsx";
import { Strength } from "./progress-strength.tsx";
import { Volume } from "./progress-volume.tsx";
import { uiState, type UiState } from "./store.ts";
import { Tabs } from "./training.tsx";
import { Delta, EmptyState, InfoBtn, motionFull, t } from "./ui.tsx";
import { openArrowImport } from "./imports.tsx";

const subs = ["overview", "strength", "volume", "muscles", "cardio", "body"] as const;
type Sub = (typeof subs)[number];
const weekdays = ["wd.0", "wd.1", "wd.2", "wd.3", "wd.4", "wd.5", "wd.6"] as const;
const months = [
  "month.0",
  "month.1",
  "month.2",
  "month.3",
  "month.4",
  "month.5",
  "month.6",
  "month.7",
  "month.8",
  "month.9",
  "month.10",
  "month.11",
] as const;
const monthName = (d: Date) => formatDay(dayNumber(isoDate(d)), { month: "long" });
const monthKey = (d: Date) => isoDate(d).slice(0, 7);
const wd = (day: number) => t(weekdays[weekday(day)] ?? "wd.0");
const tierKeys = ["ms.tier.0", "ms.tier.1", "ms.tier.2", "ms.tier.3", "ms.tier.4"] as const;
const tierName = (i: number) => t(tierKeys[i] ?? "ms.tier.0");
const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const mean = (list: readonly number[]) => (list.length ? sum(list) / list.length : 0);
const plus = (f: Format) => (d: number) => `${d > 0 ? "+" : ""}${f.number(d, 0)}`;

/** The sub-tabs the features allow; with the heart features on, cardio is "Herz & Cardio". */
function subsOf(model: Model) {
  const on = (k: string) => feature(model.settingsFields, k);
  return subs
    .filter((k) => k === "overview" || on(`f_${k}`) || (k === "cardio" && on("f_heart")))
    .map((k): [Sub, string] => [
      k,
      k === "cardio" && on("f_heart")
        ? t(on("f_cardio") ? "pg.heartCardio" : "pg.heart")
        : t(`pg.${k}`),
    ]);
}

type Ctx = { model: Model; f: Format; today: number; range: Range; full: boolean };

export function Progress({
  model,
  ui,
  today,
  f,
}: {
  model: Model;
  ui: UiState;
  today: number;
  f: Format;
}) {
  const items = subsOf(model);
  const sub = items.some(([k]) => k === ui.progSub) ? ui.progSub : "overview";
  const phases = phasesOf(model.settingsFields);
  const period = ui.period || startPeriod(model.settingsFields, phases);
  const range = rangeOf(
    period,
    { from: ui.customFrom, to: ui.customTo },
    phases,
    model.index.rows,
    today,
  );
  const tabs = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = tabs.current?.querySelector<HTMLElement>(".prog-tabs");
    const active = strip?.querySelector<HTMLElement>(".active");
    if (strip && active && strip.scrollWidth > strip.clientWidth)
      strip.scrollLeft = active.offsetLeft + (active.offsetWidth - strip.clientWidth) / 2;
  });
  const ctx = { model, f, today, range, full: motionFull(model.settings) };
  const empty =
    !model.index.rows.length &&
    sub !== "body" &&
    !(sub === "cardio" && feature(model.settingsFields, "f_heart"));
  return (
    <>
      <div className="prog-controls" ref={tabs}>
        <Tabs
          items={items}
          current={sub}
          panel="progBody"
          label={t("pg.title")}
          className="prog-tabs"
          onPick={(k) => uiState.set({ ...uiState.get(), progSub: k })}
        />
        <button
          type="button"
          className="prog-period"
          data-act="choosePeriod"
          aria-haspopup="dialog"
          onClick={() => void choosePeriod(model, today, range, period)}
        >
          <span className="dim">{t("pg.period")}</span>
          {range.phase ? (
            <i aria-hidden="true" style={{ background: phaseColors[range.phase.type] }} />
          ) : null}
          <span className="prog-period-value">{periodLabel(range, period)}</span>
          <Icon name="chevD" />
        </button>
      </div>
      <div id="progBody" role="tabpanel" aria-labelledby={`tab-progBody-${sub}`}>
        {empty ? (
          <div className="card mt-16">
            <EmptyState icon="chart" title={t("pg.emptyTitle")} text={t("pg.emptyText")}>
              {feature(model.settingsFields, "f_arrow") ? (
                <button
                  className="btn btn-secondary"
                  data-act="openArrow"
                  onClick={openArrowImport}
                >
                  <Icon name="upload" />
                  {` ${t("pg.arrow")}`}
                </button>
              ) : null}
            </EmptyState>
          </div>
        ) : sub === "overview" ? (
          <Overview {...ctx} />
        ) : sub === "strength" ? (
          <Strength {...ctx} ui={ui} />
        ) : sub === "volume" ? (
          <Volume {...ctx} ui={ui} />
        ) : sub === "muscles" ? (
          <Muscles {...ctx} ui={ui} />
        ) : sub === "cardio" ? (
          <Cardio {...ctx} ui={ui} />
        ) : (
          <Body {...ctx} />
        )}
      </div>
    </>
  );
}

function Head({ title, info, icon }: { title: string; info: string; icon?: IconName }) {
  return (
    <div className="cc-head">
      <span className="cc-title">
        {icon ? (
          <>
            <Icon name={icon} className="cc-ic" />
            {` ${title}`}
          </>
        ) : (
          title
        )}
      </span>
      <InfoBtn text={info} />
    </div>
  );
}

function CompareTable({
  head: [a, b],
  rows,
}: {
  head: [string, string];
  rows: [string, string, string, ReactNode][];
}) {
  return (
    <table className="tbl cmp-tbl mt-8">
      <thead>
        <tr>
          <th />
          <th className="r">{a}</th>
          <th className="r">{b}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, x, y, d]) => (
          <tr key={label}>
            <td>{label}</td>
            <td className="r">
              <b>{x}</b>
            </td>
            <td className="r dim">{y}</td>
            <td className="r">{d}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const dayVolume = (rows: readonly Row[], volume: number, f: Format) =>
  rows.every((r) => r.cardioOnly) ? t("pg.cardioDay") : f.volume(volume);

function Overview({ model, f, today, range, full }: Ctx) {
  const { index, settings, settingsFields } = model;
  const on = (k: string) => feature(settingsFields, k);
  const c = chartColors();
  const run = streak(index.rows, today, settings.weekStart);
  const week = weekStartOf(today, settings.weekStart);
  const end = index.rows.some((r) => r.day === today) ? today : today - 1;
  const wkNow = statsBetween(index, week, end);
  const wkPrev = statsBetween(index, week - 7, week - 7 + (end - week));
  const wkFull = statsBetween(index, week - 7, week - 1);
  const now = new Date(dayNumberToDate(today));
  const ms = dayNumber(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const pms = dayNumber(isoDate(pm));
  const moNow = statsBetween(index, ms, end);
  const moPrev = statsBetween(index, pms, Math.min(ms - 1, pms + (end - ms)));
  const moFull = statsBetween(index, pms, ms - 1);
  const bwAvg = (a: number, b: number) => {
    const v = model.bodyWeights.filter((p) => p.day >= a && p.day <= b);
    return v.length ? mean(v.map((p) => p.kg)) : null;
  };
  const bwNow = bwAvg(ms, today);
  const bwPrev = bwAvg(pms, ms - 1);
  const compare = (a: typeof wkNow, b: typeof wkNow): [string, string, string, ReactNode][] => [
    [
      t("pg.workouts"),
      f.number(a.workouts, 0),
      f.number(b.workouts, 0),
      <Delta key="d" current={a.workouts} previous={b.workouts} f={f} text={plus(f)} />,
    ],
    [
      t("pg.sets"),
      f.number(a.sets, 0),
      f.number(b.sets, 0),
      <Delta key="d" current={a.sets} previous={b.sets} f={f} />,
    ],
    [
      t("pg.volume"),
      f.volume(a.volume),
      f.volume(b.volume),
      <Delta key="d" current={a.volume} previous={b.volume} f={f} />,
    ],
    [
      t("pg.prs"),
      f.number(a.prs, 0),
      f.number(b.prs, 0),
      <Delta key="d" current={a.prs} previous={b.prs} f={f} text={plus(f)} />,
    ],
  ];
  const weeks12 = Array.from({ length: 12 }, (_, i) => week - (11 - i) * 7);
  const counts = weeks12.map((w) => index.rows.filter((r) => r.day >= w && r.day < w + 7).length);
  const maxW = Math.max(1, ...counts);
  const trainingDays = (key: string) =>
    new Set(index.rows.filter((r) => r.date.startsWith(key) && !r.cardioOnly).map((r) => r.date))
      .size;
  const curMonth = trainingDays(monthKey(now));
  const prev6 = Array.from({ length: 6 }, (_, i) =>
    trainingDays(monthKey(new Date(now.getFullYear(), now.getMonth() - 1 - i, 1))),
  );
  const avg6 = mean(prev6);
  const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthFrac = Math.max(0, end - ms + 1) / monthDays;
  const expected = avg6 * monthFrac;
  const last4 = index.rows.filter((r) => r.day > today - 28);
  const cat = (k: string) => sum(last4.map((r) => r.categories[k] ?? 0));
  const ppl = [
    cat("Push"),
    cat("Pull"),
    cat("Legs"),
    cat("Core") + cat("Cardio") + cat("Full Body"),
  ];
  const activePrs = new Set(
    index.prEvents.filter((p) => p.day > today - 28).map((p) => p.exerciseId),
  );
  const weighted = (id: string) => kindOf(model.exerciseById.get(id)) === "kg";
  const attempt = nextPrAttempt(
    index,
    weighted,
    today,
    fromUnit(settings.weightSteps, settings.unit),
  );
  const maxDay = Math.max(1, ...index.rows.filter((r) => r.day > today - 90).map((r) => r.volume));
  const days7 = Array.from({ length: 7 }, (_, i) => {
    const day = today - 6 + i;
    const rows = index.rows.filter((r) => r.day === day);
    const volume = sum(rows.map((r) => r.volume));
    return {
      day,
      rows,
      volume,
      level: rows.length ? Math.max(1, Math.ceil((volume / maxDay) * 4)) : 0,
    };
  });
  const scored = (rows: readonly Row[]) =>
    rows.flatMap((x) => {
      const s = workoutScore(index, x.id);
      return s ? [{ x, s }] : [];
    });
  const cur = scored(rowsIn(index.rows, range));
  const prv = scored(rowsIn(index.rows, previousRange(range)));
  const a = cur.length ? mean(cur.map((o) => o.s.score)) : null;
  const b = prv.length ? mean(prv.map((o) => o.s.score)) : null;
  return (
    <>
      <div className="charts-grid">
        <div className="chart-card">
          <Head title={t("pg.streak")} info={t("pg.streakInfo")} icon="flame" />
          <div className="cc-big">
            <b>{run.current}</b>
            <small>{t("pg.weeksInRow", { count: run.current })}</small>
          </div>
          <div className="cc-sub">{t("pg.longest", { n: run.best })}</div>
        </div>
        <div className="chart-card">
          <Head title={t("pg.workoutsTotal")} info={t("pg.workoutsInfo")} />
          <div className="cc-big">
            <b>{index.rows.length}</b>
            <small>{t("pg.perWeek", { n: f.number(mean(counts.slice(0, 11)), 1) })}</small>
          </div>
          <div className="minibars" role="img" aria-label={t("pg.minibarsAria")}>
            {counts.map((n, i) => (
              <i
                key={weeks12[i]}
                className={`${n ? "" : "zero"}${i === 11 ? " run" : ""}`}
                style={{ height: `${Math.max(4, (n / maxW) * 100)}%` }}
                title={`${t("pg.cw", { n: isoWeek(weeks12[i] ?? 0).week })}: ${n}${i === 11 ? ` ${t("pg.running")}` : ""}`}
              />
            ))}
          </div>
        </div>
        <div className="chart-card">
          <Head
            title={t("pg.weekCompare")}
            info={t("pg.weekInfo", {
              day: end < week ? "" : ` (${wd(end)})`,
              workouts: t("pg.nWorkouts", { count: wkFull.workouts }),
              volume: f.volume(wkFull.volume),
            })}
          />
          <CompareTable head={[t("pg.thisWeek"), t("pg.lastWeek")]} rows={compare(wkNow, wkPrev)} />
        </div>
        <div className="chart-card">
          <Head
            title={t("pg.daysIn", { month: monthName(now) })}
            info={t("pg.daysInfo", {
              expected: f.number(expected, 1),
              projection: f.number(monthFrac ? curMonth / monthFrac : 0, 0),
            })}
          />
          <div className="cc-big">
            <b>{curMonth}</b>
            <small>{t("pg.perMonth", { n: f.number(avg6, 1) })}</small>
            {now.getDate() >= 3 ? <Delta current={curMonth} previous={expected} f={f} /> : null}
          </div>
        </div>
        <div className="chart-card">
          <Head
            title={t("pg.monthReview")}
            info={t("pg.monthInfo", {
              month: monthName(pm),
              workouts: t("pg.nWorkouts", { count: moFull.workouts }),
              volume: f.volume(moFull.volume),
            })}
          />
          <CompareTable
            head={[monthName(now), monthName(pm)]}
            rows={[
              ...compare(moNow, moPrev),
              ...(bwNow || bwPrev
                ? [
                    [
                      t("pg.avgWeight"),
                      bwNow ? f.weight(bwNow) : "–",
                      bwPrev ? f.weight(bwPrev) : "–",
                      bwNow && bwPrev ? (
                        <Delta
                          key="d"
                          current={bwNow}
                          previous={bwPrev}
                          f={f}
                          text={(d) => `${d > 0 ? "+" : ""}${f.weight(d)}`}
                          neutral
                        />
                      ) : (
                        ""
                      ),
                    ] as [string, string, string, ReactNode],
                  ]
                : []),
            ]}
          />
        </div>
        {on("f_score") ? (
          <ChartCard
            id="score"
            wide
            title={t("pg.score")}
            info={t("pg.scoreInfo")}
            big={a === null ? "–" : f.number(a, 0)}
            small={t("pg.avgInRange")}
            delta={
              a !== null && b !== null ? (
                <Delta current={a} previous={b} f={f} text={plus(f)} />
              ) : null
            }
            version={[range.from, range.to, index]}
            full={full}
            draw={() => {
              if (cur.length < 2) return null;
              const pts = cur.map((o) => ({
                x: o.x.day,
                y: o.s.score,
                label: `${o.s.score} · ${o.x.name}`,
              }));
              return timeLine(
                [
                  {
                    ...lineDS(t("pg.workout"), pts, c.faint),
                    showLine: false,
                    fill: false,
                    pointRadius: 3,
                    pointBackgroundColor: c.faint,
                    pointBorderWidth: 0,
                  },
                  { ...lineDS(t("pg.avg3w"), timeAvg(pts), c.accent), fill: false, pointRadius: 0 },
                ],
                { legend: true, yMin: 0, yMax: 100, tooltipFmt: (v) => nf(v, 0) },
              );
            }}
          />
        ) : null}
        <ChartCard
          id="ppl"
          title={t("pg.ppl")}
          info={t("pg.pplInfo")}
          size="sm"
          version={index}
          full={full}
          draw={() =>
            sum(ppl)
              ? donut(
                  [t("category.Push"), t("category.Pull"), t("category.Legs"), t("pg.other")],
                  ppl,
                  [c.series[0] ?? "", c.series[1] ?? "", c.series[2] ?? "", c.faint],
                  (v) => t("pg.nSets", { n: nf(v, 0) }),
                )
              : null
          }
        />
        <div className="chart-card">
          <Head title={t("pg.nextPr")} info={t("pg.nextPrInfo")} icon="target" />
          {attempt ? (
            <>
              <div className="cc-big">
                <b style={{ fontSize: 20 }}>
                  {model.exerciseById.get(attempt.exerciseId)?.name ?? ""}
                </b>
              </div>
              <div className="cc-sub">
                {`${t("pg.try")} `}
                <b className="accent">{`${f.weight(attempt.weight)} × ${attempt.reps}`}</b>
              </div>
              <button
                className="btn btn-secondary btn-sm mt-12"
                data-act="openExercise"
                data-id={attempt.exerciseId}
                onClick={() => void openExerciseDetail(attempt.exerciseId)}
              >
                {t("pg.seeHistory")}
              </button>
            </>
          ) : (
            <p className="dim small mt-8">{t("pg.nextPrNone")}</p>
          )}
        </div>
        <div className="chart-card">
          <Head title={t("pg.activePrs")} info={t("pg.activePrsInfo")} icon="trophy" />
          <div className="cc-big">
            <b>{activePrs.size}</b>
            <small>{t("pg.activePrsSmall")}</small>
          </div>
          {activePrs.size ? null : <div className="cc-sub">{t("pg.newRecords")}</div>}
        </div>
        <div className="chart-card">
          <Head title={t("pg.last7")} info={t("pg.last7Info")} />
          <div className="heat7">
            {days7.map((d) => {
              const names = d.rows.map((r) => r.name).join(", ");
              const lastRow = d.rows.at(-1);
              return (
                <button
                  key={d.day}
                  style={{
                    background: heatColor(d.level),
                    ...(d.level >= 3 ? { color: "var(--accent-ink)" } : {}),
                  }}
                  className={d.day === today ? "today" : ""}
                  {...(lastRow ? { "data-act": "openWorkout", "data-id": lastRow.id } : {})}
                  disabled={!lastRow}
                  title={lastRow ? `${names} · ${dayVolume(d.rows, d.volume, f)}` : t("pg.rest")}
                  aria-label={`${wd(d.day)}: ${lastRow ? `${names}, ${dayVolume(d.rows, d.volume, f)}` : t("pg.rest")}`}
                  onClick={() => lastRow && openWorkoutDetail(lastRow.id)}
                >
                  <span>{wd(d.day)}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="chart-card wide">
          <Head title={t("pg.consistency")} info={t("pg.consistencyInfo")} />
          <Heatmap index={index} today={today} f={f} model={model} />
        </div>
      </div>
      {on("f_moreStats") ? (
        <>
          <div className="section-head">
            <h2>{t("pg.moreStats")}</h2>
          </div>
          <div id="moreStats">
            <MoreStats model={model} f={f} today={today} range={range} full={full} />
          </div>
        </>
      ) : null}
      {on("f_badges") ? (
        <>
          <div className="section-head">
            <h2>{t("pg.milestones")}</h2>
          </div>
          <Milestones model={model} f={f} today={today} />
        </>
      ) : null}
    </>
  );
}

const dayNumberToDate = (day: number) => {
  const d = new Date(day * 864e5);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

function Heatmap({
  index,
  today,
  f,
  model,
}: {
  index: Index;
  today: number;
  f: Format;
  model: Model;
}) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const frame = requestAnimationFrame(() => (el.scrollLeft = el.scrollWidth));
    return () => cancelAnimationFrame(frame);
  }, []);
  const start = weekStartOf(today, model.settings.weekStart) - 52 * 7;
  const byDay = new Map<number, Row[]>();
  for (const r of index.rows)
    if (r.day >= start) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);
  const level = heatLevels([...byDay.values()].map((rs) => sum(rs.map((r) => r.volume))));
  const cs = 12;
  const gap = 3;
  const left = 22;
  const top = 16;
  const monthLabels: ReactNode[] = [];
  const cells: ReactNode[] = [];
  let lastMonth = -1;
  for (let wi = 0; wi <= 52; wi++) {
    const w0 = start + wi * 7;
    const d0 = new Date(w0 * 864e5);
    if (d0.getUTCMonth() !== lastMonth && d0.getUTCDate() <= 7) {
      monthLabels.push(
        <text
          key={w0}
          x={left + wi * (cs + gap)}
          y="10"
          style={{ textAnchor: "start", fontSize: 10 }}
          fill="var(--text-faint)"
        >
          {t(months[d0.getUTCMonth()] ?? "month.0")}
        </text>,
      );
      lastMonth = d0.getUTCMonth();
    }
    for (let di = 0; di < 7; di++) {
      const day = w0 + di;
      if (day > today) continue;
      const rows = byDay.get(day);
      const volume = rows ? sum(rows.map((r) => r.volume)) : 0;
      const lastRow = rows?.at(-1);
      cells.push(
        <rect
          key={day}
          x={left + wi * (cs + gap)}
          y={top + di * (cs + gap)}
          width={cs}
          height={cs}
          rx="3"
          fill={heatColor(rows ? level(volume) : 0)}
          {...(lastRow
            ? { "data-act": "openWorkout", "data-id": lastRow.id, style: { cursor: "pointer" } }
            : {})}
          onClick={() => lastRow && openWorkoutDetail(lastRow.id)}
        >
          <title>
            {`${formatDay(day, { day: "2-digit", month: "2-digit", year: "2-digit" })}${rows ? `: ${rows.map((r) => r.name).join(", ")} · ${dayVolume(rows, volume, f)}` : ""}`}
          </title>
        </rect>,
      );
    }
  }
  const labels =
    model.settings.weekStart === "sunday"
      ? ["", "wd.1", "", "wd.3", "", "wd.5", ""]
      : ["wd.1", "", "wd.3", "", "wd.5", "", "wd.0"];
  const W = left + 53 * (cs + gap);
  const H = top + 7 * (cs + gap);
  return (
    <div className="gh-heat" id="ghHeat" ref={box}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("pg.heatAria")}>
        {monthLabels}
        {labels.map((l, i) =>
          l ? (
            <text
              key={l}
              x="0"
              y={top + i * (cs + gap) + 10}
              style={{ textAnchor: "start", fontSize: 10 }}
              fill="var(--text-faint)"
            >
              {t(weekdays.find((k) => k === l) ?? "wd.0")}
            </text>
          ) : null,
        )}
        {cells}
      </svg>
    </div>
  );
}

const durationBins = [
  [0, 30, "< 30"],
  [30, 45, "30–45"],
  [45, 60, "45–60"],
  [60, 75, "60–75"],
  [75, 90, "75–90"],
  [90, 120, "90–120"],
  [120, 1e9, "120+"],
] as const;

function MoreStats({ model, f, today, range, full }: Ctx) {
  const { index, settings } = model;
  const c = chartColors();
  const rows = rowsIn(index.rows, range);
  const strengthRows = rows.filter((w) => !w.cardioOnly);
  const name = (id: string) => model.exerciseById.get(id)?.name ?? "";
  const favAll = favourite(index.rows);
  const favRange = favourite(rows);
  const durations = rows
    .filter((w) => w.durationSec > 60 && !w.estimatedDuration)
    .map((w) => w.durationSec / 60);
  const now = dayNumberToDate(today);
  const months12 = Array.from(
    { length: 12 },
    (_, i) => new Date(now.getFullYear(), now.getMonth() - 11 + i, 1),
  );
  const prMonth = months12.map(
    (d) => index.prEvents.filter((p) => p.date.startsWith(isoDate(d).slice(0, 7))).length,
  );
  const record = index.rows.reduce<Row | null>((a, r) => (!a || r.volume > a.volume ? r : a), null);
  const total = sum(index.rows.map((w) => w.volume));
  const lights = trafficLights(index, (id) => kindOf(model.exerciseById.get(id)) === "kg", today);
  const lightColor = { green: c.success, yellow: c.warning, red: c.danger };
  const version = [range.from, range.to, index];
  const one = (kg: number) => nf(toUnit(kg, settings.unit), 1);
  return (
    <div className="charts-grid">
      <div className="chart-card">
        <Head title={t("pg.favourite")} info={t("pg.favouriteInfo")} icon="heart" />
        {[
          [t("pg.overall"), favAll],
          [t("pg.inRange"), favRange],
        ].map(([label, fav]) => (
          <div className="ratio-row" key={String(label)}>
            <span className="grow">{String(label)}</span>
            <b>{Array.isArray(fav) ? name(fav[0]) : "–"}</b>
            <span className="dim small">{Array.isArray(fav) ? `${fav[1]}×` : ""}</span>
          </div>
        ))}
      </div>
      <ChartCard
        id="durh"
        title={t("pg.duration")}
        info={t("pg.durationInfo")}
        big={durations.length ? f.number(mean(durations), 0) : "–"}
        small={t("pg.minAvg")}
        version={version}
        full={full}
        draw={() =>
          durations.length
            ? barChart(
                durationBins.map((x) => x[2]),
                [
                  barDS(
                    t("pg.workouts"),
                    durationBins.map(
                      ([lo, hi]) => durations.filter((d) => d >= lo && d < hi).length,
                    ),
                    c.accent,
                  ),
                ],
                { tooltipFmt: (v) => t("pg.nWorkoutsTip", { n: v }) },
              )
            : null
        }
      />
      <ChartCard
        id="setsw"
        title={t("pg.setsPerWorkout")}
        info={t("pg.setsPerWorkoutInfo")}
        big={strengthRows.length ? f.number(mean(strengthRows.map((w) => w.sets)), 1) : "–"}
        small={t("pg.avg")}
        version={version}
        full={full}
        draw={() =>
          strengthRows.length
            ? timeLine(
                [
                  lineDS(
                    t("pg.sets"),
                    strengthRows.map((w) => ({ x: w.day, y: w.sets })),
                    c.accent,
                  ),
                ],
                {
                  tooltipFmt: (v) => nf(v, 0),
                },
              )
            : null
        }
      />
      <ChartCard
        id="prm"
        title={t("pg.prsPerMonth")}
        info={t("pg.prsPerMonthInfo")}
        big={sum(prMonth)}
        small={t("pg.prsIn12")}
        version={version}
        full={full}
        draw={() =>
          barChart(
            months12.map((d) => t(months[d.getMonth()] ?? "month.0")),
            [barDS(t("pg.prs"), prMonth, c.accent)],
            { tooltipFmt: (v) => t("pg.nPrs", { n: v }), running: 11 },
          )
        }
      />
      <div className="chart-card">
        <Head title={t("pg.recordWorkout")} info={t("pg.recordWorkoutInfo")} icon="trophy" />
        {record ? (
          <>
            <div className="cc-big">
              <b>{f.volume(record.volume)}</b>
            </div>
            <div className="cc-sub">{`${record.name} · ${formatDay(record.day, { day: "2-digit", month: "2-digit", year: "2-digit" })}`}</div>
            <button
              className="btn btn-secondary btn-sm mt-12"
              data-act="openWorkout"
              data-id={record.id}
              onClick={() => openWorkoutDetail(record.id)}
            >
              {t("pg.open")}
            </button>
          </>
        ) : (
          "–"
        )}
      </div>
      <div className="chart-card">
        <Head title={t("pg.totalMoved")} info={t("pg.totalMovedInfo")} icon="scale" />
        <div className="cc-big">
          <b>{f.volume(total)}</b>
          <small>{t("pg.inTotal")}</small>
        </div>
        <div className="cc-sub">
          {t("pg.fun", {
            macs: f.number(total / 0.23, 0),
            cars: f.number(total / 1500, 1),
            elephants: f.number(total / 6000, 1),
          })}
        </div>
      </div>
      <div className="chart-card wide">
        <Head title={t("pg.lights")} info={t("pg.lightsInfo")} icon="warn" />
        {lights.length ? (
          <div>
            {lights.map((x) => (
              <button
                key={x.exerciseId}
                className="ampel-row"
                style={{
                  width: "100%",
                  background: "none",
                  borderLeft: 0,
                  borderRight: 0,
                  borderTop: 0,
                  color: "inherit",
                  textAlign: "left",
                }}
                data-act="openExercise"
                data-id={x.exerciseId}
                onClick={() => void openExerciseDetail(x.exerciseId)}
              >
                <span className="ampel-dot" style={{ background: lightColor[x.light] }} />
                <span className="grow">{name(x.exerciseId)}</span>
                <span className="small dim">{t(`pg.light.${x.light}`)}</span>
                <span className="small num" style={{ minWidth: 110, textAlign: "right" }}>
                  {`${x.recentMax ? one(x.recentMax) : "–"} ← ${x.priorMax ? one(x.priorMax) : "–"} ${settings.unit}`}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="dim small mt-8">{t("pg.lightsNone")}</p>
        )}
      </div>
    </div>
  );
}

type Milestone = [IconName, string, number, readonly number[], (v: number) => string];

function Milestones({ model, f, today }: { model: Model; f: Format; today: number }) {
  const { index, settings } = model;
  const rows = index.rows;
  const strength = rows.filter((r) => !r.cardioOnly);
  const run = streak(rows, today, settings.weekStart);
  const bestOf = (ids: readonly string[]) =>
    Math.max(
      0,
      ...ids.flatMap((id) =>
        (index.sessions.get(id) ?? []).flatMap((s) => (s.kind === "strength" ? [s.best] : [])),
      ),
    );
  const lifts = big3.map(bestOf);
  const perMonth = new Map<string, number>();
  for (const r of strength)
    perMonth.set(r.date.slice(0, 7), (perMonth.get(r.date.slice(0, 7)) ?? 0) + 1);
  const exercises = new Set(rows.flatMap((r) => [...r.exercises, ...Object.keys(r.cardioBy)])).size;
  const n = (v: number) => f.number(v, 0);
  const kg = (v: number) => f.weight(v, 0);
  const tons = (v: number) => `${f.number(v / 1000, v < 10000 ? 1 : 0)} t`;
  const groups: [string, Milestone[]][] = [
    [
      t("ms.training"),
      [
        ["dumbbell", t("ms.workouts"), strength.length, [10, 50, 100, 250, 500], n],
        [
          "flame",
          t("ms.streak"),
          run.best,
          [4, 12, 26, 52, 104],
          (v) => t("ms.weeks", { n: n(v) }),
        ],
        ["calendar", t("ms.month"), Math.max(0, ...perMonth.values()), [8, 12, 16, 20, 25], n],
        [
          "timer",
          t("ms.time"),
          sum(rows.map((r) => r.durationSec)) / 3600,
          [10, 50, 100, 250, 500],
          (v) => `${n(v)} h`,
        ],
        ["layers", t("ms.exercises"), exercises, [10, 25, 50, 75, 100], n],
      ],
    ],
    [
      t("ms.volume"),
      [
        [
          "bolt",
          t("ms.tonnage"),
          sum(rows.map((r) => r.volume)),
          [10000, 100000, 500000, 1e6, 2.5e6],
          tons,
        ],
        ["list", t("ms.sets"), sum(rows.map((r) => r.sets)), [500, 2500, 5000, 10000, 25000], n],
        [
          "repeat",
          t("ms.reps"),
          sum(rows.map((r) => r.reps)),
          [5000, 25000, 50000, 100000, 250000],
          n,
        ],
        ["trophy", t("ms.prs"), index.prEvents.length, [1, 10, 25, 50, 100], n],
      ],
    ],
    [
      t("ms.strength"),
      [
        ["plate", t("ms.bench"), lifts[0] ?? 0, [60, 80, 100, 120, 140], kg],
        ["plate", t("ms.squat"), lifts[1] ?? 0, [80, 100, 140, 180, 220], kg],
        ["plate", t("ms.deadlift"), lifts[2] ?? 0, [100, 140, 180, 220, 260], kg],
        [
          "target",
          t("ms.big3"),
          lifts.every((v) => v > 0) ? sum(lifts) : 0,
          [300, 400, 500, 600, 700],
          kg,
        ],
      ],
    ],
    [
      t("ms.cardio"),
      [
        [
          "heart",
          t("ms.cardioTime"),
          sum(rows.map((r) => r.cardioSec)) / 3600,
          [5, 25, 50, 100, 250],
          (v) => `${n(v)} h`,
        ],
        [
          "flag",
          t("ms.cardioKm"),
          sum(rows.map((r) => r.cardioKm)),
          [25, 100, 250, 500, 1000],
          (v) => `${n(v)} km`,
        ],
      ],
    ],
  ];
  const all = groups.flatMap((g) => g[1]);
  const got = sum(all.map((m) => tierOf(m[2], m[3]).n));
  const hours = rows
    .filter((r) => r.startedAt && !r.imported)
    .map((r) => new Date(r.startedAt).getHours());
  const special: [IconName, string, string, boolean][] = [
    ["sun", t("ms.early"), t("ms.earlySub"), hours.some((h) => h < 7)],
    ["moon", t("ms.night"), t("ms.nightSub"), hours.some((h) => h >= 21)],
    ["timer", t("ms.marathon"), t("ms.marathonSub"), rows.some((r) => r.durationSec >= 7200)],
    ["flag", t("ms.first"), "", rows.length > 0],
  ];
  return (
    <>
      <p className="small dim mb-8">
        {t("ms.reached", { got, total: all.length * tierColors.length })}
      </p>
      {groups.map(([g, ms]) => (
        <div className="card mb-12" key={g}>
          <h4 className="mb-8">{g}</h4>
          {ms.map(([icon, label, v, th, fmt]) => {
            const { n: tier, next, share } = tierOf(v, th);
            return (
              <div
                className="ms-row"
                key={label}
                style={{ "--tc": tier ? tierColors[tier - 1] : "var(--surface-3)" }}
              >
                <span className="ms-ic">
                  <Icon name={icon} />
                </span>
                <div className="ms-main">
                  <div className="ms-top">
                    <b>{label}</b>
                    {tier ? <span className="ms-tier">{tierName(tier - 1)}</span> : null}
                  </div>
                  <div className="ms-pips">
                    {tierColors.map((color, i) => (
                      <i
                        key={color}
                        className={i < tier ? "on" : ""}
                        style={{ "--c": color }}
                        title={`${tierName(i)}: ${fmt(th[i] ?? 0)}`}
                      />
                    ))}
                  </div>
                  <div className="goal-bar ms-bar" style={{ "--p": `${Math.round(share * 100)}%` }}>
                    <i />
                  </div>
                  <div className="ms-sub">
                    {`${fmt(v)} · ${next === null ? t("ms.top") : t("ms.toNext", { left: fmt(next - v), tier: tierName(tier), at: fmt(next) })}`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
      <div className="card">
        <h4 className="mb-8">{t("ms.special")}</h4>
        <div className="badges-grid">
          {special.map(([icon, label, sub, ok]) => (
            <div className={`badge-tile ${ok ? "got" : ""}`} key={label}>
              <span className="bt-ic">
                <Icon name={icon} />
              </span>
              {label}
              {sub ? <em>{sub}</em> : null}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
