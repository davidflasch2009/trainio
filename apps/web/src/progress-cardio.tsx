import { kmhValid, type CardioSession } from "@trainio/core/analytics";
import { isoWeek, weekStartOf } from "@trainio/core/dates";
import { cardioOf, type Cardio } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { previousRange, rowsIn, type Range } from "@trainio/core/progress";
import { linearRegression } from "@trainio/core/strength";
import { meanDone, weeksOf } from "@trainio/core/volume";
import type { ReactNode } from "react";
import {
  barChart,
  barDS,
  chartColors,
  ChartCard,
  donut,
  formatDay,
  lineDS,
  meanLine,
  nf,
  timeLine,
} from "./charts.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { HeartSection } from "./heart.tsx";
import { Icon } from "./icons.tsx";
import { uiState, type UiState } from "./store.ts";
import { Delta, Dropdown, EmptyState, InfoBtn, t } from "./ui.tsx";
import { cardioText, startCardio } from "./workout-actions.tsx";

type Props = { model: Model; ui: UiState; f: Format; today: number; range: Range; full: boolean };

const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const km = (v: number) => `${nf(v, v < 100 ? 2 : 1)} km`;
const kmh = (v: number) => `${nf(v, 1)} km/h`;
const short = { day: "2-digit", month: "2-digit" } as const;

const bestOf = (ss: readonly CardioSession[], of: (x: CardioSession) => number) =>
  ss.reduce<CardioSession | null>((b, x) => (of(x) > (b ? of(b) : 0) ? x : b), null);

function Best({ label, day, text }: { label: string; day: number; text: string }) {
  return (
    <div className="cd-best">
      <span>{label}</span>
      <b>{text}</b>
      <small>{formatDay(day, short)}</small>
    </div>
  );
}

