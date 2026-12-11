import {
  generalRate,
  measures,
  rateDefaults,
  rateGoals,
  rateRuleAt,
  validBodyWeight,
  weeklyChanges,
  weightTrend,
  type Measure,
  type RateGoal,
} from "@trainio/core/body";
import { dayNumber, dayOfNumber, isoDate, isoWeek, weekStartOf } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { phasesOf, type Range } from "@trainio/core/progress";
import { feature } from "@trainio/core/settings";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, toUnit, type Unit } from "@trainio/core/units";
import { useState, type ReactNode } from "react";
import {
  alpha,
  barChart,
  barDS,
  chartColors,
  ChartCard,
  formatDay,
  lineDS,
  nf,
  timeLine,
} from "./charts.tsx";
import { Modal, openDialog, promptDialog, type Dialog } from "./dialogs.tsx";
import { MonthPages } from "./history.tsx";
import { Icon } from "./icons.tsx";
import { editPhase, rateIn, rateOut } from "./period.tsx";
import { rawDoc, saveSettings, store } from "./store.ts";
import { toast, withUndo } from "./toast.tsx";
import { Delta, Dropdown, EmptyState, InfoBtn, t } from "./ui.tsx";
import { inputWeight } from "./workout-actions.tsx";

type Props = { model: Model; f: Format; today: number; range: Range; full: boolean };

const mean = (list: readonly number[]) => list.reduce((s, v) => s + v, 0) / list.length;
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
const ddmm = { day: "2-digit", month: "2-digit" } as const;
const shortDate = { day: "2-digit", month: "2-digit", year: "2-digit" } as const;
const measureKey = (k: Measure) => `measure.${k}` as const;

/** "+150 g", "−0,25 lb". */
const rateText = (kg: number, unit: Unit) =>
  `${kg > 0.0005 ? "+" : kg < -0.0005 ? "−" : ""}${unit === "kg" ? `${nf(Math.abs(kg) * 1000, 0)} g` : `${nf(Math.abs(toUnit(kg, unit)), 2)} lb`}`;
const rangeText = (lo: number, hi: number, unit: Unit) =>
  t("body.rateRange", { lo: rateText(lo, unit), hi: rateText(hi, unit) });

function StatRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="ratio-row">
      <span className="grow">{label}</span>
      <b>{value}</b>
      {sub ? <span className="tiny dim">{sub}</span> : null}
    </div>
  );
}

/* ---------- Dialogs ---------- */

function quickSave(model: Model, input: HTMLInputElement | null) {
  const unit = model.settings.unit;
  const v = parseNumber(input?.value ?? "");
  const kg = v ? round(fromUnit(v, unit), 2) : null;
  if (!v) {
    toast(t("body.needWeight"), "warn");
    input?.focus();
    return;
  }
  if (!validBodyWeight(kg)) {
    toast(t("body.weightRange", { range: weightRange(unit) }), "warn");
    input?.focus();
    return;
  }
  const today = isoDate();
  const same = model.bodyEntries.filter((p) => p.date === today);
  const existing = same.find((p) => p.bodyWeightKg !== null) ?? same[0];
  if (existing)
    void store.put(
      { ...rawDoc("progress", existing.id), bodyWeightKg: kg },
      keyOf("progress", existing.id),
    );
  else
    void store.put(
      {
        date: today,
        bodyWeightKg: kg,
        bodyFatPct: null,
        measurements: null,
        photoUrl: null,
        photoId: null,
        notes: "",
        createdAt: Date.now(),
      },
      keyOf("progress", newId()),
    );
  if (input) input.value = "";
  toast(t("body.weightSaved", { weight: formatWeight(kg ?? 0, unit) }), "success");
}

const formatWeight = (kg: number, unit: Unit) => `${nf(toUnit(kg, unit), 1)} ${unit}`;
const weightRange = (unit: Unit) =>
  t("body.between", { lo: nf(toUnit(20, unit), 0), hi: nf(toUnit(400, unit), 0), unit });

