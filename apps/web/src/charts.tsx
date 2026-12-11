import type { Session } from "@trainio/core/analytics";
import { dayOfNumber } from "@trainio/core/dates";
import Chart from "chart.js/auto";
import type { ChartConfiguration, ChartDataset, ChartType, Plugin, Scale, Tick } from "chart.js";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Modal, openDialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { InfoBtn, language, t } from "./ui.tsx";

const root = document.documentElement;
const cssVar = (name: string) => getComputedStyle(root).getPropertyValue(name).trim();

const probe = document.createElement("i");
probe.hidden = true;
const resolveColor = (color: string) => {
  if (!probe.isConnected) root.append(probe);
  probe.style.color = "";
  probe.style.color = color;
  return probe.style.color ? getComputedStyle(probe).color : color;
};

export function alpha(color: string, a: number) {
  let c = color.trim();
  if (c && !/^(rgba?\(|#)/i.test(c)) c = resolveColor(c);
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const srgb = /^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)/i.exec(c);
  if (srgb)
    return `rgba(${[srgb[1], srgb[2], srgb[3]].map((v) => Math.round(Math.min(1, Math.max(0, Number(v))) * 255)).join(", ")}, ${a})`;
  if (c.startsWith("#")) {
    let h = c.slice(1);
    if (h.length === 3)
      h = h
        .split("")
        .map((x) => x + x)
        .join("");
    const n = Number.parseInt(h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  return c;
}

const colorVar = (name: string) => {
  const v = cssVar(name);
  return !v || /^(#|rgb)/i.test(v) ? v : alpha(v, 1);
};

export function chartColors() {
  return {
    accent: colorVar("--accent"),
    text: colorVar("--text"),
    dim: colorVar("--text-dim"),
    faint: colorVar("--text-faint"),
    grid: colorVar("--grid"),
    surface: colorVar("--surface"),
    danger: colorVar("--danger"),
    warning: colorVar("--warning"),
    success: colorVar("--success"),
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => colorVar(`--c${i}`)),
  };
}

const crosshair: Plugin = {
  id: "crosshair",
  afterDatasetsDraw(chart) {
    if (!("type" in chart.config) || chart.config.type !== "line") return;
    const active = chart.tooltip?.getActiveElements() ?? [];
    const first = active[0];
    if (!first) return;
    const { chartArea: a, ctx } = chart;
    ctx.save();
    ctx.strokeStyle = cssVar("--border-strong");
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(first.element.x, a.top);
    ctx.lineTo(first.element.x, a.bottom);
    ctx.stroke();
    ctx.restore();
  },
};
Chart.register(crosshair);

let defaultsFor = "";
export function applyDefaults(full: boolean) {
  const c = chartColors();
  const key = JSON.stringify([
    c,
    full,
    cssVar("--tip"),
    cssVar("--surface-3"),
    cssVar("--border-strong"),
  ]);
  if (key === defaultsFor) return;
  defaultsFor = key;
  const d = Chart.defaults;
  d.font.family = getComputedStyle(document.body).fontFamily;
  d.color = c.dim;
  d.borderColor = c.grid;
  d.maintainAspectRatio = false;
  d.responsive = true;
  d.animation = { ...d.animation, duration: full ? 350 : 0 };
  Object.assign(d.plugins.tooltip, {
    backgroundColor: cssVar("--tip") || cssVar("--surface-3"),
    titleColor: c.text,
    bodyColor: c.text,
    borderColor: cssVar("--border-strong"),
    borderWidth: 1,
    padding: 10,
    cornerRadius: 10,
    boxPadding: 4,
    usePointStyle: true,
  });
  Object.assign(d.plugins.legend.labels, {
    usePointStyle: true,
    boxWidth: 8,
    boxHeight: 8,
    padding: 14,
    color: c.dim,
  });
  Object.assign(d.elements.point, { radius: 0, hoverRadius: 6, hitRadius: 14 });
  d.elements.line.borderWidth = 2;
  d.elements.line.borderCapStyle = "round";
  d.elements.line.borderJoinStyle = "round";
  d.elements.bar.borderRadius = 4;
  d.scale.grid.lineWidth = 1;
  d.scale.ticks.color = c.faint;
  d.font.size = 11;
  d.plugins.tooltip.titleFont = { weight: 600, size: 12 };
  d.plugins.tooltip.bodyFont = { weight: 500, size: 12.5 };
}

type Line = { value: number; label: string; color: string };
export type Thresholds = { axis: "x" | "y"; lines: Line[] };

type Ranges = { list: ([number, number] | null)[]; color: string; edge: string };

declare module "chart.js" {
  interface PluginOptionsByType<TType extends ChartType> {
    thresholds?: Partial<Thresholds>;
    rangeBand?: Ranges;
  }
}

/** A target band behind bars per category; equal neighbours join into one band. */
const rangeBandPlugin: Plugin = {
  id: "rangeBand",
  beforeDatasetsDraw(chart, _args, options: Partial<Ranges>) {
    const list = options.list ?? [];
    if (!list.some(Boolean)) return;
    const { ctx, chartArea: a, scales } = chart;
    const { x, y } = scales;
    if (!x || !y) return;
    const step =
      list.length > 1 ? Math.abs(x.getPixelForValue(1) - x.getPixelForValue(0)) : a.right - a.left;
    ctx.save();
    ctx.beginPath();
    ctx.rect(a.left, a.top, a.right - a.left, a.bottom - a.top);
    ctx.clip();
    for (const [i, r] of list.entries()) {
      if (!r) continue;
      const cx = x.getPixelForValue(i);
      const y0 = y.getPixelForValue(r[0]);
      const y1 = y.getPixelForValue(r[1]);
      ctx.fillStyle = options.color ?? "";
      ctx.fillRect(cx - step / 2, Math.min(y0, y1), step, Math.max(1, Math.abs(y0 - y1)));
      ctx.fillStyle = options.edge ?? "";
      ctx.fillRect(cx - step / 2, Math.min(y0, y1), step, 1);
      ctx.fillRect(cx - step / 2, Math.max(y0, y1) - 1, step, 1);
    }
    ctx.restore();
  },
};

const thresholdPlugin: Plugin = {
  id: "thresholds",
  afterDatasetsDraw(chart, _args, options: Partial<Thresholds>) {
    const lines = options.lines ?? [];
    if (!lines.length) return;
    const { ctx, chartArea: a, scales } = chart;
    const axis = options.axis === "x" ? scales.x : scales.y;
    if (!axis) return;
    ctx.save();
    ctx.font = `600 10.5px ${getComputedStyle(document.body).fontFamily}`;
    for (const l of lines) {
      const p = axis.getPixelForValue(l.value);
      if (
        !Number.isFinite(p) ||
        (options.axis === "x" ? p < a.left || p > a.right : p < a.top || p > a.bottom)
      )
        continue;
      ctx.strokeStyle = l.color;
      ctx.fillStyle = l.color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (options.axis === "x") {
        ctx.moveTo(p, a.top);
        ctx.lineTo(p, a.bottom);
      } else {
        ctx.moveTo(a.left, p);
        ctx.lineTo(a.right, p);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (options.axis === "x") {
        ctx.textAlign = p > a.right - 34 ? "right" : p < a.left + 34 ? "left" : "center";
        ctx.fillText(l.label, p, a.top - 5);
      } else {
        ctx.textAlign = "left";
        ctx.fillText(l.label, a.left + 4, p - 4);
      }
    }
    ctx.restore();
  },
};

const dayFormats = new Map<string, Intl.DateTimeFormat>();
export const formatDay = (day: number, options: Intl.DateTimeFormatOptions) => {
  const key = JSON.stringify(options);
  let format = dayFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(language, options);
    dayFormats.set(key, format);
  }
  return format.format(new Date(`${dayOfNumber(day)}T00:00`));
};

function dayTick(this: Scale, value: string | number) {
  const span = this.max - this.min || 0;
  return span > 420
    ? formatDay(Number(value), { month: "short", year: "2-digit" })
    : formatDay(Number(value), { day: "2-digit", month: "2-digit" });
}

function dropCrowdedTicks(axis: Scale) {
  const ticks = axis.ticks;
  if (ticks.length < 4) return;
  const [a, b, c] = ticks;
  const last = ticks.at(-1);
  const before = ticks.at(-2);
  if (!a || !b || !c || !last || !before) return;
  const step = c.value - b.value;
  if (last.value - before.value < step * 0.6) ticks.splice(ticks.length - 2, 1);
  if (b.value - a.value < step * 0.6) ticks.splice(1, 1);
}

const numbers = new Map<number, Intl.NumberFormat>();
export const nf = (value: number, digits = 1) => {
  let format = numbers.get(digits);
  if (!format) {
    format = new Intl.NumberFormat(language, { maximumFractionDigits: digits });
    numbers.set(digits, format);
  }
  return format.format(value);
};

export const yAuto = (suffix = "") =>
  function (value: string | number, _i: number, ticks: Tick[]) {
    const [a, b] = ticks;
    const step = a && b ? Math.abs(b.value - a.value) : 1;
    return nf(Number(value), step >= 1 ? 0 : step >= 0.1 ? 1 : 2) + suffix;
  };

type Point = { x: number; y: number; label?: string };

/** Mean over a time window (days): smooths alternating training days. */
export const timeAvg = (points: readonly Point[], days = 21) =>
  points.map((p) => {
    const w = points.filter((q) => q.x <= p.x && q.x > p.x - days);
    return { x: p.x, y: Math.round((w.reduce((s, q) => s + q.y, 0) / w.length) * 100) / 100 };
  });

export const barDS = (
  label: string,
  data: (number | null)[],
  color: string | string[],
  extra: {
    borderRadius?: number;
    borderColor?: string;
    borderWidth?: number | { top: number };
    /** How strongly the running period's bar fades. */
    runAlpha?: number;
  } = {},
) => ({
  label,
  data,
  backgroundColor: color,
  hoverBackgroundColor: Array.isArray(color) ? color.map((x) => alpha(x, 0.8)) : alpha(color, 0.8),
  borderRadius: 4,
  borderSkipped: "start" as const,
  maxBarThickness: 22,
  categoryPercentage: 0.8,
  barPercentage: 0.9,
  ...extra,
});

/** A line drawn over bars; `runAlpha` fades its point of the running period. */
export type BarLine = ChartDataset<"line", (number | null)[]> & {
  type: "line";
  isMean?: boolean;
  runAlpha?: number;
};

/** A dashed line at the mean, drawn over bars. */
export const meanLine = (values: readonly number[], mean: number, label = "Ø"): BarLine => ({
  type: "line",
  isMean: true,
  label,
  data: values.map(() => mean),
  borderColor: chartColors().dim,
  borderDash: [4, 4],
  borderWidth: 1.5,
  pointRadius: 0,
  fill: false,
});

/** Bars by category; without `yFmt` they are counts. `running` fades the bar of the period still running. */
export function barChart(
  labels: string[],
  datasets: (ReturnType<typeof barDS> | BarLine)[],
  {
    tooltipFmt,
    yFmt,
    horizontal = false,
    stacked = false,
    legend = false,
    max,
    running = -1,
    thresholds,
    footer,
    ranges,
  }: {
    tooltipFmt: (v: number, i: number) => string;
    yFmt?: (v: number) => string;
    horizontal?: boolean;
    stacked?: boolean;
    legend?: boolean;
    max?: number;
    running?: number;
    thresholds?: Thresholds;
    footer?: (i: number) => string;
    /** A target band per category behind the bars; the value axis always shows it. */
    ranges?: { list: ([number, number] | null)[]; color: string; edge: string };
  },
): ChartConfiguration<"bar" | "line", (number | null)[]> {
  for (const d of datasets) {
    if (running < 0) continue;
    if ("type" in d) {
      if (d.isMean || typeof d.borderColor !== "string") continue;
      const color = d.borderColor;
      const fade = d.runAlpha ?? 0.35;
      d.segment = { borderDash: (ctx) => (ctx.p1DataIndex === running ? [4, 4] : undefined) };
      d.pointBackgroundColor = d.data.map((_, j) => (j === running ? alpha(color, fade) : color));
      continue;
    }
    const fade = d.runAlpha ?? 0.35;
    const color = (j: number) =>
      Array.isArray(d.backgroundColor) ? (d.backgroundColor[j] ?? "") : d.backgroundColor;
    d.hoverBackgroundColor = d.data.map((_, j) =>
      j === running ? alpha(color(j), fade + 0.1) : d.runAlpha ? color(j) : alpha(color(j), 0.8),
    );
    d.backgroundColor = d.data.map((_, j) => (j === running ? alpha(color(j), fade) : color(j)));
  }
  const value = horizontal ? "x" : "y";
  const category = horizontal ? "y" : "x";
  return {
    type: "bar",
    data: { labels, datasets },
    plugins: [...(thresholds ? [thresholdPlugin] : []), ...(ranges ? [rangeBandPlugin] : [])],
    options: {
      indexAxis: horizontal ? "y" : "x",
      layout: { padding: { top: thresholds?.axis === "x" ? 16 : 0 } },
      interaction: { mode: "index", intersect: false },
      scales: {
        [category]: {
          stacked,
          grid: { display: false },
          border: { display: false },
          ticks: { maxRotation: 0, autoSkip: !horizontal, maxTicksLimit: horizontal ? 40 : 8 },
        },
        [value]: {
          stacked,
          beginAtZero: true,
          ...(max === undefined ? {} : { max }),
          ...(ranges
            ? {
                suggestedMin: Math.min(0, ...ranges.list.flatMap((r) => r ?? [])),
                suggestedMax: Math.max(0, ...ranges.list.flatMap((r) => r ?? [])),
              }
            : {}),
          grid: { color: chartColors().grid },
          border: { display: false },
          ticks: {
            maxTicksLimit: 5,
            callback: (v: number | string) => (yFmt ?? ((x: number) => nf(x, 0)))(Number(v)),
            ...(yFmt ? {} : { precision: 0 }),
          },
        },
      },
      plugins: {
        legend: { display: legend, position: "bottom" },
        thresholds: thresholds ?? {},
        ...(ranges ? { rangeBand: ranges } : {}),
        tooltip: {
          callbacks: {
            title: (items) => {
              const first = items[0];
              if (!first) return "";
              return `${first.label}${first.dataIndex === running ? ` · ${t("chart.running")}` : ""}`;
            },
            label: (ctx) =>
              `${ctx.dataset.label ?? ""}: ${tooltipFmt(horizontal ? ctx.parsed.x : ctx.parsed.y, ctx.dataIndex)}`,
            ...(footer ? { footer: (items) => (items[0] ? footer(items[0].dataIndex) : "") } : {}),
          },
        },
      },
    },
  };
}

export function donut(
  labels: string[],
  data: number[],
  colors: string[],
  tooltipFmt: (v: number) => string,
): ChartConfiguration<"doughnut", number[]> {
  const total = data.reduce((s, v) => s + v, 0);
  return {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data,
          backgroundColor: colors,
          borderColor: chartColors().surface,
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    },
    options: {
      cutout: "62%",
      plugins: {
        legend: { position: "right", labels: { padding: 10 } },
        tooltip: {
          callbacks: {
            label: (ctx) =>
              `${ctx.label}: ${tooltipFmt(ctx.parsed)} (${nf(total ? (ctx.parsed / total) * 100 : 0, 0)} %)`,
          },
        },
      },
    },
  };
}

export const heatColor = (level: number) =>
  level <= 0
    ? "var(--surface-2)"
    : `color-mix(in srgb, var(--accent) ${[0, 28, 50, 75, 100][Math.min(4, level)]}%, var(--surface-2))`;

export function lineDS(label: string, data: Point[], color: string): ChartDataset<"line", Point[]> {
  const c = chartColors();
  const n = data.length;
  return {
    label,
    data,
    borderColor: color,
    backgroundColor: alpha(color, 0.1),
    fill: true,
    tension: 0.25,
    pointRadius: (ctx) => (n <= 16 ? 3 : ctx.dataIndex === n - 1 ? 3.5 : 0),
    pointHoverRadius: 5,
    pointHitRadius: 12,
    pointBackgroundColor: color,
    pointBorderColor: c.surface,
    pointBorderWidth: 2,
    borderWidth: 2,
    spanGaps: true,
  };
}

export function timeLine(
  datasets: ChartDataset<"line", Point[]>[],
  {
    tooltipFmt = (v: number) => nf(v, 1),
    yFmt,
    ySuffix = "",
    thresholds,
    legend = false,
    yMin,
    yMax,
  }: {
    tooltipFmt?: (v: number) => string;
    yFmt?: (v: number) => string;
    ySuffix?: string;
    thresholds?: Thresholds | undefined;
    legend?: boolean;
    yMin?: number;
    yMax?: number;
  },
): ChartConfiguration<"line", Point[]> {
  const xs = datasets.flatMap((d) => d.data.map((p) => p.x)).filter(Number.isFinite);
  const single = xs.length > 0 && Math.min(...xs) === Math.max(...xs);
  const only = xs[0] ?? 0;
  return {
    type: "line",
    data: { datasets },
    plugins: thresholds ? [thresholdPlugin] : [],
    options: {
      ...(thresholds?.axis === "x" ? { layout: { padding: { top: 14 } } } : {}),
      interaction: { mode: "nearest", axis: "x", intersect: false },
      scales: {
        x: {
          type: "linear",
          bounds: "data",
          grid: { display: false },
          border: { display: false },
          ...(single ? { min: only - 7, max: only + 7 } : {}),
          ticks: { maxTicksLimit: 5, maxRotation: 0, callback: dayTick },
          afterBuildTicks: dropCrowdedTicks,
        },
        y: {
          grid: { color: chartColors().grid },
          border: { display: false },
          ...(yMin === undefined ? {} : { min: yMin }),
          ...(yMax === undefined ? {} : { max: yMax }),
          ticks: { maxTicksLimit: 5, callback: yFmt ? (v) => yFmt(Number(v)) : yAuto(ySuffix) },
        },
      },
      plugins: {
        legend: { display: legend, position: "bottom" },
        thresholds: thresholds ?? {},
        tooltip: {
          callbacks: {
            title: (items) => {
              const first = items[0];
              return first
                ? formatDay(Math.round(first.parsed.x), {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                    year: "2-digit",
                  })
                : "";
            },
            label: (ctx) => {
              const raw: unknown = ctx.raw;
              const own =
                typeof raw === "object" && raw !== null && "label" in raw ? raw.label : null;
              return `${ctx.dataset.label ?? ""}: ${typeof own === "string" ? own : tooltipFmt(ctx.parsed.y)}`;
            },
          },
        },
      },
    },
  };
}

export const fixLines = (
  sessions: readonly Session[],
  from = Number.NEGATIVE_INFINITY,
  to = Number.POSITIVE_INFINITY,
): Thresholds | undefined => {
  const lines = sessions
    .filter((s) => s.kind === "strength" && s.fix && s.day >= from && s.day <= to)
    .map((s) => ({ value: s.day, label: t("chart.formFix"), color: chartColors().warning }));
  return lines.length ? { axis: "x", lines } : undefined;
};

const pad = (a: string, b: string) => Number.parseFloat(a) + Number.parseFloat(b);
let lastScroll = 0;
document.addEventListener("scroll", () => (lastScroll = performance.now()), {
  capture: true,
  passive: true,
});

export function ChartBox<T extends ChartType, D extends unknown[]>({
  id,
  label,
  draw,
  version,
  full,
}: {
  id: string;
  label: string;
  draw: () => ChartConfiguration<T, D> | null;
  version: unknown;
  full: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [empty, setEmpty] = useState(false);
  const mount = useEffectEvent((animate: boolean, _version: unknown) => {
    const cv = canvas.current;
    if (!cv) return () => {};
    applyDefaults(animate);
    Chart.getChart(cv)?.destroy();
    const config = draw();
    setEmpty(!config);
    if (!config) return () => {};
    const chart = new Chart(cv, config);
    // Chart.js measures its box with getBoundingClientRect, which a sheet still scaling in
    // shrinks; the computed width and height are the layout's, untouched by transforms.
    const box = cv.parentElement;
    if (box) {
      const style = getComputedStyle(box);
      const edges = (side: "Left" | "Right" | "Top" | "Bottom") =>
        pad(style[`padding${side}`], style[`border${side}Width`]);
      const inner = style.boxSizing === "border-box";
      const width = Number.parseFloat(style.width) - (inner ? edges("Left") + edges("Right") : 0);
      const height = Number.parseFloat(style.height) - (inner ? edges("Top") + edges("Bottom") : 0);
      const outer = width + edges("Left") + edges("Right");
      if (Math.abs(box.getBoundingClientRect().width - outer) > 0.01) chart.resize(width, height);
    }
    const dpr = devicePixelRatio || 1;
    if (cv.clientWidth && Math.abs(cv.width - cv.clientWidth * dpr) > 2) chart.resize();
    // Chart.js measures with getBoundingClientRect, so a chart drawn while its sheet is still
    // scaling in comes out too small; measure again once the sheet has stopped scaling (on
    // desktop its opacity settles first).
    const sheet = cv.closest<HTMLElement>(".modal");
    const settle = (event: TransitionEvent) => {
      if (event.target === sheet && event.propertyName === "transform") chart.resize();
    };
    sheet?.addEventListener("transitionend", settle);
    return () => {
      sheet?.removeEventListener("transitionend", settle);
      chart.destroy();
    };
  });
  useEffect(() => {
    let undo = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      const wait = 160 - (performance.now() - lastScroll);
      if (wait > 0) timer = setTimeout(run, wait);
      else undo = mount(full, version);
    };
    run();
    return () => {
      clearTimeout(timer);
      undo();
    };
  }, [version, full]);
  return (
    <>
      <canvas
        ref={canvas}
        id={`cv-${id}`}
        role="img"
        aria-label={label}
        style={empty ? { display: "none" } : undefined}
      />
      {empty ? <div className="chart-empty">{t("chart.notEnough")}</div> : null}
    </>
  );
}

const value = (v: unknown) =>
  v === null || v === undefined
    ? "–"
    : typeof v === "object" && "y" in v
      ? nf(Number(v.y), 1)
      : nf(Number(v), 1);
const xOf = (p: unknown) =>
  typeof p === "object" && p !== null && "x" in p ? Number(p.x) : Number.NaN;

/** Every chart has a table as its twin, in the full-screen view. */
function ChartTable<T extends ChartType, D extends unknown[]>({
  config,
}: {
  config: ChartConfiguration<T, D> | null;
}) {
  if (!config) return <p className="dim">{t("chart.noData")}</p>;
  const sets = config.data.datasets;
  const labels = config.data.labels;
  if (labels)
    return (
      <table className="tbl">
        <thead>
          <tr>
            <th />
            {sets.map((d) => (
              <th key={d.label} className="r">
                {d.label ?? ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((l, i) => (
            <tr key={String(l)}>
              <td>{Array.isArray(l) ? l.join(" ") : String(l)}</td>
              {sets.map((d) => (
                <td key={d.label} className="r">
                  {value(d.data[i])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  const xs = [...new Set(sets.flatMap((d) => d.data.map(xOf)))].sort((a, b) => b - a);
  return (
    <table className="tbl">
      <thead>
        <tr>
          <th>{t("chart.date")}</th>
          {sets.map((d) => (
            <th key={d.label} className="r">
              {d.label ?? ""}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {xs.slice(0, 400).map((x) => (
          <tr key={x}>
            <td>
              {formatDay(Math.round(x), { day: "2-digit", month: "2-digit", year: "2-digit" })}
            </td>
            {sets.map((d) => {
              const p = d.data.find((q) => xOf(q) === x);
              return (
                <td key={d.label} className="r">
                  {p === undefined ? "" : value(p)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const expandChart = <T extends ChartType, D extends unknown[]>(
  id: string,
  title: string,
  draw: () => ChartConfiguration<T, D> | null,
  full: boolean,
) =>
  openDialog<null>(({ id: dialog }) => (
    <Modal dialog={dialog} title={title} size="full">
      <div className="chart-box" style={{ height: "min(62vh,520px)" }}>
        <ChartBox id={`${id}__full`} label={title} draw={draw} version={null} full={full} />
      </div>
      <h4 className="mt-24 mb-8">{t("chart.table")}</h4>
      <div className="table-wrap">
        <ChartTable config={draw()} />
      </div>
    </Modal>
  ));

/** A card with a figure and its chart, as the progress views show them. */
export function ChartCard<T extends ChartType, D extends unknown[]>({
  id,
  title,
  info,
  big,
  small,
  delta,
  sub,
  top,
  extra,
  size = "",
  wide = false,
  draw,
  version,
  full,
}: {
  id: string;
  title: string;
  info?: string;
  big?: ReactNode;
  small?: string;
  delta?: ReactNode;
  sub?: ReactNode;
  top?: ReactNode;
  extra?: ReactNode;
  size?: string;
  wide?: boolean;
  draw: () => ChartConfiguration<T, D> | null;
  version: unknown;
  full: boolean;
}) {
  return (
    <div className={`chart-card ${wide ? "wide" : ""}`}>
      <div className="cc-head">
        <span className="cc-title">{title}</span>
        {info ? <InfoBtn text={info} /> : null}
        <button
          className="btn-icon"
          style={{ width: 36, height: 36 }}
          data-act="chartExpand"
          data-id={id}
          data-title={title}
          aria-label={t("chart.full")}
          onClick={() => void expandChart(id, title, draw, full)}
        >
          <Icon name="expand" />
        </button>
      </div>
      {top}
      {big === undefined ? null : (
        <div className="cc-big">
          <b>{big}</b>
          {small ? <small>{small}</small> : null}
          {delta}
        </div>
      )}
      {sub ? <div className="cc-sub">{sub}</div> : null}
      <div className={`chart-box ${size}`}>
        <ChartBox id={id} label={title} draw={draw} version={version} full={full} />
      </div>
      {extra}
    </div>
  );
}
