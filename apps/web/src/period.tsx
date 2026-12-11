import { dayNumber, isoDate } from "@trainio/core/dates";
import { settingsKey, type Model } from "@trainio/core/model";
import {
  periods,
  phaseColors,
  phasesOf,
  phaseTypes,
  startPeriod,
  type Phase,
  type PhaseType,
  type Range,
} from "@trainio/core/progress";
import { rateDefaults } from "@trainio/core/body";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, toUnit, type Unit } from "@trainio/core/units";
import { useState } from "react";
import { formatDay } from "./charts.tsx";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { saveSettings, uiState } from "./store.ts";
import { toast, withUndo } from "./toast.tsx";
import { t } from "./ui.tsx";

const typeName = (k: PhaseType) => t(`phase.${k}`);
const short = (day: number) =>
  formatDay(day, { day: "2-digit", month: "2-digit", year: "2-digit" });
const phaseDates = (p: Phase) =>
  p.to
    ? `${short(dayNumber(p.from))} – ${short(dayNumber(p.to))}`
    : t("period.since", { date: short(dayNumber(p.from)) });
const rangeText = (r: Range) => (r.all ? t("period.total") : `${short(r.from)} – ${short(r.to)}`);

/** What the period chip says. */
export function periodLabel(r: Range, period: string) {
  if (r.phase) return `${r.phase.name} · ${phaseDates(r.phase)}`;
  if (r.custom) return rangeText(r);
  return t(`period.${r.all ? "all" : (periods.find((p) => p === period) ?? "all")}`);
}

const setPeriod = (period: string, extra: { customFrom?: string; customTo?: string } = {}) =>
  uiState.set({ ...uiState.get(), period, ...extra });

/** The sheet with presets and phases; picks a period or opens an editor. */
export async function choosePeriod(model: Model, today: number, range: Range, period: string) {
  const phases = phasesOf(model.settingsFields);
  const current = range.all ? "all" : period;
  const key = await openDialog<string>(({ id, close }) => (
    <Modal dialog={id} title={t("period.choose")} size="sm">
      <div className="period-presets">
        {periods.map((k) => (
          <button
            key={k}
            data-k={k}
            aria-pressed={k === current}
            aria-label={
              k === "custom" && range.custom
                ? `${t("period.custom")}: ${rangeText(range)}`
                : t(`period.${k}`)
            }
            onClick={() => close(k)}
          >
            {t(`period.short.${k}`)}
          </button>
        ))}
      </div>
      <div className="period-phases">
        {phases.map((p) => {
          const k = `ph:${p.id}`;
          const on = k === current;
          return (
            <div className="period-ph" key={p.id} style={{ "--phase-color": phaseColors[p.type] }}>
              <button
                className="period-row"
                data-k={k}
                aria-pressed={on}
                aria-label={`${p.name}, ${phaseDates(p)}`}
                onClick={() => close(k)}
              >
                <i aria-hidden="true" />
                <span className="grow">{p.name}</span>
              </button>
              {on ? (
                <button
                  className="btn-icon"
                  data-k={`edit:${p.id}`}
                  aria-label={t("period.editPhase", { name: p.name })}
                  onClick={() => close(`edit:${p.id}`)}
                >
                  <Icon name="edit" />
                </button>
              ) : null}
            </div>
          );
        })}
        <button className="period-row period-add" data-k="new" onClick={() => close("new")}>
          <Icon name="plus" />
          <span className="grow">{t("period.newPhase")}</span>
        </button>
      </div>
    </Modal>
  ));
  if (!key) return;
  if (key === "new") return editPhase(model, today, null);
  if (key.startsWith("edit:")) return editPhase(model, today, key.slice(5));
  if (key === "custom") return customRange(today);
  setPeriod(key);
}

