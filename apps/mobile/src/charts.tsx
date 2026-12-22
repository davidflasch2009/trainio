import { Fragment, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Path, Line, Polyline, Rect, Text as Label } from "react-native-svg";
import { language, t } from "./i18n.ts";
import { usePalette } from "./theme.ts";

type Point = { x: number; y: number };
type Series = {
  label: string;
  points: readonly Point[];
  dots?: boolean;
  rightAxis?: boolean;
  dashed?: boolean;
};
type Bars = { label: string; values: readonly number[] };
type Guide = { value: number; label?: string };
const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat(language, {
  month: "short",
  day: "numeric",
  year: "2-digit",
  timeZone: "UTC",
});
export const dateLabel = (day: number) => date.format(new Date(day * 864e5));
const axisNumber = new Intl.NumberFormat(language, {
  notation: "compact",
  maximumFractionDigits: 1,
});
const axisLabel = (value: number) => axisNumber.format((Math.round(value * 10) || 0) / 10);
const empty = [] as const;
const fractions = [0, 0.5, 1];
const top = 18,
  bottom = 142,
  left = 48,
  right = 35;

type Plot =
  | { series: readonly Series[]; labels?: never; bars?: never }
  | { series?: never; labels: readonly string[]; bars: readonly Bars[] };
function PlotChart({
  series,
  labels,
  bars,
  guides = empty,
  marks = empty,
  running = -1,
  xLabel = dateLabel,
  unit = "",
}: Plot & {
  guides?: readonly Guide[];
  marks?: readonly number[];
  running?: number;
  xLabel?: (value: number) => string;
  unit?: string;
}) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const [selected, select] = useState<number | null>(null);
  const lines = series ?? [];
  const data = bars ?? [];
  const n = labels?.length ?? 0;
  let xmin = Infinity,
    xmax = -Infinity,
    ymin = bars ? 0 : Infinity,
    ymax = bars ? 0 : -Infinity;
  let secondMin = Infinity,
    secondMax = -Infinity;
  for (const line of lines)
    for (const p of line.points) {
      xmin = Math.min(xmin, p.x);
      xmax = Math.max(xmax, p.x);
      if (line.rightAxis) {
        secondMin = Math.min(secondMin, p.y);
        secondMax = Math.max(secondMax, p.y);
      } else {
        ymin = Math.min(ymin, p.y);
        ymax = Math.max(ymax, p.y);
      }
    }
  for (let i = 0; i < n; i++) {
    let up = 0,
      down = 0;
    for (const s of data) {
      const v = s.values[i] ?? 0;
      if (v < 0) down += v;
      else up += v;
    }
    ymin = Math.min(ymin, down);
    ymax = Math.max(ymax, up);
  }
  if (!n && !Number.isFinite(xmin))
    return <Text style={{ color: c.textFaint }}>{t("chart.notEnough")}</Text>;
  for (const g of guides)
    if (Number.isFinite(g.value)) {
      ymin = Math.min(ymin, g.value);
      ymax = Math.max(ymax, g.value);
    }
  if (ymin === ymax) {
    if (!bars) ymin -= 0.5;
    ymax += bars ? 1 : 0.5;
  }
  if (secondMin === secondMax) {
    secondMin -= 0.5;
    secondMax += 0.5;
  }
  const space = Math.max(1, width - left - right);
  const x = (value: number) =>
    left + (xmax === xmin ? 0.5 : (value - xmin) / (xmax - xmin)) * space;
  const y = (value: number, second = false) =>
    bottom -
    (second ? (value - secondMin) / (secondMax - secondMin) : (value - ymin) / (ymax - ymin)) *
      (bottom - top);
  const slot = space / Math.max(1, n);
  const color = (i: number) => c.series[i % c.series.length] ?? c.accent;
  const datasets = series ?? data;
  const ticks = bars
    ? [...new Set(fractions.map((f) => Math.round(f * (n - 1))))]
    : [...new Set(fractions.map((f) => Math.round(xmin + f * (xmax - xmin))))];
  const legend = datasets.length > 1;
  const active =
    selected !== null &&
    (bars ? selected >= 0 && selected < n : selected >= xmin && selected <= xmax)
      ? selected
      : null;
  return (
    <View style={{ gap: 4 }} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {width > left + right && (
        <Svg
          width={width}
          height={168}
          onPress={(e) => {
            const fraction = Math.max(0, Math.min(1, (e.nativeEvent.locationX - left) / space));
            if (bars) {
              select(Math.min(n - 1, Math.floor(fraction * n)));
              return;
            }
            const target = xmin + fraction * (xmax - xmin);
            let nearest = xmin;
            for (const line of lines)
              for (const p of line.points)
                if (Math.abs(p.x - target) < Math.abs(nearest - target)) nearest = p.x;
            select(nearest);
          }}
        >
          {fractions.map((f) => {
            const value = ymin + f * (ymax - ymin);
            return (
              <Fragment key={f}>
                <Line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke={c.border} />
                <Label
                  x={left - 5}
                  y={y(value) + 3}
                  textAnchor="end"
                  fill={c.textDim}
                  fontSize={10}
                >
                  {axisLabel(value)}
                </Label>
                {Number.isFinite(secondMin) && (
                  <Label x={width - right + 3} y={y(value) + 3} fontSize={10} fill={color(1)}>
                    {axisLabel(secondMin + f * (secondMax - secondMin))}
                  </Label>
                )}
              </Fragment>
            );
          })}
          {ticks.map((v) => (
            <Label
              key={v}
              x={bars ? left + (v + 0.5) * slot : x(v)}
              y={162}
              fontSize={10}
              fill={c.textDim}
              textAnchor="middle"
            >
              {labels?.[v] ?? xLabel(v)}
            </Label>
          ))}
          {data.map((s, j) => {
            const paths = ["", ""];
            for (let i = 0; i < n; i++) {
              const value = s.values[i] ?? 0;
              if (value === 0) continue;
              let base = 0;
              for (let layer = 0; layer < j; layer++) {
                const other = data[layer]?.values[i] ?? 0;
                if (Math.sign(other) === Math.sign(value)) base += other;
              }
              const path = `M${left + (i + 0.1) * slot} ${y(base)}h${slot * 0.8}V${y(base + value)}h${-slot * 0.8}Z`;
              paths[i === running ? 1 : 0] += path;
            }
            return (
              <Fragment key={s.label}>
                <Path d={paths[0] ?? ""} fill={color(j)} />
                <Path d={paths[1] ?? ""} fill={color(j)} opacity={0.55} />
              </Fragment>
            );
          })}
          {guides
            .filter((g) => Number.isFinite(g.value))
            .map((g) => (
              <Fragment key={g.value}>
                <Line
                  x1={left}
                  x2={width - right}
                  y1={y(g.value)}
                  y2={y(g.value)}
                  stroke={c.textFaint}
                  strokeDasharray="4 4"
                />
                {g.label && (
                  <Label
                    x={width - right}
                    y={y(g.value) - 3}
                    textAnchor="end"
                    fontSize={9}
                    fill={c.textDim}
                  >
                    {g.label}
                  </Label>
                )}
              </Fragment>
            ))}
          {[...new Set(marks)]
            .filter((v) => v >= xmin && v <= xmax)
            .map((v) => (
              <Line
                key={v}
                x1={x(v)}
                x2={x(v)}
                y1={top}
                y2={bottom}
                stroke={c.textDim}
                strokeDasharray="3 4"
              />
            ))}
          {lines.map((s, i) => (
            <Fragment key={color(i)}>
              {!s.dots && (
                <Polyline
                  points={s.points.map((p) => `${x(p.x)},${y(p.y, s.rightAxis)}`).join(" ")}
                  fill="none"
                  stroke={color(i)}
                  strokeWidth={2}
                  {...(s.dashed ? { strokeDasharray: "5 3" } : {})}
                />
              )}
              {(s.dots || s.points.length === 1) && (
                <Path
                  d={s.points.map((p) => `M${x(p.x)} ${y(p.y, s.rightAxis)}h0.01`).join(" ")}
                  stroke={color(i)}
                  strokeWidth={6}
                  strokeLinecap="round"
                  fill="none"
                />
              )}
            </Fragment>
          ))}
          {active !== null && (
            <Line
              x1={bars ? left + (active + 0.5) * slot : x(active)}
              x2={bars ? left + (active + 0.5) * slot : x(active)}
              y1={top}
              y2={bottom}
              stroke={c.textDim}
            />
          )}
        </Svg>
      )}
      {(legend || Boolean(unit)) && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {Boolean(unit) && <Text style={{ color: c.textDim, fontSize: 12 }}>{unit}</Text>}
          {legend &&
            datasets.map((s, i) => (
              <Text key={color(i)} style={{ color: c.textDim, fontSize: 12 }}>
                <Text style={{ color: color(i) }}>● </Text>
                {s.label}
              </Text>
            ))}
        </View>
      )}
      {active !== null && (
        <Text style={{ color: c.text, fontSize: 12 }}>
          {[
            labels?.[active] ?? xLabel(active),
            ...(bars
              ? data.map((s) => `${s.label} ${number.format(s.values[active] ?? 0)}`)
              : lines.flatMap((s) =>
                  s.points
                    .filter((p) => p.x === active)
                    .map((p) => `${s.label} ${number.format(p.y)}`),
                )),
          ].join(" · ")}
        </Text>
      )}
    </View>
  );
}

