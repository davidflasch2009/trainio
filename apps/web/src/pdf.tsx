import { exerciseName } from "@trainio/core/i18n";
import { app } from "@trainio/core/app";
import type { Session } from "@trainio/core/analytics";
import { dayNumber, isoDate } from "@trainio/core/dates";
import { cardioOf } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import {
  entryLine,
  exerciseReport,
  pdfRanges,
  rangeStart,
  reportExercises,
  reportSpec,
  trainingLog,
  type PdfRange,
  type ReportSpec,
} from "@trainio/core/pdf";
import Chart from "chart.js/auto";
import type { jsPDF } from "jspdf";
import { useState } from "react";
import { applyDefaults, nf } from "./charts.tsx";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { uiState, useModel } from "./store.ts";
import { toast } from "./toast.tsx";
import { Dropdown, t, useFormat } from "./ui.tsx";

/** The PDF fonts know Latin-1 only: typographic marks become their plain twins, the rest goes. */
const safe = (s: string) =>
  s
    .replaceAll(/[–—]/g, "-")
    .replaceAll(/[„“”]/g, '"')
    .replaceAll(/[‚‘’]/g, "'")
    .replaceAll("…", "...")
    .replaceAll("•", "-")
    .replaceAll("≈", "~")
    .replaceAll(/[^\t\n\r -ÿ]/gu, "");
const slug = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
const shortDate = (f: Format, date: string) =>
  f.day(date, { day: "2-digit", month: "2-digit", year: "2-digit" });

type Sheet = { doc: jsPDF; y: number; page: number };

const text = (st: Sheet, s: string, x: number, y: number, o?: { align: "left" | "right" }) =>
  st.doc.text(safe(s), x, y, o);
function footer(st: Sheet, f: Format, today: string) {
  const d = st.doc;
  d.setFontSize(8);
  d.setTextColor(140);
  d.text(
    safe(
      t("pdf.footer", {
        app: app.name,
        date: f.day(today, { day: "2-digit", month: "2-digit", year: "numeric" }),
      }),
    ),
    15,
    292,
  );
  d.text(String(st.page), 195, 292, { align: "right" });
  d.setTextColor(20);
}
function need(st: Sheet, h: number, f: Format, today: string) {
  if (st.y + h <= 282) return;
  footer(st, f, today);
  st.doc.addPage();
  st.page++;
  st.y = 20;
}

function cover(
  st: Sheet,
  title: string,
  sub: string,
  name: string,
  stats: readonly (readonly [string, string])[],
) {
  const d = st.doc;
  d.setFillColor(11, 13, 16);
  d.rect(0, 0, 210, 297, "F");
  d.setFillColor(57, 255, 136);
  d.rect(15, 60, 18, 3, "F");
  d.setTextColor(241, 243, 245);
  d.setFont("helvetica", "bold");
  d.setFontSize(32);
  text(st, app.name, 15, 52);
  d.setFontSize(20);
  text(st, title, 15, 80);
  d.setFont("helvetica", "normal");
  d.setFontSize(12);
  d.setTextColor(154, 163, 175);
  text(st, sub, 15, 90);
  text(st, name, 15, 98);
  let y = 125;
  for (const [k, v] of stats) {
    d.setTextColor(154, 163, 175);
    d.setFontSize(10);
    text(st, k, 15, y);
    d.setTextColor(241, 243, 245);
    d.setFontSize(18);
    d.setFont("helvetica", "bold");
    text(st, v, 15, y + 8);
    d.setFont("helvetica", "normal");
    y += 20;
  }
  d.setTextColor(20);
  d.addPage();
  st.page++;
  st.y = 20;
}

