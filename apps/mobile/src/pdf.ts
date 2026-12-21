import { exerciseName } from "@trainio/core/i18n";
import { app } from "@trainio/core/app";
import { isoDate } from "@trainio/core/dates";
import { cardioOf } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { entryLine, exerciseReport, reportSpec, trainingLog } from "@trainio/core/pdf";
import { t } from "./i18n.ts";

const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const shortDate = (f: Format, date: string) =>
  f.day(date, { day: "2-digit", month: "2-digit", year: "2-digit" });

const style = `
  @page { margin: 16mm 15mm; }
  body { font-family: -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif; color: #141414; font-size: 10pt; }
  .cover { background: #0b0d10; color: #f1f3f5; padding: 40mm 15mm; margin: -16mm -15mm 0; height: 240mm; page-break-after: always; }
  .cover h1 { font-size: 32pt; margin: 0 0 6mm; }
  .cover .bar { width: 18mm; height: 3mm; background: #39ff88; margin: 4mm 0 8mm; }
  .cover h2 { font-size: 20pt; margin: 0 0 3mm; }
  .cover .dim { color: #9aa3af; }
  .cover .stat { margin-top: 7mm; }
  .cover .stat b { display: block; font-size: 18pt; color: #f1f3f5; }
  .w { page-break-inside: avoid; margin-bottom: 5mm; }
  .wh { background: #eef1f5; border-radius: 2mm; padding: 2mm 3mm; display: flex; justify-content: space-between; font-weight: 700; }
  .wh span { font-weight: 400; color: #5a5a5a; font-size: 9pt; }
  .note { color: #5a5a5a; font-size: 9pt; margin: 1mm 3mm; }
  .e { display: flex; gap: 4mm; margin: 1mm 3mm; }
  .e b { width: 55mm; flex: none; }
  h1.r { font-size: 22pt; margin: 0; }
  .sub { color: #5a5a5a; margin: 1mm 0 5mm; }
  .boxes { display: flex; gap: 2.5mm; }
  .box { flex: 1; background: #eef1f5; border-radius: 2mm; padding: 2mm 3mm; }
  .box span { display: block; color: #5a5a5a; font-size: 8pt; }
  .box b { font-size: 12pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 5mm; font-size: 9pt; }
  th { text-align: left; border-bottom: 1px solid #ccc; }
  td { vertical-align: top; padding: 1mm 1mm 1mm 0; border-bottom: 1px solid #eee; }
  td.r, th.r { text-align: right; }
  footer { margin-top: 8mm; color: #8a8a8a; font-size: 8pt; text-align: center; }
`;

