import type { Row } from "@trainio/core/analytics";
import { isoWeek, weekStartOf } from "@trainio/core/dates";
import { muscles as allMuscles, type Exercise, type Muscle } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import {
  exerciseRegions,
  groupOf,
  regionKeys,
  regionSets,
  volumeBand,
  type Region,
} from "@trainio/core/muscles";
import { rowsIn, type Range } from "@trainio/core/progress";
import { useRef, useState, type ReactNode } from "react";
import { bodyMap } from "./body-map.ts";
import {
  alpha,
  barChart,
  barDS,
  chartColors,
  ChartCard,
  nf,
  type BarLine,
  type Thresholds,
} from "./charts.tsx";
import { Modal, openDialog } from "./dialogs.tsx";
import { openExerciseDetail } from "./exercise-detail.tsx";
import { Icon } from "./icons.tsx";
import { uiState, type UiState } from "./store.ts";
import { Dropdown, InfoBtn, replay, t } from "./ui.tsx";

type Props = { model: Model; ui: UiState; f: Format; today: number; range: Range; full: boolean };

const muscles = allMuscles.filter((m) => m !== "Ausdauer");
const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

/** Grey at 0, a soft accent below 4, up to the full accent at 10, glowing from 10 to 20. */
const regionColor = (pw: number) => {
  if (!(pw > 0)) return "var(--mus-off)";
  if (pw < 10)
    return `color-mix(in srgb, var(--accent) ${Math.round(pw < 4 ? 20 + (30 * pw) / 4 : 50 + (50 * (pw - 4)) / 6)}%, var(--mus-off))`;
  return `color-mix(in srgb, var(--mus-hi) ${Math.round(Math.min(1, Math.max(0, (pw - 10) / 10)) * 65)}%, var(--accent))`;
};
const bandLines = (c: ReturnType<typeof chartColors>, axis: "x" | "y"): Thresholds => ({
  axis,
  lines: [
    { value: 4, label: t("mu.band.effective"), color: c.dim },
    { value: 10, label: t("mu.band.high"), color: c.dim },
    { value: 20, label: t("mu.band.veryHigh"), color: c.dim },
  ],
});

/** Sub-regions inside the atlas outlines (left half). */
const sections: Record<
  "front" | "back",
  Partial<Record<Region, Partial<Record<Region, string>>>>
> = {
  front: {
    brust_m: {
      brust_o: "M230 290H380V348Q310 334 248 371Z",
      brust_u: "M240 412Q299 426 371 398V451H240Z",
    },
    delt_v: { delt_s: "M180 294H242Q213 335 211 403H180Z" },
  },
  back: {
    trap_m: {
      trap_o: "M980 275H1090V348Q1040 324 980 324Z",
      trap_u: "M975 357Q1020 375 1090 400V487H975Z",
    },
    rotatoren: { rhomboiden: "M1004 304H1050V416H1032Q1021 362 1004 343Z" },
  },
};
const isRegion = (k: string): k is Region => regionKeys.some((r) => r === k);

const badge = (v: number | null, lo: number, hi: number) =>
  v === null ? null : v < lo || v > hi ? (
    <span className="badge warn">
      <Icon name="warn" />
      {` ${t("mu.imbalance")}`}
    </span>
  ) : (
    <span className="badge accent">
      <Icon name="check" />
      {` ${t("mu.balanced")}`}
    </span>
  );