function RateGoalEditor({ dialog, model }: { dialog: Dialog<null>; model: Model }) {
  const unit = model.settings.unit;
  const g = generalRate(model.settingsFields);
  const [type, setType] = useState<RateGoal | "">(g?.type ?? (g ? "maintain" : ""));
  const first = rateDefaults[type || "bulk"];
  const [min, setMin] = useState(
    g ? rateIn(g.lo, unit) : type && first ? rateIn(first[0], unit) : "",
  );
  const [max, setMax] = useState(
    g ? rateIn(g.hi, unit) : type && first ? rateIn(first[1], unit) : "",
  );
  const suggested = rateDefaults[type || "bulk"];
  const pick = (next: RateGoal | "") => {
    const prev = type ? rateDefaults[type] : null;
    const to = rateDefaults[next || "other"];
    const untouched =
      (!min && !max) || (prev && min === rateIn(prev[0], unit) && max === rateIn(prev[1], unit));
    if (untouched) {
      setMin(to ? rateIn(to[0], unit) : "");
      setMax(to ? rateIn(to[1], unit) : "");
    }
    setType(next);
  };
  const unitLabel = unit === "kg" ? "g" : "lb";
  return (
    <Modal
      dialog={dialog.id}
      title={t("body.rateTitle")}
      size="sm"
      info={t("body.rateInfo")}
      foot={
        <>
          <button className="btn btn-secondary" data-x="c" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button
            className="btn btn-primary"
            data-x="ok"
            onClick={() => {
              if (!type) void saveSettings({ bwRate: null });
              else {
                if (!min.trim() && !max.trim()) return toast(t("body.rateNeed"), "warn");
                const lo = rateOut(min, unit);
                const hi = rateOut(max, unit);
                if (lo === null || hi === null) return toast(t("phase.needBoth"), "warn");
                const [a, b] = lo <= hi ? [lo, hi] : [hi, lo];
                void saveSettings({ bwRate: { type, min: a, max: b } });
              }
              toast(t("body.rateSaved"), "success");
              dialog.close();
            }}
          >
            {t("phase.save")}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="seg" id="rtType">
          {rateGoals.map((k) => (
            <button
              key={k}
              data-t={k}
              className={type === k ? "active" : ""}
              onClick={() => pick(k)}
            >
              {t(`body.goal.${k}`)}
            </button>
          ))}
          <button data-t="" className={type ? "" : "active"} onClick={() => pick("")}>
            {t("body.noGoal")}
          </button>
        </div>
        <div id="rtBox" hidden={!type}>
          <div className="form-grid">
            <label className="field">
              <span>{t("body.rateFrom", { unit: unitLabel })}</span>
              <input
                className="input"
                id="rtMin"
                value={min}
                placeholder={suggested ? rateIn(suggested[0], unit) : ""}
                autoComplete="off"
                enterKeyHint="next"
                onChange={(e) => setMin(e.target.value)}
              />
            </label>
            <label className="field">
              <span>{t("body.rateTo", { unit: unitLabel })}</span>
              <input
                className="input"
                id="rtMax"
                value={max}
                placeholder={suggested ? rateIn(suggested[1], unit) : ""}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(e) => setMax(e.target.value)}
              />
            </label>
          </div>
        </div>
      </div>
    </Modal>
  );
}

const rateGoalEditor = (model: Model) =>
  openDialog<null>((dialog) => <RateGoalEditor dialog={dialog} model={model} />);

async function goalWeight(model: Model) {
  const unit = model.settings.unit;
  const cur = typeof model.settingsFields.bwGoal === "number" ? model.settingsFields.bwGoal : null;
  const v = await promptDialog({
    title: t("body.goalTitle"),
    label: t("body.goalLabel", { unit }),
    value: cur ? inputWeight(model.settings, cur) : "",
    inputMode: "decimal",
    okLabel: t("phase.save"),
  });
  if (v === null) return;
  const n = parseNumber(v);
  void saveSettings({ bwGoal: n && n > 20 ? round(fromUnit(n, unit), 2) : null });
}

/** Shrinks a photo to at most `max` px on its long side as JPEG. */
async function compressImage(file: File, max = 900, quality = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.addEventListener("load", () => resolve(i));
      i.addEventListener("error", () => reject(new Error(t("body.photoUnreadable"))));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.naturalWidth * scale);
    cv.height = Math.round(img.naturalHeight * scale);
    cv.getContext("2d")?.drawImage(img, 0, 0, cv.width, cv.height);
    const data = cv.toDataURL("image/jpeg", quality);
    return data.length > 850000 ? cv.toDataURL("image/jpeg", 0.5) : data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Entry = Model["bodyEntries"][number];

