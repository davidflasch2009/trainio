import {
  goalWeightOut,
  pickRateGoal,
  rateDefaults,
  rateForm,
  rateGoals,
  rateIn,
  rateRuleAt,
  rateState,
  rateText,
  savedRate,
  validBodyWeight,
  weeklyChanges,
  weightTrend,
  type RateGoal,
  weightEntry,
  bodyEntryLabel,
  bodyForm,
  savedBodyEntry,
  type BodyForm,
} from "@trainio/core/body";
import { dayNumber, dayOfNumber, isoDate, isoWeek, weekStartOf } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import type { Format } from "@trainio/core/format";
import { lastBodyWeight, type Model } from "@trainio/core/model";
import { phasesOf, type Range } from "@trainio/core/progress";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, toUnit, type Unit } from "@trainio/core/units";
import { useState, type ReactNode } from "react";
import { BodyWeightInput } from "./body-weight.tsx";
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
import { editPhase } from "./period.tsx";
import { rawDoc, saveSettings, store } from "./store.ts";
import { toast, withUndo } from "./toast.tsx";
import { language, Delta, EmptyState, InfoBtn, t } from "./ui.tsx";
import { inputWeight } from "./workout-actions.tsx";

type Props = { model: Model; f: Format; today: number; range: Range; full: boolean };

const mean = (list: readonly number[]) => list.reduce((s, v) => s + v, 0) / list.length;
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
const ddmm = { day: "2-digit", month: "2-digit" } as const;

const rangeText = (lo: number, hi: number, unit: Unit) =>
  t("body.rateRange", { lo: rateText(lo, unit, nf), hi: rateText(hi, unit, nf) });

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
  const { id, fields } = weightEntry(
    model.bodyEntries,
    (entry) => rawDoc("progress", entry),
    isoDate(),
    kg ?? 0,
    Date.now(),
    newId,
  );
  void store.put(fields, keyOf("progress", id));
  if (input) input.value = "";
  toast(t("body.weightSaved", { weight: formatWeight(kg ?? 0, unit) }), "success");
}

const formatWeight = (kg: number, unit: Unit) => `${nf(toUnit(kg, unit), 1)} ${unit}`;
const weightRange = (unit: Unit) =>
  t("body.between", { lo: nf(toUnit(20, unit), 0), hi: nf(toUnit(400, unit), 0), unit });

function RateGoalEditor({ dialog, model }: { dialog: Dialog<null>; model: Model }) {
  const unit = model.settings.unit;
  const [form, setForm] = useState(() => rateForm(model.settingsFields, unit, language));
  const { type, min, max } = form;
  const suggested = rateDefaults[type || "bulk"];
  const pick = (next: RateGoal | "") => setForm(pickRateGoal(form, next, unit, language));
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
              const saved = savedRate(form, unit);
              if ("problem" in saved) return toast(t(saved.problem), "warn");
              void saveSettings(saved);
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
                placeholder={suggested ? rateIn(suggested[0], unit, language) : ""}
                autoComplete="off"
                enterKeyHint="next"
                onChange={(e) => setForm({ ...form, min: e.target.value })}
              />
            </label>
            <label className="field">
              <span>{t("body.rateTo", { unit: unitLabel })}</span>
              <input
                className="input"
                id="rtMax"
                value={max}
                placeholder={suggested ? rateIn(suggested[1], unit, language) : ""}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(e) => setForm({ ...form, max: e.target.value })}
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
  if (v !== null) void saveSettings({ bwGoal: goalWeightOut(v, unit) });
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
  const today = isoDate();
  const [d, setD] = useState(() => bodyForm(entry, lastBodyWeight(model), unit, today, language));
  const set = (patch: Partial<BodyForm>) => setD({ ...d, ...patch });
  const save = () => {
    const id = entry?.id ?? newId();
    const raw = entry ? rawDoc("progress", entry.id) : undefined;
    const result = savedBodyEntry(d, unit, today, raw, entry?.createdAt || Date.now());
    if (result.problem === "weightRange")
      return toast(t("body.weightRange", { range: weightRange(unit) }), "warn");
    if (result.problem) return toast(t(`body.${result.problem}`), "warn");
    void store.put(result.fields, keyOf("progress", id));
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
  return (
    <Modal
      dialog={dialog.id}
      title={t(entry ? "body.editTitle" : "body.newTitle")}
      size="sm"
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
              value={d.date}
              max={today}
              onChange={(e) => set({ date: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{t("body.weightLabel", { unit })}</span>
            <BodyWeightInput
              id="bfW"
              settings={model.settings}
              last={lastBodyWeight(model, entry?.date)}
              value={d.weight}
              placeholder={t("body.weightPh")}
              onChange={(e) => set({ weight: e.target.value })}
            />
          </label>
        </div>
        <label className="field">
          <span>{t("body.notes")}</span>
          <textarea
            className="textarea"
            id="bfNotes"
            style={{ minHeight: 70 }}
            value={d.notes}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </label>
      </div>
    </Modal>
  );
}

const openBodyForm = (model: Model, entry: Entry | null) =>
  openDialog<null>((dialog) => <BodyForm dialog={dialog} model={model} entry={entry} />);

const signedTick = (v: number) => `${v > 0 ? "+" : ""}${nf(v, 1)}`;

/* ---------- The view ---------- */

export function Body({ model, f, today, range, full }: Props) {
  const { settings, settingsFields } = model;
  const unit = settings.unit;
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
  const state = changes.map((x, i) => rateState(x.d, rules[i] ?? null));
  const hits = state.filter((k) => k === "ok").length;
  const first = inRange[0];
  const last = inRange.at(-1);
  const min = inRange.length ? inRange.reduce((m, p) => (p.kg < m.kg ? p : m)) : null;
  const max = inRange.length ? inRange.reduce((m, p) => (p.kg > m.kg ? p : m)) : null;
  const signed = (d: number) =>
    `${d > 0.005 ? "+" : d < -0.005 ? "−" : "±"}${nf(Math.abs(u(d)), Math.abs(d) < 1 ? 2 : 1)} ${unit}`;
  const version = [range.from, range.to, all, entries, settingsFields];
  const [quick, setQuick] = useState<HTMLInputElement | null>(null);
  const lastChange = changes.at(-1);
  const tip = (v: number) => rateText(fromUnit(v, unit), unit, nf);
  const sub: ReactNode = [
    monthAgo ? t("body.vs4w") : "",
    perWeek === null ? "" : t("body.trend", { delta: signed(perWeek) }),
    goal
      ? `${t("body.goalIs", { weight: f.weight(goal) })}${latest ? ` · ${t("body.toGo", { weight: f.weight(Math.abs(goal - latest.kg)) })}` : ""}${eta ? ` · ${t("body.eta", { date: formatDay(eta, { day: "numeric", month: "short" }) })}` : ""}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <div className="card mt-12 bw-quick">
        <div className="row">
          <BodyWeightInput
            id="bwQuick"
            ref={setQuick}
            settings={settings}
            last={lastBodyWeight(model)}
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
      </div>
      <div className="section-head">
        <h2>{t("body.history")}</h2>
        <button
          className="btn btn-ghost btn-sm"
          data-act="bodyNew"
          onClick={() => void openBodyForm(model, null)}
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
            onClick={() => void openBodyForm(model, p)}
          >
            <span className="li-icon">
              <Icon name="scale" />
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
              <div className="li-sub">{bodyEntryLabel(f, p)}</div>
            </span>
            <Icon name="chevR" className="li-chev" />
          </button>
        )}
      />
    </>
  );
}