function workoutLog(
  PDF: typeof jsPDF,
  model: Model,
  f: Format,
  from: number,
  today: string,
  name: string,
) {
  const log = trainingLog(model, from);
  const first = log.workouts[0];
  const last = log.workouts.at(-1);
  if (!first || !last) throw new Error(t("pdf.noWorkouts"));
  const st: Sheet = { doc: new PDF({ unit: "mm", format: "a4" }), y: 20, page: 1 };
  const d = st.doc;
  cover(st, t("pdf.log"), `${shortDate(f, first.date)} - ${shortDate(f, last.date)}`, name, [
    [t("pdf.workouts"), String(log.totals.workouts)],
    [t("pdf.tonnage"), f.volume(log.totals.volume)],
    [t("pdf.sets"), nf(log.totals.sets, 0)],
    [t("pdf.prs"), String(log.totals.prs)],
    [t("pdf.time"), f.duration(log.totals.seconds)],
  ]);
  for (const w of log.workouts) {
    const row = log.rowOf.get(w.id);
    need(st, 24, f, today);
    d.setFillColor(238, 241, 245);
    d.roundedRect(15, st.y - 5, 180, 9, 2, 2, "F");
    d.setFont("helvetica", "bold");
    d.setFontSize(11);
    const day = f.day(w.date, {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    text(st, `${day}  ·  ${w.name || w.planDayName || t("pdf.workout")}`, 18, st.y + 1);
    d.setFont("helvetica", "normal");
    d.setFontSize(9);
    d.setTextColor(90);
    const main = row?.cardioOnly
      ? t("pdf.cardio")
      : `${f.volume(row?.volume ?? 0)} · ${t("sets.count", { count: row?.sets ?? 0 })}`;
    const cardio =
      row?.cardioSec && !row.cardioOnly ? ` · ${t("pdf.cardio")} ${f.duration(row.cardioSec)}` : "";
    text(st, `${f.duration(w.durationSec)} · ${main}${cardio}`, 192, st.y + 1, { align: "right" });
    d.setTextColor(20);
    st.y += 10;
    const note = model.workoutFields.get(w.id)?.notes;
    const notes = typeof note === "string" ? note : "";
    if (notes) {
      d.setFontSize(9);
      d.setTextColor(90);
      const ls: string[] = d.splitTextToSize(safe(notes), 175);
      need(st, ls.length * 4, f, today);
      d.text(ls, 18, st.y);
      st.y += ls.length * 4 + 1;
      d.setTextColor(20);
    }
    for (const [i] of w.entries.entries()) {
      const line = entryLine(model, f, w, i, t);
      if (!line) continue;
      d.setFontSize(9.5);
      const lines: string[] = d.splitTextToSize(safe(line[1]), 120);
      need(st, lines.length * 4.5 + 2, f, today);
      d.setFont("helvetica", "bold");
      text(st, line[0], 18, st.y);
      d.setFont("helvetica", "normal");
      d.text(lines, 75, st.y);
      st.y += lines.length * 4.5 + 1.5;
    }
    st.y += 5;
  }
  footer(st, f, today);
  d.save(`trainio-protokoll-${today}.pdf`);
}

function reportChart(spec: ReportSpec, ss: readonly Session[], kind: string, f: Format) {
  const cv = document.createElement("canvas");
  cv.width = 1000;
  cv.height = 460;
  const [l1, f1, l2, f2] = spec.chart;
  const pts = ss.map((s) => ({ x: s.day, y: f1(s) })).filter((p) => p.y > 0);
  const second = l2 && f2 ? ss.map((s) => ({ x: s.day, y: f2(s) })).filter((p) => p.y > 0) : [];
  const dayLabel = (v: number) =>
    f.day(isoDate(new Date(v * 864e5)), { day: "2-digit", month: "2-digit", year: "2-digit" });
  applyDefaults(false);
  const chart = new Chart(cv, {
    type: "line",
    data: {
      datasets: [
        {
          label: l1,
          data: pts,
          borderColor: "#0b8f48",
          backgroundColor: "rgba(11,143,72,.12)",
          fill: true,
          tension: 0.3,
          pointRadius: pts.length < 40 ? 3 : 0,
          borderWidth: 3,
        },
        ...(l2
          ? [
              {
                label: l2,
                data: second,
                borderColor: "#2a78d6",
                fill: false,
                tension: 0.3,
                pointRadius: 0,
                borderWidth: 2,
              },
            ]
          : []),
      ],
    },
    plugins: [
      {
        id: "bg",
        beforeDraw: (c) => {
          c.ctx.save();
          c.ctx.fillStyle = "#fff";
          c.ctx.fillRect(0, 0, c.width, c.height);
          c.ctx.restore();
        },
      },
    ],
    options: {
      responsive: false,
      animation: false,
      devicePixelRatio: 1,
      plugins: {
        legend: { labels: { color: "#333", font: { size: 16 } } },
        tooltip: { enabled: false },
      },
      scales: {
        x: {
          type: "linear",
          ticks: {
            color: "#555",
            font: { size: 14 },
            callback: (v) => dayLabel(Number(v)),
            maxTicksLimit: 8,
          },
          grid: { display: false },
        },
        y: {
          beginAtZero: kind !== "kg",
          ticks: {
            color: "#555",
            font: { size: 14 },
            callback: (v) => `${nf(Number(v), 0)}${spec.yUnit ? ` ${spec.yUnit}` : ""}`,
          },
          grid: { color: "#e5e5e5" },
        },
      },
    },
  });
  const image = cv.toDataURL("image/jpeg", 0.88);
  chart.destroy();
  return image;
}

function exerciseReportPdf(
  PDF: typeof jsPDF,
  model: Model,
  f: Format,
  exerciseId: string,
  from: number,
  today: string,
) {
  const report = exerciseReport(model, exerciseId, from);
  const ss = report.sessions;
  const first = ss[0];
  const last = ss.at(-1);
  const exercise = model.exerciseById.get(exerciseId);
  if (!first || !last || !exercise) throw new Error(t("pdf.noData"));
  const exName = exerciseName(t, exercise);
  const st: Sheet = { doc: new PDF({ unit: "mm", format: "a4" }), y: 20, page: 1 };
  const d = st.doc;
  d.setFont("helvetica", "bold");
  d.setFontSize(22);
  text(st, exName, 15, 22);
  d.setFont("helvetica", "normal");
  d.setFontSize(10);
  d.setTextColor(90);
  text(
    st,
    t("pdf.reportSub", {
      from: shortDate(f, first.date),
      to: shortDate(f, last.date),
      n: ss.length,
    }),
    15,
    29,
  );
  d.setTextColor(20);
  const spec = reportSpec(model, f, report.kind, ss, report.record, cardioOf(exercise), t);
  spec.boxes.forEach(([k, v], i) => {
    const x = 15 + i * 45.5;
    d.setFillColor(238, 241, 245);
    d.roundedRect(x, 35, 43, 18, 2, 2, "F");
    d.setFontSize(8);
    d.setTextColor(90);
    text(st, k, x + 3, 41);
    d.setFontSize(12);
    d.setTextColor(20);
    d.setFont("helvetica", "bold");
    text(st, v, x + 3, 49);
    d.setFont("helvetica", "normal");
  });
  d.addImage(reportChart(spec, ss, report.kind, f), "JPEG", 15, 60, 180, 83);
  st.y = 152;
  d.setFont("helvetica", "bold");
  d.setFontSize(9);
  const cols = [
    [15, t("pdf.date")],
    [42, spec.cols[0]],
    [140, spec.cols[1]],
    [165, spec.cols[2]],
    [195, spec.cols[3]],
  ] as const;
  for (const [i, [x, l]] of cols.entries())
    text(st, l, x, st.y, i >= 2 ? { align: i === 4 ? "right" : "left" } : undefined);
  d.setFont("helvetica", "normal");
  st.y += 5;
  for (const s of ss.toReversed()) {
    const [list, c3, c4, c5] = spec.row(s);
    const lines: string[] = d.splitTextToSize(safe(list), 94);
    need(st, lines.length * 4.2 + 1.5, f, today);
    text(st, shortDate(f, s.date), 15, st.y);
    d.text(lines, 42, st.y);
    text(st, c3, 140, st.y);
    text(st, c4, 165, st.y);
    text(st, c5, 195, st.y, { align: "right" });
    st.y += lines.length * 4.2 + 1.5;
  }
  footer(st, f, today);
  d.save(`trainio-${slug(exName)}-${today}.pdf`);
}

function PdfDialog({ dialog, today }: { dialog: Dialog<null>; today: string }) {
  const model = useModel();
  const f = useFormat();
  const ids = reportExercises(model, t);
  const [type, setType] = useState<"log" | "ex">("log");
  const [range, setRange] = useState<PdfRange>("all");
  const [ex, setEx] = useState(() => {
    const k = uiState.get().kraftEx;
    return ids.includes(k) ? k : (ids[0] ?? "");
  });
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const { jsPDF: PDF } = await import("jspdf");
      const from = rangeStart(range, dayNumber(today));
      const name =
        typeof model.settingsFields.displayName === "string"
          ? model.settingsFields.displayName
          : "";
      if (type === "log") workoutLog(PDF, model, f, from, today, name);
      else exerciseReportPdf(PDF, model, f, ex, from, today);
      toast(t("pdf.done"), "success");
      dialog.close();
    } catch (error) {
      toast(
        t("pdf.failed", { why: error instanceof Error ? error.message : t("pdf.offline") }),
        "error",
      );
      setBusy(false);
    }
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t("pdf.title")}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="c" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="go" disabled={busy} onClick={() => void go()}>
            {busy ? (
              t("pdf.making")
            ) : (
              <>
                <Icon name="download" />
                {` ${t("pdf.make")}`}
              </>
            )}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="field">
          <span>{t("pdf.kind")}</span>
          <div className="seg" id="pdfType">
            <button
              className={type === "log" ? "active" : ""}
              data-t="log"
              onClick={() => setType("log")}
            >
              {t("pdf.log")}
            </button>
            <button
              className={type === "ex" ? "active" : ""}
              data-t="ex"
              onClick={() => setType("ex")}
            >
              {t("pdf.report")}
            </button>
          </div>
        </div>
        <label className="field">
          <span>{t("pdf.range")}</span>
          <Dropdown
            className="select"
            value={range}
            options={pdfRanges}
            label={(r) => t(`pdf.range.${r}`)}
            onChange={setRange}
          />
        </label>
        <label className={`field ${type === "ex" ? "" : "hidden"}`} id="pdfExWrap">
          <span>{t("pdf.exercise")}</span>
          <Dropdown
            className="select"
            value={ex}
            options={ids}
            label={(id) => exerciseName(t, model.exerciseById.get(id)) || id}
            onChange={setEx}
          />
        </label>
      </div>
    </Modal>
  );
}

export const exportPdf = () =>
  void openDialog<null>((dialog) => <PdfDialog dialog={dialog} today={isoDate(new Date())} />);