export function LineChart(props: {
  series: readonly Series[];
  guides?: Guide[];
  marks?: number[];
  xLabel?: (v: number) => string;
  unit?: string;
}) {
  return <PlotChart {...props} />;
}
export function BarChart(props: {
  labels: readonly string[];
  bars: readonly Bars[];
  guides?: Guide[];
  running?: number;
  unit?: string;
}) {
  return <PlotChart {...props} />;
}

export function RankedBars({
  items,
  format,
}: {
  items: readonly { id: string; label: string; value: number }[];
  format: (v: number) => string;
}) {
  const c = usePalette();
  const limit = Math.max(1, ...items.map((p) => Math.abs(p.value)));
  if (!items.length) return <Text style={{ color: c.textFaint }}>{t("chart.notEnough")}</Text>;
  return (
    <View style={{ gap: 8 }}>
      {items.map((p) => (
        <View key={p.id} style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ color: c.text, flexShrink: 1 }}>{p.label}</Text>
            <Text style={{ color: c.textDim }}>{format(p.value)}</Text>
          </View>
          <Svg width="100%" height={5}>
            <Rect
              width={`${(100 * Math.abs(p.value)) / limit}%`}
              height={5}
              fill={p.value < 0 ? c.textFaint : (c.series[0] ?? c.accent)}
            />
          </Svg>
        </View>
      ))}
    </View>
  );
}