async function customRange(today: number) {
  const ui = uiState.get();
  const max = isoDate();
  const range = await openDialog<[string, string]>((dialog) => (
    <CustomRange
      dialog={dialog}
      from={ui.customFrom || isoDay(today - 60)}
      to={ui.customTo || isoDay(today)}
      max={max}
    />
  ));
  if (range) setPeriod("custom", { customFrom: range[0], customTo: range[1] });
}

const isoDay = (day: number) => new Date(day * 864e5).toISOString().slice(0, 10);
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

function CustomRange({
  dialog,
  from,
  to,
  max,
}: {
  dialog: Dialog<[string, string]>;
  from: string;
  to: string;
  max: string;
}) {
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  return (
    <Modal
      dialog={dialog.id}
      title={t("period.customTitle")}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="c" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button
            className="btn btn-primary"
            data-x="ok"
            onClick={() => {
              if (!isIso(a) || !isIso(b)) return toast(t("period.badDates"), "warn");
              dialog.close([a, b]);
            }}
          >
            {t("period.apply")}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field">
          <span>{t("period.from")}</span>
          <input
            className="input"
            type="date"
            id="cfFrom"
            value={a}
            max={max}
            onChange={(e) => setA(e.target.value)}
          />
        </label>
        <label className="field">
          <span>{t("period.to")}</span>
          <input
            className="input"
            type="date"
            id="cfTo"
            value={b}
            max={max}
            onChange={(e) => setB(e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}

/* ---------- Phases: a weekly weight goal, per phase or in general ---------- */

/** A weekly change in the input's unit: grams for kg, else lb. */
export const rateIn = (kg: number | null, unit: Unit) =>
  kg === null
    ? ""
    : unit === "kg"
      ? String(Math.round(kg * 1000))
      : String(Math.round(toUnit(kg, unit) * 100) / 100).replace(".", ",");
export const rateOut = (text: string, unit: Unit) => {
  const n = parseNumber(text.replaceAll(/[−–]/g, "-"));
  if (n === null) return null;
  return Math.round((unit === "kg" ? n / 1000 : fromUnit(n, unit)) * 1e4) / 1e4;
};

type PhaseForm = {
  type: PhaseType;
  name: string;
  from: string;
  to: string;
  min: string;
  max: string;
};

function PhaseEditor({
  dialog,
  model,
  old,
  today,
  keepPeriod,
}: {
  dialog: Dialog<null>;
  model: Model;
  old: Phase | null;
  today: number;
  keepPeriod: boolean;
}) {
  const unit = model.settings.unit;
  const [start] = useState<Phase>(
    () =>
      old ?? {
        id: newId().slice(0, 8),
        name: "",
        type: "bulk",
        from: isoDay(today - 30),
        to: "",
        rateMin: rateDefaults.bulk?.[0] ?? null,
        rateMax: rateDefaults.bulk?.[1] ?? null,
      },
  );
  const [form, setForm] = useState<PhaseForm>({
    type: start.type,
    name: start.name,
    from: start.from,
    to: start.to,
    min: rateIn(start.rateMin, unit),
    max: rateIn(start.rateMax, unit),
  });
  const suggested = rateDefaults[start.type];
  const year = new Date(today * 864e5).getUTCFullYear();
  const others = () =>
    (Array.isArray(model.settingsFields.phases) ? model.settingsFields.phases : []).filter(
      (p) => !(typeof p === "object" && p !== null && !Array.isArray(p) && p.id === start.id),
    );
  const pickType = (type: PhaseType) => {
    const prev = rateDefaults[form.type];
    const next = rateDefaults[type];
    const untouched =
      (!form.min && !form.max) ||
      (prev && form.min === rateIn(prev[0], unit) && form.max === rateIn(prev[1], unit));
    const plainName =
      !form.name.trim() || phaseTypes.some((k) => form.name.startsWith(typeName(k)));
    setForm({
      ...form,
      type,
      ...(untouched
        ? { min: next ? rateIn(next[0], unit) : "", max: next ? rateIn(next[1], unit) : "" }
        : {}),
      ...(plainName ? { name: `${typeName(type)} ${year}` } : {}),
    });
  };
  const save = () => {
    const name = form.name.trim() || `${typeName(form.type)} ${year}`;
    if (!isIso(form.from)) return toast(t("phase.needStart"), "warn");
    if (form.to && form.to < form.from) return toast(t("phase.endBeforeStart"), "warn");
    let rate: [number, number] | null = null;
    if (form.min.trim() || form.max.trim()) {
      const lo = rateOut(form.min, unit);
      const hi = rateOut(form.max, unit);
      if (lo === null || hi === null) return toast(t("phase.needBoth"), "warn");
      rate = lo <= hi ? [lo, hi] : [hi, lo];
    }
    const phase = {
      id: start.id,
      name,
      type: form.type,
      from: form.from,
      to: form.to,
      rateMin: rate ? rate[0] : null,
      rateMax: rate ? rate[1] : null,
    };
    void saveSettings({ phases: [...others(), phase] });
    if (!keepPeriod) setPeriod(`ph:${start.id}`);
    toast(old ? t("phase.saved") : t("phase.created", { name }), "success");
    dialog.close();
  };
  const remove = () => {
    const period = uiState.get().period;
    dialog.close();
    withUndo(
      t("phase.deleted", { name: start.name }),
      [settingsKey],
      () => {
        void saveSettings({ phases: others() });
        if (uiState.get().period === `ph:${start.id}`)
          setPeriod(
            startPeriod(
              model.settingsFields,
              phasesOf(model.settingsFields).filter((p) => p.id !== start.id),
            ),
          );
      },
      () => setPeriod(period),
    );
  };
  const unitLabel = unit === "kg" ? "g" : "lb";
  return (
    <Modal
      dialog={dialog.id}
      title={t(old ? "phase.edit" : "phase.new")}
      size="sm"
      info={t("phase.info")}
      foot={
        <>
          {old ? (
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
          <button className="btn btn-secondary" data-x="c" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="ok" onClick={save}>
            {t("phase.save")}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="seg" id="phType">
          {phaseTypes.map((k) => (
            <button
              key={k}
              data-t={k}
              className={form.type === k ? "active" : ""}
              onClick={() => pickType(k)}
            >
              {typeName(k)}
            </button>
          ))}
        </div>
        <label className="field">
          <span>{t("phase.name")}</span>
          <input
            className="input"
            id="phName"
            value={form.name}
            placeholder={t("phase.namePh")}
            autoComplete="off"
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>{t("phase.start")}</span>
            <input
              className="input"
              type="date"
              id="phFrom"
              value={form.from}
              onChange={(e) => setForm({ ...form, from: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{t("phase.end")}</span>
            <input
              className="input"
              type="date"
              id="phTo"
              value={form.to}
              onChange={(e) => setForm({ ...form, to: e.target.value })}
            />
          </label>
        </div>
        <div>
          <div className="bold small mb-8">{t("phase.rate")}</div>
          <div className="form-grid">
            <label className="field">
              <span>{t("phase.rateFrom", { unit: unitLabel })}</span>
              <input
                className="input"
                id="rtMin"
                value={form.min}
                placeholder={suggested ? rateIn(suggested[0], unit) : ""}
                autoComplete="off"
                enterKeyHint="next"
                onChange={(e) => setForm({ ...form, min: e.target.value })}
              />
            </label>
            <label className="field">
              <span>{t("phase.rateTo", { unit: unitLabel })}</span>
              <input
                className="input"
                id="rtMax"
                value={form.max}
                placeholder={suggested ? rateIn(suggested[1], unit) : ""}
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

/** Opens the phase editor; from the body tab saving keeps the period shown. */
export const editPhase = (model: Model, today: number, id: string | null, keepPeriod = false) =>
  openDialog<null>((dialog) => (
    <PhaseEditor
      dialog={dialog}
      model={model}
      today={today}
      keepPeriod={keepPeriod}
      old={id ? (phasesOf(model.settingsFields).find((p) => p.id === id) ?? null) : null}
    />
  ));