function BodySvg({
  view,
  value,
  selected,
  onTap,
}: {
  view: "front" | "back";
  value: (k: Region) => number;
  selected: Region | null;
  onTap: (k: Region) => void;
}) {
  const v = bodyMap[view];
  const front = view === "front";
  const axis = front ? 364 : 1084;
  const id = `body-${view}`;
  const defs: ReactNode[] = [];
  const muscle = (k: Region, d: string, key: string, clip?: string) => {
    const label = `${t(`region.${k}`)}: ${t("mu.perWeekValue", { n: nf(value(k), 1) })}`;
    return (
      <path
        key={key}
        className={`mus${selected === k ? " sel" : ""}`}
        data-act="muscleTap"
        data-m={k}
        d={d}
        fill={regionColor(value(k))}
        {...(clip ? { clipPath: clip } : {})}
        role="button"
        aria-label={label}
        onClick={() => onTap(k)}
      >
        <title>{label}</title>
      </path>
    );
  };
  const half = (side: string) =>
    Object.entries<readonly string[]>(v.paired).flatMap(([k, paths]) =>
      paths.map((d, i) => {
        const key = `${side}-${k}-${i}`;
        if (k === "neutral" || !isRegion(k)) return <path key={key} d={d} fill="var(--fig)" />;
        const parts = Object.entries(sections[view][k] ?? {}).flatMap(([part, mask]) => {
          if (!isRegion(part) || !mask) return [];
          if (side === "l")
            defs.push(
              <clipPath key={`${key}-${part}`} id={`${id}-cut-${part}`}>
                <path d={mask} />
              </clipPath>,
            );
          return [muscle(part, d, `${key}-${part}`, `url(#${id}-cut-${part})`)];
        });
        return [muscle(k, d, key), ...parts];
      }),
    );
  const left = half("l");
  const right = half("r");
  return (
    <svg
      viewBox={`${axis - 340} 75 680 1340`}
      role="img"
      aria-label={t(front ? "mu.mapFront" : "mu.mapBack")}
    >
      <defs>{defs}</defs>
      <path className="base" d={v.outline} />
      {v.common.map((d) => (
        <path key={d} d={d} fill="var(--fig)" />
      ))}
      {left}
      <g transform={`translate(${2 * axis} 0) scale(-1 1)`}>{right}</g>
      <text x={axis} y="1400">
        {t(front ? "mu.front" : "mu.back")}
      </text>
    </svg>
  );
}