export function Cardio({ model, ui, f, today, range, full }: Props) {
  const { index, settingsFields } = model;
  const c = chartColors();
  const on = (k: string) => feature(settingsFields, k);
  const name = (id: string) => model.exerciseById.get(id)?.name ?? "";
  const infoOf = (id: string): Cardio => {
    const ex = model.exerciseById.get(id);
    return ex ? cardioOf(ex) : { mode: "level", level: "level" };
  };
  const cardioSessions = (id: string) =>
    (index.sessions.get(id) ?? []).filter((s): s is CardioSession => s.kind === "cardio");
  const ids = [...index.sessions.keys()].filter(
    (id) => index.sessions.get(id)?.[0]?.kind === "cardio",
  );
  const heart: ReactNode = on("f_heart") ? (
    <>
      <div className="section-head">
        <h2>{t("pg.heart")}</h2>
      </div>
      <HeartSection model={model} f={f} today={today} range={range} full={full} />
      {on("f_cardio") ? (
        <div className="section-head">
          <h2>{t("pg.cardio")}</h2>
        </div>
      ) : null}
    </>
  ) : null;
  if (!ids.length || !on("f_cardio"))
    return (
      <>
        {heart}
        {on("f_cardio") ? (
          <div className={`card ${heart ? "" : "mt-16"}`}>
            <EmptyState icon="heart" title={t("cdp.emptyTitle")} text={t("cdp.emptyText")}>
              <button
                className="btn btn-primary"
                data-act="startCardio"
                onClick={() => void startCardio(model)}
              >
                <Icon name="heart" />
                {` ${t("cdp.start")}`}
              </button>
            </EmptyState>
          </div>
        ) : null}
      </>
    );
  const prev = previousRange(range);
  const rows = rowsIn(index.rows, range);
  const rowsPrev = prev ? rowsIn(index.rows, prev) : null;
  const start = model.settings.weekStart;
  const weeks = weeksOf(range, start);
  const running = weeks.indexOf(weekStartOf(today, start));
  const labels = weeks.map((w) => t("pg.cw", { n: isoWeek(w).week }));
  const perWeek = (of: (r: (typeof rows)[number]) => number) =>
    weeks.map((w) => sum(rows.filter((x) => x.day >= w && x.day < w + 7).map(of)));
  const minW = perWeek((r) => r.cardioSec).map((v) => Math.round(v / 60));
  const kmW = perWeek((r) => r.cardioKm).map((v) => Math.round(v * 100) / 100);
  const avgLine = (values: readonly number[]) => meanLine(values, meanDone(values, running));
  const speedIds = ids
    .filter((id) => cardioSessions(id).some((x) => kmhValid(x.km, x.seconds)))
    .sort((a, b) => cardioSessions(b).length - cardioSessions(a).length);
  const speedId = speedIds.includes(ui.cardioEx) ? ui.cardioEx : (speedIds[0] ?? "");
  const speed = speedId
    ? cardioSessions(speedId).filter(
        (x) => x.day >= range.from && x.day <= range.to && kmhValid(x.km, x.seconds),
      )
    : [];
  const byExercise = new Map<string, number>();
  for (const x of rows)
    for (const [id, v] of Object.entries(x.cardioBy))
      byExercise.set(id, (byExercise.get(id) ?? 0) + v.seconds / 60);
  const dist = [...byExercise].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const top6 = dist.slice(0, 6);
  const rest = sum(dist.slice(6).map((x) => x[1]));
  const bests = ids
    .map((id) => {
      const ss = cardioSessions(id);
      return {
        id,
        n: ss.length,
        dur: bestOf(ss, (x) => x.seconds),
        far: bestOf(ss, (x) => x.km),
        fast: bestOf(
          ss.filter((x) => kmhValid(x.km, x.seconds)),
          (x) => x.kmh,
        ),
      };
    })
    .sort((a, b) => b.n - a.n);
  const curMin = sum(rows.map((r) => r.cardioSec)) / 60;
  const prevMin = rowsPrev ? sum(rowsPrev.map((r) => r.cardioSec)) / 60 : null;
  const curKm = sum(rows.map((r) => r.cardioKm));
  const prevKm = rowsPrev ? sum(rowsPrev.map((r) => r.cardioKm)) : null;
  const version = [range.from, range.to, index, speedId];
  const lastSpeed = speed.at(-1);
  const firstSpeed = speed[0];
  return (
    <>
      {heart}
      <div className="charts-grid">
        <ChartCard
          id="c1"
          wide
          title={t("cdp.minutes")}
          info={t("cdp.minutesInfo")}
          big={f.duration(curMin * 60)}
          small={t("vo.inRange")}
          delta={prevMin === null ? null : <Delta current={curMin} previous={prevMin} f={f} />}
          version={version}
          full={full}
          draw={() =>
            sum(minW)
              ? barChart(labels, [barDS(t("cdp.minutesLabel"), minW, c.accent), avgLine(minW)], {
                  running,
                  tooltipFmt: (v) => `${nf(v, 0)} min`,
                })
              : null
          }
        />
        <ChartCard
          id="c2"
          wide
          title={t("cdp.distance")}
          info={t("cdp.distanceInfo")}
          big={curKm ? km(curKm) : "–"}
          small={t("vo.inRange")}
          delta={prevKm === null ? null : <Delta current={curKm} previous={prevKm} f={f} />}
          version={version}
          full={full}
          draw={() =>
            sum(kmW)
              ? barChart(labels, [barDS("km", kmW, c.series[0] ?? c.accent), avgLine(kmW)], {
                  running,
                  tooltipFmt: (v) => `${nf(v, 2)} km`,
                  yFmt: (v) => nf(v, 0),
                })
              : null
          }
        />
        {speedIds.length ? (
          <ChartCard
            id="c3"
            wide
            title={t("cdp.pace")}
            info={t("cdp.paceInfo")}
            top={
              <Dropdown
                className="select mt-8"
                style={{ minHeight: 38, paddingTop: 4, paddingBottom: 4 }}
                ariaLabel={t("cdp.kind")}
                value={speedId}
                options={speedIds}
                label={name}
                onChange={(cardioEx) => uiState.set({ ...uiState.get(), cardioEx })}
              />
            }
            big={lastSpeed ? kmh(lastSpeed.kmh) : "–"}
            small={lastSpeed ? t("cdp.last") : t("cdp.noneInRange")}
            delta={
              speed.length > 1 && lastSpeed && firstSpeed ? (
                <Delta current={lastSpeed.kmh} previous={firstSpeed.kmh} f={f} />
              ) : null
            }
            sub={speed.length > 1 && firstSpeed ? `vs. ${formatDay(firstSpeed.day, short)}` : ""}
            version={version}
            full={full}
            draw={() => {
              if (!speed.length) return null;
              const info = infoOf(speedId);
              const pts = speed.map((x) => ({
                x: x.day,
                y: Math.round(x.kmh * 100) / 100,
                label: `${kmh(x.kmh)} (${cardioText(f, { seconds: x.seconds, km: x.km, level: null }, info)})`,
              }));
              const lr = pts.length >= 3 ? linearRegression(pts) : null;
              const first = pts[0];
              const last = pts.at(-1);
              return timeLine(
                [
                  lineDS(name(speedId), pts, c.accent),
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
                { tooltipFmt: kmh, ySuffix: " km/h" },
              );
            }}
          />
        ) : null}
        <ChartCard
          id="c4"
          title={t("cdp.split")}
          info={t("cdp.splitInfo")}
          version={version}
          full={full}
          draw={() =>
            top6.length
              ? donut(
                  [...top6.map(([id]) => name(id)), ...(rest ? [t("pg.other")] : [])],
                  [...top6.map((x) => Math.round(x[1])), ...(rest ? [Math.round(rest)] : [])],
                  [...c.series.slice(0, top6.length), c.faint],
                  (v) => `${nf(v, 0)} min`,
                )
              : null
          }
        />
        <div className="chart-card">
          <div className="cc-head">
            <span className="cc-title">{t("cdp.bests")}</span>
            <InfoBtn text={t("cdp.bestsInfo")} />
          </div>
          <div className="col mt-8" style={{ gap: 12 }}>
            {bests.slice(0, 8).map((b) => {
              const info = infoOf(b.id);
              return (
                <div key={b.id}>
                  <button
                    className="link-btn"
                    style={{ padding: 0, minHeight: 28, color: "var(--text)" }}
                    data-act="openExercise"
                    data-id={b.id}
                    onClick={() => void openExerciseDetail(b.id)}
                  >
                    <b>{name(b.id)}</b> <span className="tiny dim">{`${b.n}×`}</span>
                  </button>
                  <div className="cd-bests">
                    {b.dur ? (
                      <Best
                        label={t("cdp.longest")}
                        day={b.dur.day}
                        text={f.duration(b.dur.seconds)}
                      />
                    ) : null}
                    {info.mode === "dist" ? (
                      <>
                        {b.far?.km ? (
                          <Best label={t("cdp.farthest")} day={b.far.day} text={km(b.far.km)} />
                        ) : null}
                        {b.fast ? (
                          <Best label={t("cdp.fastest")} day={b.fast.day} text={kmh(b.fast.kmh)} />
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