function BodyForm({
  dialog,
  model,
  entry,
}: {
  dialog: Dialog<null>;
  model: Model;
  entry: Entry | null;
}) {
  const unit = model.settings.unit;
  const on = (k: string) => feature(model.settingsFields, k);
  const today = isoDate();
  const lastWeight = model.bodyWeights.at(-1)?.kg ?? null;
  const [date, setDate] = useState(entry?.date ?? today);
  const [weight, setWeight] = useState(
    inputWeight(model.settings, entry ? entry.bodyWeightKg : lastWeight),
  );
  const [fat, setFat] = useState(
    entry?.bodyFatPct === null || !entry ? "" : String(entry.bodyFatPct).replace(".", ","),
  );
  const [sizes, setSizes] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      measures.map((k) => [
        k,
        entry?.measurements.get(k) ? String(entry.measurements.get(k)).replace(".", ",") : "",
      ]),
    ),
  );
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [photo, setPhoto] = useState<string | null>(null);
  const existing = entry?.photoId ? model.photos.find((p) => p.id === entry.photoId) : undefined;
  const save = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast(t("body.badDate"), "warn");
    if (date > today) return toast(t("body.futureDate"), "warn");
    const w = parseNumber(weight);
    const bf = parseNumber(fat);
    const meas: Record<string, number | null> = {};
    let any = false;
    let bad = false;
    for (const k of measures) {
      const text = sizes[k] ?? "";
      const v = text.trim() ? parseNumber(text) : null;
      if (v === null) {
        meas[k] = null;
        if (text.trim()) bad = true;
      } else if (v <= 0 || v > 300) {
        bad = true;
        meas[k] = null;
      } else {
        meas[k] = v;
        any = true;
      }
    }
    if (bad) return toast(t("body.measureRange"), "warn");
    if (w !== null && !validBodyWeight(round(fromUnit(w, unit), 2)))
      return toast(t("body.weightRange", { range: weightRange(unit) }), "warn");
    if (bf !== null && (bf < 0 || bf > 70)) return toast(t("body.fatRange"), "warn");
    if (w === null && bf === null && !any && !photo && !existing && !notes.trim())
      return toast(t("body.needValue"), "warn");
    const id = entry?.id ?? newId();
    let photoId = entry?.photoId ?? null;
    if (photo) {
      photoId ??= newId();
      void store.put(
        { date, data: photo, entryId: id, createdAt: Date.now() },
        keyOf("photos", photoId),
      );
    } else if (photoId && existing && existing.date !== date)
      void store.put({ ...rawDoc("photos", photoId), date }, keyOf("photos", photoId));
    void store.put(
      {
        date,
        bodyWeightKg: w === null ? null : round(fromUnit(w, unit), 2),
        bodyFatPct: bf,
        measurements: any ? meas : null,
        photoUrl: null,
        photoId,
        notes: notes.trim(),
        createdAt: entry?.createdAt || Date.now(),
      },
      keyOf("progress", id),
    );
    dialog.close();
    toast(t("body.saved"), "success");
  };
  const remove = () => {
    if (!entry) return;
    dialog.close();
    withUndo(
      t(entry.photoId ? "body.deletedPhoto" : "body.deleted", {
        date: formatDay(dayNumber(entry.date), { day: "numeric", month: "numeric" }),
      }),
      [keyOf("progress", entry.id), ...(entry.photoId ? [keyOf("photos", entry.photoId)] : [])],
      () => {
        void store.remove({ id: keyOf("progress", entry.id) });
        if (entry.photoId) void store.remove({ id: keyOf("photos", entry.photoId) });
      },
    );
  };
  const preview = photo ?? existing?.data ?? null;
  return (
    <Modal
      dialog={dialog.id}
      title={t(entry ? "body.editTitle" : "body.newTitle")}
      size={on("f_bodyFat") || on("f_measures") || on("f_photos") ? "lg" : "sm"}
      foot={
        <>
          {entry ? (
            <button
              className="btn btn-danger-ghost"
              data-x="del"
              style={{ flex: "0 0 auto" }}
              aria-label={t("menu.delete")}
              onClick={remove}
            >
              <Icon name="trash" />
            </button>
          ) : null}
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="save" onClick={save}>
            {t("phase.save")}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="form-grid">
          <label className="field">
            <span>{t("hr.date")}</span>
            <input
              className="input"
              type="date"
              id="bfDate"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{t("body.weightLabel", { unit })}</span>
            <input
              className="input"
              id="bfW"
              inputMode="decimal"
              value={weight}
              placeholder={t("body.weightPh")}
              onChange={(e) => setWeight(e.target.value)}
            />
          </label>
          <label className="field" hidden={!on("f_bodyFat")}>
            <span>{t("body.fatLabel")}</span>
            <input
              className="input"
              id="bfBf"
              inputMode="decimal"
              value={fat}
              placeholder={t("body.optional")}
              onChange={(e) => setFat(e.target.value)}
            />
          </label>
        </div>
        <div hidden={!on("f_measures")}>
          <div className="field-label mb-8">{t("body.measuresLabel")}</div>
          <div className="measure-grid">
            {measures.map((k) => (
              <label className="field" key={k}>
                <span>{t(measureKey(k))}</span>
                <input
                  className="input"
                  data-mk={k}
                  inputMode="decimal"
                  value={sizes[k] ?? ""}
                  onChange={(e) => setSizes({ ...sizes, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </div>
        <div className="field" hidden={!on("f_photos")}>
          <span>{t("body.photo")}</span>
          <div className="row">
            <img
              alt=""
              id="bfPrev"
              src={preview ?? undefined}
              style={{
                width: 64,
                height: 84,
                objectFit: "cover",
                borderRadius: 10,
                ...(preview ? {} : { display: "none" }),
              }}
            />
            <label className="btn btn-secondary">
              <Icon name="camera" />
              {` ${t(existing ? "body.photoReplace" : "body.photoPick")}`}
              <input
                type="file"
                accept="image/*"
                id="bfPhoto"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    setPhoto(await compressImage(file));
                  } catch (error) {
                    toast(error instanceof Error ? error.message : String(error), "error");
                  }
                }}
              />
            </label>
          </div>
        </div>
        <label className="field">
          <span>{t("body.notes")}</span>
          <textarea
            className="textarea"
            id="bfNotes"
            style={{ minHeight: 70 }}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}

const bodyForm = (model: Model, entry: Entry | null) =>
  openDialog<null>((dialog) => <BodyForm dialog={dialog} model={model} entry={entry} />);

const photoDate = (d: string) => formatDay(dayNumber(d), shortDate);
const signedTick = (v: number) => `${v > 0 ? "+" : ""}${nf(v, 1)}`;

function Compare({ dialog, model, id }: { dialog: Dialog<null>; model: Model; id: string }) {
  const photos = model.photos;
  const [pair, setPair] = useState(() => {
    let after = photos.find((p) => p.id === id) ?? photos.at(-1);
    let before = photos[0]?.id !== after?.id ? photos[0] : (photos[1] ?? photos[0]);
    if (before && after && before.date > after.date) [before, after] = [after, before];
    return { before: before?.id ?? "", after: after?.id ?? "" };
  });
  const [cut, setCut] = useState(50);
  const before = photos.find((p) => p.id === pair.before);
  const after = photos.find((p) => p.id === pair.after);
  if (!before || !after) return null;
  const days = Math.abs(Math.round(dayNumber(after.date) - dayNumber(before.date)));
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const rc = e.currentTarget.getBoundingClientRect();
    setCut(Math.min(100, Math.max(0, ((e.clientX - rc.left) / rc.width) * 100)));
  };
  return (
    <Modal dialog={dialog.id} title={t("body.compareTitle")} size="lg">
      <div className="form-grid mb-12">
        <label className="field">
          <span>{t("body.before")}</span>
          <Dropdown
            className="select"
            ariaLabel={t("body.before")}
            value={pair.before}
            options={photos.map((p) => p.id)}
            label={(k) => photoDate(photos.find((p) => p.id === k)?.date ?? "")}
            onChange={(k) => setPair({ ...pair, before: k })}
          />
        </label>
        <label className="field">
          <span>{t("body.after")}</span>
          <Dropdown
            className="select"
            ariaLabel={t("body.after")}
            value={pair.after}
            options={photos.map((p) => p.id)}
            label={(k) => photoDate(photos.find((p) => p.id === k)?.date ?? "")}
            onChange={(k) => setPair({ ...pair, after: k })}
          />
        </label>
      </div>
      <div
        className="compare"
        id="pcBox"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
        }}
      >
        <img src={after.data} alt={t("body.after")} />
        <img
          src={before.data}
          alt={t("body.before")}
          id="pcTop"
          style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }}
        />
        <span className="cmp-line" id="pcLine" style={{ left: `${cut}%` }} />
        <span className="cmp-tag" style={{ left: 10 }}>
          {photoDate(before.date)}
        </span>
        <span className="cmp-tag" style={{ right: 10 }}>
          {photoDate(after.date)}
        </span>
      </div>
      <input
        type="range"
        min="0"
        max="100"
        value={cut}
        id="pcRange"
        className="mt-12"
        style={{ width: "100%", accentColor: "var(--accent)", height: 32 }}
        aria-label={t("body.compareSlider")}
        onChange={(e) => setCut(Number(e.target.value))}
      />
      <p className="center dim small mt-8">{t("body.daysApart", { count: days })}</p>
    </Modal>
  );
}