function RegionSheet({
  dialog,
  region,
  model,
  rows,
  f,
}: {
  dialog: number;
  region: Region;
  model: Model;
  rows: readonly Row[];
  f: Format;
}) {
  const exercise = (id: string) => model.exerciseById.get(id);
  const perExercise = new Map<string, number>();
  for (const w of rows)
    for (const [id, n] of Object.entries(w.exerciseWeightedSets)) {
      const weight = exerciseRegions(exercise(id)).get(region);
      if (weight) perExercise.set(id, (perExercise.get(id) ?? 0) + n * weight);
    }
  const sets = sum([...perExercise.values()]);
  const library = model.exercises
    .filter((e) => exerciseRegions(e).get(region) === 1 && !perExercise.has(e.id))
    .slice(0, 8);
  const group = allMuscles.find((m) => m === groupOf.get(region));
  const groupName = group ? t(`muscle.${group}`) : "";
  return (
    <Modal dialog={dialog} title={t(`region.${region}`)} size="sm">
      <p className="small dim">
        {`${t("mu.group")} `}
        <b>{groupName}</b>
      </p>
      <div className="pr-grid mt-12" style={{ gridTemplateColumns: "1fr" }}>
        <div className="pr-box">
          <span>{t("mu.setsThisWeek")}</span>
          <b>{f.number(sets, 1)}</b>
        </div>
      </div>
      <h4 className="mt-16 mb-8">{t("mu.exercisesThisWeek")}</h4>
      {perExercise.size ? (
        <div className="list">
          {[...perExercise]
            .sort((a, b) => b[1] - a[1])
            .map(([id, n]) => (
              <button
                key={id}
                className="list-item"
                data-act="openExercise"
                data-id={id}
                onClick={() => void openExerciseDetail(id)}
              >
                <span className="li-main">
                  <span className="li-title">{exercise(id)?.name ?? ""}</span>
                  <div className="li-sub">
                    {t(exerciseRegions(exercise(id)).get(region) === 1 ? "mu.main" : "mu.helper")}
                  </div>
                </span>
                <span className="dim small">{t("mu.nSets", { n: f.number(n, 1) })}</span>
                <Icon name="chevR" className="li-chev" />
              </button>
            ))}
        </div>
      ) : (
        <p className="dim small">{t("mu.noneInRange")}</p>
      )}
      {library.length ? (
        <>
          <h4 className="mt-16 mb-8">{t("mu.forThisMuscle")}</h4>
          <div className="chips wrap">
            {library.map((e) => (
              <button
                key={e.id}
                className="chip"
                data-act="openExercise"
                data-id={e.id}
                onClick={() => void openExerciseDetail(e.id)}
              >
                {e.name}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </Modal>
  );
}

export function Muscles({ model, ui, f, today, range, full }: Props) {
  const { index, settings } = model;
  const c = chartColors();
  const [selected, setSelected] = useState<Region | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const rows = rowsIn(index.rows, range);
  const weeksN = Math.max(1, range.len / 7);
  const direct = new Map<Muscle, number>(
    muscles.map((m) => [m, sum(rows.map((w) => w.primary[m] ?? 0))]),
  );
  const helped = new Map<Muscle, number>(
    muscles.map((m) => [m, sum(rows.map((w) => w.secondary[m] ?? 0))]),
  );
  const pwD = (m: Muscle) => (direct.get(m) ?? 0) / weeksN;
  const pwH = (m: Muscle) => (helped.get(m) ?? 0) / weeksN;
  const perWeek = (m: Muscle) => pwD(m) + pwH(m) / 2;
  const colorOf = (m: Muscle) => (perWeek(m) < 4 ? c.faint : c.accent);
  const cat = (k: string) => sum(rows.map((w) => w.categories[k] ?? 0));
  const push = cat("Push");
  const pull = cat("Pull");
  const legs = cat("Legs");
  const pushPull = push ? pull / push : null;
  const legsUpper = push + pull ? legs / (push + pull) : null;
  const start = settings.weekStart;
  const weeks: number[] = [];
  for (let w = weekStartOf(range.from, start); w <= range.to; w += 7) weeks.push(w);
  const running = weeks.indexOf(weekStartOf(today, start));
  const weekly = <T,>(of: (rs: Row[]) => T) =>
    weeks.map((w) => of(rows.filter((x) => x.day >= w && x.day < w + 7)));
  const labels = weeks.map((w) => t("pg.cw", { n: isoWeek(w).week }));
  const setsOf = (m: Muscle) => direct.get(m) ?? 0;
  const topMuscles = muscles
    .filter((m) => setsOf(m) > 0)
    .sort((a, b) => setsOf(b) - setsOf(a))
    .slice(0, 7);
  const neglected = muscles.filter((m) => perWeek(m) < 4);
  const usage = new Map([...index.sessions].map(([id, ss]) => [id, ss.length]));
  const suggest = (m: string) =>
    model.exercises
      .filter((e) => e.muscleGroups[0] === m || e.muscleGroups.some((x) => x === m))
      .sort(
        (a, b) =>
          Number(b.muscleGroups[0] === m) - Number(a.muscleGroups[0] === m) ||
          (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0),
      )
      .slice(0, 2);
  const isPrimary = (id: string, m: string) => model.exerciseById.get(id)?.muscleGroups[0] === m;
  const variety = muscles.map(
    (m) =>
      [m, new Set(rows.flatMap((w) => w.exercises.filter((id) => isPrimary(id, m)))).size] as const,
  );
  const shares = muscles
    .map((m) => [m, setsOf(m)] as const)
    .filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1]);
  const top7 = shares.slice(0, 7);
  const rest = sum(shares.slice(7).map((x) => x[1]));
  const weekRows = index.rows.filter((r) => r.day >= weekStartOf(today, start) && r.day <= today);
  const regions = regionSets(weekRows, (id) => model.exerciseById.get(id));
  const rpw = (k: Region) => regions.get(k) ?? 0;
  const regionList = regionKeys.toSorted((a, b) => rpw(b) - rpw(a));
  const version = [range.from, range.to, index, ui.muscleSel];
  const tap = async (k: Region) => {
    setSelected(k);
    await openDialog<null>(({ id }) => (
      <RegionSheet dialog={id} region={k} model={model} rows={weekRows} f={f} />
    ));
    setSelected(null);
  };
  const ratioLine = (label: string, data: (number | null)[]): BarLine => ({
    type: "line",
    label,
    data,
    borderColor: c.accent,
    backgroundColor: c.accent,
    pointRadius: 3,
    spanGaps: true,
    tension: 0.3,
  });
  const ratioChart = (
    label: string,
    data: (number | null)[],
    floor: number,
    lines: [number, number],
  ) => {
    if (!data.some((v) => v !== null)) return null;
    const mx = Math.max(floor, ...data.flatMap((v, i) => (v !== null && i !== running ? [v] : [])));
    return barChart(labels, [ratioLine(label, data)], {
      running,
      max: Math.ceil(mx * 1.15 * 2) / 2,
      yFmt: (v) => nf(v, 1),
      tooltipFmt: (v) => nf(v, 2),
      thresholds: {
        axis: "y",
        lines: lines.map((value) => ({ value, label: nf(value, 1), color: c.faint })),
      },
    });
  };
  const sel = ui.muscleSel;
  return (
    <div className="charts-grid">
      <div className="chart-card wide">
        <div className="cc-head">
          <span className="cc-title">{t("mu.heatmap")}</span>
          <InfoBtn text={t("mu.heatmapInfo")} />
        </div>
        <div className="body-map mt-8">
          <BodySvg view="front" value={rpw} selected={selected} onTap={(k) => void tap(k)} />
          <BodySvg view="back" value={rpw} selected={selected} onTap={(k) => void tap(k)} />
        </div>
        <div className="row mt-8 tiny dim">
          <span>0</span>
          <span
            className="heat-scale"
            style={{
              background:
                "linear-gradient(90deg, var(--mus-off), color-mix(in srgb, var(--accent) 50%, var(--mus-off)) 20%, var(--accent) 50%, color-mix(in srgb, var(--mus-hi) 65%, var(--accent)))",
            }}
          />
          <span>{t("mu.scaleTop")}</span>
        </div>
        <button
          type="button"
          className={`reg-toggle${ui.regOpen ? " open" : ""}`}
          data-act="regToggle"
          aria-expanded={ui.regOpen}
          aria-controls="regList"
          onClick={() => {
            uiState.set({ ...uiState.get(), regOpen: !ui.regOpen });
            if (!ui.regOpen) requestAnimationFrame(() => replay(list.current, "fx-up"));
          }}
        >
          <span>{t("mu.allMuscles")}</span>
          <Icon name="chevD" />
        </button>
        <div className="reg-list mt-8" id="regList" ref={list} hidden={!ui.regOpen}>
          {regionList.map((k) => (
            <button
              key={k}
              className="reg-item"
              data-act="muscleTap"
              data-m={k}
              onClick={() => void tap(k)}
            >
              <span className="reg-dot" style={{ background: regionColor(rpw(k)) }} />
              <span className="reg-name">{t(`region.${k}`)}</span>
              <b>{nf(rpw(k), 1)}</b>
              <i style={{ "--w": `${Math.min(100, (rpw(k) / 20) * 100)}%` }} />
            </button>
          ))}
        </div>
      </div>
      <ChartCard
        id="m2"
        wide
        title={t("mu.perGroup")}
        size="lg"
        info={t("mu.perGroupInfo")}
        version={version}
        full={full}
        draw={() =>
          barChart(
            [...muscles],
            [
              barDS(
                t("vo.direct"),
                muscles.map((m) => round(pwD(m), 1)),
                muscles.map(colorOf),
                { borderRadius: 0 },
              ),
              barDS(
                t("vo.assisting"),
                muscles.map((m) => round(pwH(m), 1)),
                muscles.map((m) => alpha(colorOf(m), 0.3)),
              ),
            ],
            {
              horizontal: true,
              stacked: true,
              legend: true,
              tooltipFmt: (v) => t("pg.nSets", { n: nf(v, 1) }),
              thresholds: bandLines(c, "x"),
              max: Math.max(24, Math.ceil(Math.max(...muscles.map((m) => pwD(m) + pwH(m))) + 2)),
              footer: (i) => {
                const m = muscles[i];
                if (!m) return "";
                return t("mu.countsAs", {
                  n: nf(perWeek(m), 1),
                  band: t(`mu.band.${volumeBand(perWeek(m))}`),
                });
              },
            },
          )
        }
      />
      <ChartCard
        id="m3"
        title={t("mu.distribution")}
        info={t("mu.distributionInfo")}
        version={version}
        full={full}
        draw={() => {
          if (!top7.length) return null;
          const all: (readonly [string, number])[] = [
            ...top7,
            ...(rest ? [[t("pg.other"), rest] as const] : []),
          ];
          const tot = sum(all.map((x) => x[1]));
          return barChart(
            all.map((x) => x[0]),
            [
              barDS(
                t("mu.share"),
                all.map((x) => round((x[1] / tot) * 100, 1)),
                all.map((x) => (x[0] === t("pg.other") ? c.faint : c.accent)),
              ),
            ],
            {
              horizontal: true,
              yFmt: (v) => `${v} %`,
              tooltipFmt: (v, i) => `${nf(v, 0)} % · ${t("pg.nSets", { n: all[i]?.[1] ?? 0 })}`,
            },
          );
        }}
      />
      <ChartCard
        id="m4"
        title={t("mu.pushPull")}
        info={t("mu.pushPullInfo")}
        big={pushPull === null ? "–" : nf(pushPull, 2)}
        small={t("mu.pushPullSmall", { pull, push })}
        top={<div className="mt-8">{badge(pushPull, 0.8, 1.2)}</div>}
        version={version}
        full={full}
        draw={() =>
          ratioChart(
            t("mu.pullPush"),
            weekly((rs) => {
              const p = sum(rs.map((w) => w.categories.Push ?? 0));
              const q = sum(rs.map((w) => w.categories.Pull ?? 0));
              return p ? round(q / p, 2) : null;
            }),
            1.5,
            [0.8, 1.2],
          )
        }
      />
      <ChartCard
        id="m5"
        title={t("mu.legsUpper")}
        info={t("mu.legsUpperInfo")}
        big={legsUpper === null ? "–" : nf(legsUpper, 2)}
        small={t("mu.legsUpperSmall", { legs, upper: push + pull })}
        top={<div className="mt-8">{badge(legsUpper, 0.4, 0.8)}</div>}
        version={version}
        full={full}
        draw={() =>
          ratioChart(
            t("mu.legsPerUpper"),
            weekly((rs) => {
              const up = sum(rs.map((w) => (w.categories.Push ?? 0) + (w.categories.Pull ?? 0)));
              const l = sum(rs.map((w) => w.categories.Legs ?? 0));
              return up ? round(l / up, 2) : null;
            }),
            1,
            [0.4, 0.8],
          )
        }
      />
      <div className="chart-card">
        <div className="cc-head">
          <span className="cc-title">{t("mu.neglected")}</span>
          <InfoBtn text={t("mu.neglectedInfo")} />
        </div>
        {neglected.length ? (
          neglected.map((m) => (
            <div className="ratio-row small" key={m}>
              <span className="ampel-dot" style={{ background: "var(--danger)" }} />
              <span className="grow">
                <b style={{ fontSize: 14 }}>{m}</b>{" "}
                <span className="dim">{`${nf(perWeek(m), 1)}/W${helped.get(m) ? ` (${t("mu.directN", { n: nf(pwD(m), 1) })})` : ""}`}</span>
                <br />
                <span className="dim">
                  {suggest(m).map((e: Exercise) => (
                    <button
                      key={e.id}
                      className="link-btn"
                      style={{ minHeight: 28, padding: "0 6px 0 0", fontSize: 12.5 }}
                      data-act="openExercise"
                      data-id={e.id}
                      onClick={() => void openExerciseDetail(e.id)}
                    >
                      {e.name}
                    </button>
                  ))}
                </span>
              </span>
            </div>
          ))
        ) : (
          <p className="dim small mt-8">{t("mu.noneNeglected")}</p>
        )}
      </div>
      <ChartCard
        id="m7"
        title={t("mu.progress")}
        info={t("mu.progressInfo")}
        top={
          <Dropdown
            className="select mt-8"
            style={{ minHeight: 38, paddingTop: 4, paddingBottom: 4 }}
            ariaLabel={t("st.muscle")}
            value={muscles.find((m) => m === sel) ?? "Brust"}
            options={muscles}
            label={(m) => m}
            onChange={(muscleSel) => uiState.set({ ...uiState.get(), muscleSel })}
          />
        }
        version={version}
        full={full}
        draw={() => {
          const d = weekly((rs) => sum(rs.map((w) => w.primary[sel] ?? 0)));
          const h = weekly((rs) => sum(rs.map((w) => w.secondary[sel] ?? 0)));
          if (!(sum(d) + sum(h))) return null;
          return barChart(
            labels,
            [
              {
                type: "line",
                label: t("vo.direct"),
                data: d,
                borderColor: c.accent,
                backgroundColor: alpha(c.accent, 0.16),
                fill: "origin",
                pointRadius: 3,
                tension: 0.3,
              },
              {
                type: "line",
                label: t("vo.assisting"),
                data: h,
                borderColor: alpha(c.accent, 0.4),
                backgroundColor: alpha(c.accent, 0.07),
                fill: "-1",
                pointRadius: 0,
                borderWidth: 1.5,
                tension: 0.3,
                runAlpha: 0.2,
              },
            ],
            {
              stacked: true,
              legend: sum(h) > 0,
              running,
              tooltipFmt: (v) => t("pg.nSets", { n: v }),
              thresholds: bandLines(c, "y"),
            },
          );
        }}
      />
      <ChartCard
        id="m9"
        wide
        title={t("mu.overTime")}
        info={t("mu.overTimeInfo")}
        size="lg"
        version={version}
        full={full}
        draw={() =>
          topMuscles.length
            ? barChart(
                labels,
                [
                  ...topMuscles.map((m, i) =>
                    barDS(
                      m,
                      weekly((rs) => sum(rs.map((w) => w.primary[m] ?? 0))),
                      c.series[i] ?? c.accent,
                      {
                        borderRadius: 0,
                        borderColor: c.surface,
                        borderWidth: { top: 1 },
                      },
                    ),
                  ),
                  ...(muscles.length > topMuscles.length
                    ? [
                        barDS(
                          t("pg.other"),
                          weekly((rs) =>
                            sum(
                              rs.map((w) =>
                                sum(
                                  muscles
                                    .filter((m) => !topMuscles.includes(m))
                                    .map((m) => w.primary[m] ?? 0),
                                ),
                              ),
                            ),
                          ),
                          c.faint,
                          { borderRadius: 0, borderColor: c.surface, borderWidth: { top: 1 } },
                        ),
                      ]
                    : []),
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
      <ChartCard
        id="m8"
        title={t("mu.variety")}
        info={t("mu.varietyInfo")}
        size="lg"
        big={new Set(rows.flatMap((w) => w.exercises)).size}
        small={t("mu.varietySmall")}
        version={version}
        full={full}
        draw={() =>
          variety.some((x) => x[1])
            ? barChart(
                variety.map((x) => x[0]),
                [
                  barDS(
                    t("mu.exercises"),
                    variety.map((x) => x[1]),
                    c.series[0] ?? c.accent,
                  ),
                ],
                { horizontal: true, tooltipFmt: (v) => t("mu.nExercises", { n: v }) },
              )
            : null
        }
      />
    </div>
  );
}