const page = (body: string, f: Format) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>${style}</style></head><body>${body}<footer>${esc(t("share.trackedImage", { app: app.name }))} · ${esc(shortDate(f, isoDate()))}</footer></body></html>`;

/** Das Trainingsprotokoll: cover with the totals, then every workout with its exercises. */
export function logHtml(model: Model, f: Format, from: number, name: string) {
  const log = trainingLog(model, from);
  const first = log.workouts[0];
  const last = log.workouts.at(-1);
  if (!first || !last) throw new Error(t("pdf.noWorkouts"));
  const stats = [
    [t("pdf.workouts"), String(log.totals.workouts)],
    [t("pdf.tonnage"), f.volume(log.totals.volume)],
    [t("pdf.sets"), f.number(log.totals.sets, 0)],
    [t("pdf.prs"), String(log.totals.prs)],
    [t("pdf.time"), f.duration(log.totals.seconds)],
  ];
  const cover = `<section class="cover"><h1>${esc(app.name)}</h1><div class="bar"></div><h2>${esc(t("pdf.log"))}</h2><div class="dim">${esc(`${shortDate(f, first.date)} – ${shortDate(f, last.date)}`)}</div><div class="dim">${esc(name)}</div>${stats.map(([k, v]) => `<div class="stat dim">${esc(k ?? "")}<b>${esc(v ?? "")}</b></div>`).join("")}</section>`;
  const workouts = log.workouts
    .map((w) => {
      const row = log.rowOf.get(w.id);
      const day = f.day(w.date, {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
      const main = row?.cardioOnly
        ? t("pdf.cardio")
        : `${f.volume(row?.volume ?? 0)} · ${t("sets.count", { count: row?.sets ?? 0 })}`;
      const cardio =
        row?.cardioSec && !row.cardioOnly
          ? ` · ${t("pdf.cardio")} ${f.duration(row.cardioSec)}`
          : "";
      const note = model.workoutFields.get(w.id)?.notes;
      const lines = w.entries.flatMap((_, i) => {
        const line = entryLine(model, f, w, i, t);
        return line
          ? [`<div class="e"><b>${esc(line[0])}</b><span>${esc(line[1])}</span></div>`]
          : [];
      });
      return `<div class="w"><div class="wh">${esc(`${day}  ·  ${w.name || w.planDayName || t("pdf.workout")}`)}<span>${esc(`${f.duration(w.durationSec)} · ${main}${cardio}`)}</span></div>${typeof note === "string" && note ? `<div class="note">${esc(note)}</div>` : ""}${lines.join("")}</div>`;
    })
    .join("");
  return page(cover + workouts, f);
}

/** A line chart as SVG, one or two series over the days. */
function chartSvg(
  series: { label: string; points: { x: number; y: number }[]; color: string }[],
  unit: string,
  f: Format,
) {
  const W = 680;
  const H = 300;
  const L = 50;
  const B = 30;
  const all = series.flatMap((s) => s.points);
  if (!all.length) return "";
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(0, ...ys);
  const y1 = Math.max(...ys) * 1.1 || 1;
  const px = (x: number) => L + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - L - 10);
  const py = (y: number) => H - B - ((y - y0) / (y1 - y0)) * (H - B - 20);
  const ticks = [0, 0.5, 1].map((k) => y0 + k * (y1 - y0));
  const day = (d: number) =>
    f.day(isoDate(new Date(d * 864e5)), { day: "2-digit", month: "2-digit", year: "2-digit" });
  return `<svg width="100%" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="margin-top:5mm">
    ${ticks.map((v) => `<line x1="${L}" x2="${W - 10}" y1="${py(v)}" y2="${py(v)}" stroke="#e5e5e5"/><text x="${L - 6}" y="${py(v) + 4}" text-anchor="end" font-size="11" fill="#555">${esc(`${f.number(v, 0)}${unit ? ` ${unit}` : ""}`)}</text>`).join("")}
    <text x="${L}" y="${H - 8}" font-size="11" fill="#555">${esc(day(x0))}</text>
    <text x="${W - 10}" y="${H - 8}" font-size="11" fill="#555" text-anchor="end">${esc(day(x1))}</text>
    ${series
      .map(
        (s, i) =>
          `<polyline fill="none" stroke="${s.color}" stroke-width="${i ? 2 : 3}" points="${s.points.map((p) => `${px(p.x)},${py(p.y)}`).join(" ")}"/>${i === 0 && s.points.length < 40 ? s.points.map((p) => `<circle cx="${px(p.x)}" cy="${py(p.y)}" r="3" fill="${s.color}"/>`).join("") : ""}<text x="${L + 10 + i * 160}" y="14" font-size="12" fill="${s.color}">${esc(s.label)}</text>`,
      )
      .join("")}
  </svg>`;
}

/** Der Übungsbericht: tiles, the chart and every session of one exercise. */
export function reportHtml(model: Model, f: Format, exerciseId: string, from: number) {
  const report = exerciseReport(model, exerciseId, from);
  const ss = report.sessions;
  const first = ss[0];
  const last = ss.at(-1);
  const exercise = model.exerciseById.get(exerciseId);
  if (!first || !last || !exercise) throw new Error(t("pdf.noData"));
  const spec = reportSpec(model, f, report.kind, ss, report.record, cardioOf(exercise), t);
  const [l1, f1, l2, f2] = spec.chart;
  const series = [
    {
      label: l1,
      points: ss.map((s) => ({ x: s.day, y: f1(s) })).filter((p) => p.y > 0),
      color: "#0b8f48",
    },
    ...(l2 && f2
      ? [
          {
            label: l2,
            points: ss.map((s) => ({ x: s.day, y: f2(s) })).filter((p) => p.y > 0),
            color: "#2a78d6",
          },
        ]
      : []),
  ];
  const head = `<h1 class="r">${esc(exerciseName(t, exercise))}</h1><div class="sub">${esc(t("pdf.reportSub", { from: shortDate(f, first.date), to: shortDate(f, last.date), n: ss.length }))}</div>`;
  const boxes = `<div class="boxes">${spec.boxes.map(([k, v]) => `<div class="box"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>`;
  const rows = ss
    .toReversed()
    .map((s) => {
      const [list, c3, c4, c5] = spec.row(s);
      return `<tr><td>${esc(shortDate(f, s.date))}</td><td>${esc(list)}</td><td>${esc(c3)}</td><td>${esc(c4)}</td><td class="r">${esc(c5)}</td></tr>`;
    })
    .join("");
  const table = `<table><tr><th>${esc(t("pdf.date"))}</th><th>${esc(spec.cols[0])}</th><th>${esc(spec.cols[1])}</th><th>${esc(spec.cols[2])}</th><th class="r">${esc(spec.cols[3])}</th></tr>${rows}</table>`;
  return page(head + boxes + chartSvg(series, spec.yUnit, f) + table, f);
}