const compare = (model: Model, id: string) =>
  openDialog<null>((dialog) => <Compare dialog={dialog} model={model} id={id} />);

/* ---------- The view ---------- */

export function Body({ model, f, today, range, full }: Props) {
  const { settings, settingsFields } = model;
  const unit = settings.unit;
  const on = (k: string) => feature(settingsFields, k);
  const c = chartColors();
  const all = model.bodyWeights;
  const inRange = all.filter((p) => p.day >= range.from && p.day <= range.to);
  const u = (kg: number) => toUnit(kg, unit);
  const avg7 = inRange.map((p) => ({
    x: p.day,
    y: u(mean(all.filter((q) => q.day <= p.day && q.day > p.day - 7).map((q) => q.kg))),
  }));
  const latest = all.at(-1) ?? null;
  const monthAgo = latest ? all.findLast((p) => p.day <= latest.day - 28) : undefined;
  const entries = model.bodyEntries;
  const fat = entries.filter(
    (p) =>
      p.bodyFatPct !== null &&
      p.bodyFatPct > 0 &&
      dayNumber(p.date) >= range.from &&
      dayNumber(p.date) <= range.to,
  );
  const lean = fat.flatMap((p) =>
    p.bodyWeightKg && p.bodyFatPct
      ? [{ x: dayNumber(p.date), y: u(p.bodyWeightKg * (1 - p.bodyFatPct / 100)) }]
      : [],
  );
  const latestMeasure = (k: Measure) =>
    entries.findLast((p) => (p.measurements.get(k) ?? 0) > 0)?.measurements.get(k) ?? null;
  const ratio = (a: Measure, b: Measure) => {
    const x = latestMeasure(a);
    const y = latestMeasure(b);
    return x && y ? x / y : null;
  };
  const shoulderWaist = ratio("shoulderCm", "waistCm");
  const waistHip = ratio("waistCm", "hipCm");
  const armThigh = ratio("armCm", "thighCm");
  const sizeSeries = measures
    .map((k, i) => ({
      k,
      color: c.series[i] ?? c.accent,
      data: entries
        .filter(
          (p) =>
            (p.measurements.get(k) ?? 0) > 0 &&
            dayNumber(p.date) >= range.from &&
            dayNumber(p.date) <= range.to,
        )
        .map((p) => ({ x: dayNumber(p.date), y: p.measurements.get(k) ?? 0 })),
    }))
    .filter((s) => s.data.length);
  const goal =
    typeof settingsFields.bwGoal === "number" && settingsFields.bwGoal > 0
      ? settingsFields.bwGoal
      : null;
  const { perWeek, eta } = weightTrend(inRange, goal, latest, today);
  const start = settings.weekStart;
  const changes = weeklyChanges(all, start, range.from, range.to);
  const phases = phasesOf(settingsFields);
  const rule = (w: number) => rateRuleAt(w, phases, settingsFields, dayNumber);
  const rate = rule(weekStartOf(range.to, start));
  const rules = changes.map((x) => rule(x.w));
  const rateName = rate?.phase?.name || (rate?.type ? t(`body.goal.${rate.type}`) : t("hr.goal"));
  const rateLabel = rate ? `${rateName}: ${rangeText(rate.lo, rate.hi, unit)}` : t("body.setRate");
  const hits = changes.filter((x, i) => {
    const r = rules[i];
    return r && x.d >= r.lo - 1e-6 && x.d <= r.hi + 1e-6;
  }).length;
  const first = inRange[0];
  const last = inRange.at(-1);
  const min = inRange.length ? inRange.reduce((m, p) => (p.kg < m.kg ? p : m)) : null;
  const max = inRange.length ? inRange.reduce((m, p) => (p.kg > m.kg ? p : m)) : null;
  const signed = (d: number) =>
    `${d > 0.005 ? "+" : d < -0.005 ? "−" : "±"}${nf(Math.abs(u(d)), Math.abs(d) < 1 ? 2 : 1)} ${unit}`;
  const version = [range.from, range.to, all, entries, settingsFields];
  const [quick, setQuick] = useState<HTMLInputElement | null>(null);
  const lastChange = changes.at(-1);
  const tip = (v: number) => rateText(fromUnit(v, unit), unit);
  const sub: ReactNode = [
    monthAgo ? t("body.vs4w") : "",
    perWeek === null ? "" : t("body.trend", { delta: signed(perWeek) }),
    goal
      ? `${t("body.goalIs", { weight: f.weight(goal) })}${latest ? ` · ${t("body.toGo", { weight: f.weight(Math.abs(goal - latest.kg)) })}` : ""}${eta ? ` · ${t("body.eta", { date: formatDay(eta, { day: "numeric", month: "short" }) })}` : ""}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const photos = model.photos;
  const label = (p: Entry) =>
    [
      p.bodyWeightKg ? f.weight(p.bodyWeightKg) : "",
      on("f_bodyFat") && p.bodyFatPct ? t("body.fatShort", { pct: nf(p.bodyFatPct, 1) }) : "",
      on("f_measures") && p.measurements.size
        ? t("body.sizes", { n: measures.filter((k) => p.measurements.get(k)).length })
        : "",
      p.notes,
    ]
      .filter(Boolean)
      .join(" · ") || "–";
  return (
    <>
      <div className="card mt-12 bw-quick">
        <div className="row">
          <input
            className="input"
            id="bwQuick"
            ref={setQuick}
            inputMode="decimal"
            placeholder={latest ? inputWeight(settings, latest.kg) : t("body.weightPh")}
            aria-label={t("body.todayAria", { unit })}
            enterKeyHint="done"
            onKeyDown={(e) => {
              if (e.key === "Enter") quickSave(model, quick);
            }}
          />
          <span className="dim">{unit}</span>
          <button
            className="btn btn-primary"
            data-act="bwQuickSave"
            onClick={() => quickSave(model, quick)}
          >
            <Icon name="check" />
            {` ${t("phase.save")}`}
          </button>
        </div>
      </div>
      <div className="charts-grid">
        <ChartCard
          id="b1"
          wide
          title={t("body.weight")}
          info={t("body.weightInfo")}
          big={latest ? f.weight(latest.kg) : "–"}
          delta={
            latest && monthAgo ? (
              <Delta
                current={latest.kg}
                previous={monthAgo.kg}
                f={f}
                neutral
                text={(d) => `${d > 0 ? "+" : ""}${f.weight(d)}`}
              />
            ) : null
          }
          sub={sub}
          top={
            <div className="row mt-8">
              <button
                className="chip sm"
                data-act="bwGoalSet"
                onClick={() => void goalWeight(model)}
              >
                <Icon name="target" />
                {` ${goal ? t("body.goalChip", { weight: f.weight(goal) }) : t("body.setGoal")}`}
              </button>
            </div>
          }
          version={version}
          full={full}
          draw={() => {
            if (!inRange.length) return null;
            const ys = [...inRange.map((p) => u(p.kg)), ...(goal ? [u(goal)] : [])];
            return timeLine(
              [
                Object.assign(
                  lineDS(
                    t("body.measured"),
                    inRange.map((p) => ({ x: p.day, y: u(p.kg) })),
                    c.faint,
                  ),
                  {
                    fill: false,
                    borderWidth: 1,
                    tension: 0,
                    pointRadius: inRange.length <= 90 ? 2.5 : 0,
                    pointBackgroundColor: c.faint,
                  },
                ),
                Object.assign(lineDS(t("hr.avg7Label"), avg7, c.accent), {
                  fill: false,
                  borderWidth: 2.5,
                  pointRadius: 0,
                }),
              ],
              {
                legend: true,
                tooltipFmt: (v) => `${nf(v, 1)} ${unit}`,
                ...(goal
                  ? {
                      thresholds: {
                        axis: "y" as const,
                        lines: [{ value: u(goal), label: t("hr.goal"), color: c.dim }],
                      },
                    }
                  : {}),
                yMin: Math.floor(Math.min(...ys) - 0.5),
                yMax: Math.ceil(Math.max(...ys) + 0.5),
              },
            );
          }}
        />
        <ChartCard
          id="b5"
          wide
          title={t("body.perWeek")}
          info={t(rate || rules.some(Boolean) ? "body.perWeekInfoGoal" : "body.perWeekInfo")}
          top={
            <div className="row wrap mt-8">
              <button
                className="chip sm"
                data-act={rate?.phase ? "phaseEdit" : "bwRateSet"}
                onClick={() =>
                  void (rate?.phase
                    ? editPhase(model, today, rate.phase.id, true)
                    : rateGoalEditor(model))
                }
              >
                <Icon name="target" />
                {` ${rateLabel}`}
              </button>
              {rate?.phase ? (
                <button
                  className="chip sm"
                  data-act="bwRateSet"
                  onClick={() => void rateGoalEditor(model)}
                >
                  {t("body.generalRate")}
                </button>
              ) : null}
            </div>
          }
          big={lastChange ? signed(lastChange.d) : "–"}
          small={lastChange ? t("body.lastWeek") : t("body.needWeeks")}
          sub={
            rules.some(Boolean) ? t("body.hits", { hits, total: rules.filter(Boolean).length }) : ""
          }
          version={version}
          full={full}
          draw={() => {
            if (!changes.length) return null;
            const labels = changes.map((x) => t("pg.cw", { n: isoWeek(x.w).week }));
            const vals = changes.map((x) => round(u(x.d), 3));
            const running = changes.findIndex((x) => x.w === weekStartOf(today, start));
            if (!rules.some(Boolean))
              return barChart(
                labels,
                [
                  barDS(
                    t("body.loss"),
                    vals.map((v) => (v < 0 ? v : null)),
                    c.series[0] ?? c.accent,
                  ),
                  barDS(
                    t("body.gain"),
                    vals.map((v) => (v > 0 ? v : null)),
                    c.series[1] ?? c.accent,
                  ),
                ],
                { stacked: true, legend: true, running, tooltipFmt: tip, yFmt: signedTick },
              );
            const state = changes.map((x, i) => {
              const r = rules[i];
              return !r ? "none" : x.d < r.lo - 1e-6 ? "low" : x.d > r.hi + 1e-6 ? "high" : "ok";
            });
            const pick = (k: string) => vals.map((v, i) => (state[i] === k ? v : null));
            return barChart(
              labels,
              [
                barDS(t("body.inRange"), pick("ok"), c.success),
                barDS(
                  t("body.outside"),
                  vals.map((v, i) => (state[i] === "low" || state[i] === "high" ? v : null)),
                  c.warning,
                ),
                ...(state.includes("none") ? [barDS(t("body.noRate"), pick("none"), c.faint)] : []),
              ],
              {
                stacked: true,
                legend: true,
                running,
                tooltipFmt: tip,
                yFmt: signedTick,
                ranges: {
                  list: rules.map((r) => (r ? [u(r.lo), u(r.hi)] : null)),
                  color: alpha(c.success, 0.13),
                  edge: alpha(c.success, 0.45),
                },
                footer: (i) => {
                  const r = rules[i];
                  if (!r) return t("body.noRateWeek");
                  const where =
                    state[i] === "ok"
                      ? t("body.whereIn")
                      : state[i] === "high"
                        ? t("body.whereAbove")
                        : t("body.whereBelow");
                  return `${t("body.goalFooter", { range: rangeText(r.lo, r.hi, unit) })}${r.phase ? ` (${r.phase.name})` : ""} · ${where}`;
                },
              },
            );
          }}
        />
        <div className="chart-card">
          <div className="cc-head">
            <span className="cc-title">
              <Icon name="scale" className="cc-ic" />
              {` ${t("body.inPeriod")}`}
            </span>
            <InfoBtn text={t("body.inPeriodInfo")} />
          </div>
          {first && last && min && max ? (
            <>
              <StatRow
                label={t("body.start")}
                value={f.weight(first.kg)}
                sub={formatDay(first.day, ddmm)}
              />
              <StatRow
                label={t("body.current")}
                value={f.weight(last.kg)}
                sub={formatDay(last.day, ddmm)}
              />
              <StatRow label={t("body.change")} value={signed(last.kg - first.kg)} />
              <StatRow
                label={t("body.lowest")}
                value={f.weight(min.kg)}
                sub={formatDay(min.day, ddmm)}
              />
              <StatRow
                label={t("body.highest")}
                value={f.weight(max.kg)}
                sub={formatDay(max.day, ddmm)}
              />
              <StatRow label={t("body.entries")} value={f.number(inRange.length, 0)} />
            </>
          ) : (
            <p className="dim small mt-8">{t("body.noneInPeriod")}</p>
          )}
        </div>
        {on("f_bodyFat") ? (
          <>
            <ChartCard
              id="b2"
              title={t("body.fat")}
              info={t("body.fatInfo")}
              big={fat.length ? `${nf(fat.at(-1)?.bodyFatPct ?? 0, 1)} %` : "–"}
              version={version}
              full={full}
              draw={() =>
                fat.length
                  ? timeLine(
                      [
                        lineDS(
                          t("body.fatLegend"),
                          fat.map((p) => ({ x: dayNumber(p.date), y: p.bodyFatPct ?? 0 })),
                          c.accent,
                        ),
                      ],
                      {
                        tooltipFmt: (v) => `${nf(v, 1)} %`,
                        ySuffix: " %",
                      },
                    )
                  : null
              }
            />
            <ChartCard
              id="b3"
              title={t("body.lean")}
              info={t("body.leanInfo")}
              big={lean.length ? f.weight(fromUnit(lean.at(-1)?.y ?? 0, unit)) : "–"}
              version={version}
              full={full}
              draw={() =>
                lean.length
                  ? timeLine([lineDS(t("body.lean"), lean, c.accent)], {
                      tooltipFmt: (v) => f.weight(fromUnit(v, unit)),
                    })
                  : null
              }
            />
          </>
        ) : null}
        {on("f_measures") ? (
          <>
            <ChartCard
              id="b4"
              wide
              title={t("body.sizesTitle")}
              info={t("body.sizesInfo")}
              size="lg"
              sub={t("body.sizesSub")}
              version={version}
              full={full}
              draw={() =>
                sizeSeries.length
                  ? timeLine(
                      sizeSeries.map((s) => {
                        const base = s.data[0]?.y ?? 0;
                        return Object.assign(
                          lineDS(
                            t(measureKey(s.k)),
                            s.data.map((p) => ({
                              x: p.x,
                              y: round(p.y - base, 1),
                              label: `${nf(p.y, 1)} cm (${p.y - base >= 0 ? "+" : "−"}${nf(Math.abs(p.y - base), 1)})`,
                            })),
                            s.color,
                          ),
                          { fill: false, pointRadius: s.data.length <= 30 ? 3 : 0 },
                        );
                      }),
                      {
                        legend: true,
                        tooltipFmt: (v) => `${nf(v, 1)} cm`,
                        yFmt: (v) => `${v > 0 ? "+" : ""}${nf(v, 1)}`,
                        thresholds: { axis: "y", lines: [{ value: 0, label: "", color: c.faint }] },
                      },
                    )
                  : null
              }
            />
            <div className="chart-card">
              <div className="cc-head">
                <span className="cc-title">{t("body.ratios")}</span>
                <InfoBtn text={t("body.ratiosInfo")} />
              </div>
              <div className="ratio-row">
                <span className="grow">{t("body.shoulderWaist")}</span>
                <b>{shoulderWaist ? nf(shoulderWaist, 2) : "–"}</b>
                <span className="tiny dim" />
              </div>
              <div className="ratio-row">
                <span className="grow">{t("body.waistHip")}</span>
                <b>{waistHip ? nf(waistHip, 2) : "–"}</b>
                <span className="tiny dim">
                  {waistHip
                    ? waistHip < (settingsFields.sex === "f" ? 0.85 : 0.9)
                      ? t("body.healthy")
                      : t("body.raised")
                    : ""}
                </span>
              </div>
              <div className="ratio-row">
                <span className="grow">{t("body.armThigh")}</span>
                <b>{armThigh ? nf(armThigh, 2) : "–"}</b>
                <span className="tiny dim" />
              </div>
            </div>
          </>
        ) : null}
        {on("f_photos") ? (
          <div className="chart-card">
            <div className="cc-head">
              <span className="cc-title">{t("body.photos")}</span>
              <InfoBtn text={t("body.photosInfo")} />
            </div>
            {photos.length ? (
              <div className="photo-strip mt-8">
                {photos.map((p) => (
                  <button
                    key={p.id}
                    data-act="photoCompare"
                    data-id={p.id}
                    onClick={() => void compare(model, p.id)}
                  >
                    <img
                      src={p.data}
                      alt={t("body.photoOf", { date: formatDay(dayNumber(p.date), shortDate) })}
                      loading="lazy"
                    />
                    {formatDay(dayNumber(p.date), shortDate)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="dim small mt-8">{t("body.noPhotos")}</p>
            )}
          </div>
        ) : null}
      </div>
      <div className="section-head">
        <h2>{t("body.history")}</h2>
        <button
          className="btn btn-ghost btn-sm"
          data-act="bodyNew"
          onClick={() => void bodyForm(model, null)}
        >
          <Icon name="plus" />
          {t("body.entry")}
        </button>
      </div>
      <MonthPages
        id="bodyHistory"
        rows={entries.toReversed()}
        now={new Date(`${dayOfNumber(today)}T00:00`)}
        full={full}
        count={(n) => t("body.count", { count: n })}
        emptyMonth={t("body.emptyMonth")}
        listClass="list"
        listAttr="data-body-history-month"
        act="bodyHistMore"
        empty={
          <div className="card">
            <EmptyState icon="scale" title={t("body.emptyTitle")} text={t("body.emptyText")} />
          </div>
        }
        renderItem={(p) => (
          <button
            key={p.id}
            className="list-item"
            data-act="bodyEdit"
            data-id={p.id}
            onClick={() => void bodyForm(model, p)}
          >
            <span className="li-icon">
              <Icon name={p.photoId && on("f_photos") ? "camera" : "scale"} />
            </span>
            <span className="li-main">
              <span className="li-title">
                {formatDay(dayNumber(p.date), {
                  weekday: "short",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
              </span>
              <div className="li-sub">{label(p)}</div>
            </span>
            <Icon name="chevR" className="li-chev" />
          </button>
        )}
      />
    </>
  );
}
