import type { Session } from "@trainio/core/analytics";
import { dayOfNumber } from "@trainio/core/dates";
import Chart from "chart.js/auto";
import type { ChartConfiguration, ChartDataset, ChartType, Plugin, Scale, Tick } from "chart.js";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { language, t } from "./ui.tsx";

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

declare module "chart.js" {
  interface PluginOptionsByType<TType extends ChartType> {
    thresholds?: Partial<Thresholds>;
  }
}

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

type Point = { x: number; y: number };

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
    thresholds,
  }: { tooltipFmt?: (v: number) => string; thresholds?: Thresholds | undefined },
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
          ticks: { maxTicksLimit: 5, callback: yAuto() },
        },
      },
      plugins: {
        legend: { display: false, position: "bottom" },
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
            label: (ctx) => `${ctx.dataset.label ?? ""}: ${tooltipFmt(ctx.parsed.y)}`,
          },
        },
      },
    },
  };
}

export const fixLines = (sessions: readonly Session[]): Thresholds | undefined => {
  const lines = sessions
    .filter((s) => s.kind === "strength" && s.fix)
    .map((s) => ({ value: s.day, label: t("chart.formFix"), color: chartColors().warning }));
  return lines.length ? { axis: "x", lines } : undefined;
};

let lastScroll = 0;
document.addEventListener("scroll", () => (lastScroll = performance.now()), {
  capture: true,
  passive: true,
});

export function ChartBox({
  id,
  label,
  draw,
  version,
  full,
}: {
  id: string;
  label: string;
  draw: () => ChartConfiguration | null;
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
    const dpr = devicePixelRatio || 1;
    if (cv.clientWidth && Math.abs(cv.width - cv.clientWidth * dpr) > 2) chart.resize();
    // Chart.js measures with getBoundingClientRect, so a chart drawn while its sheet is still
    // scaling in comes out too small; measure again once the sheet has settled.
    const sheet = cv.closest(".modal");
    const settle = (event: Event) => {
      if (event.target === sheet) chart.resize();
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
