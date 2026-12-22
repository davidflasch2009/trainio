import { entryName } from "@trainio/core/i18n";
import { plateWeight, setValue, type DraftEntry } from "@trainio/core/draft";
import type { Model } from "@trainio/core/model";
import { contrast } from "@trainio/core/look";
import { allPlates, plateColor, platesFor } from "@trainio/core/plates";
import { decimalText, fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import { useState, useSyncExternalStore } from "react";
import { nf } from "./charts.tsx";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { vibrate } from "./feedback.ts";
import { Icon } from "./icons.tsx";
import { saveSettings, useModel, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { language, t } from "./ui.tsx";
import { contextOf } from "./workout-context.ts";

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;
const comma = (value: number) => decimalText(value, language);
const sourceLabel = { last: "pl.fromLast", goal: "pl.fromGoal", prev: "pl.fromPrev" } as const;

function setLabel(en: DraftEntry, si: number, drop = true) {
  const s = en.sets[si];
  if (!s || s.warmup) return t("pl.warmup");
  const n = en.sets.slice(0, si + 1).filter((x) => !x.warmup).length;
  return t(drop && s.kind === "drop" ? "pl.setDrop" : "pl.set", { n });
}

/** The weight a set's field shows, in the user's unit, and where it comes from. */
function loaded(model: Model, entry: number, set: number) {
  const draft = workoutDraft.get();
  if (!draft) return null;
  const w = plateWeight(draft, contextOf(model), entry, set);
  return w.kg === null
    ? { total: null, from: w.from }
    : { total: round(toUnit(w.kg, model.settings.unit), 2), from: w.from };
}

function Plates({
  dialog,
  kg,
  at: start,
}: {
  dialog: Dialog<null>;
  kg: number | null;
  at: { entry: number; set: number } | null;
}) {
  const model = useModel();
  const { settings } = model;
  const unit = settings.unit;
  const draft = useSyncExternalStore(workoutDraft.subscribe, workoutDraft.get);
  const [at, setAt] = useState(start);
  const [state, setState] = useState(() => {
    const first = at ? loaded(model, at.entry, at.set) : null;
    const total = first?.total ?? (kg ? round(toUnit(kg, unit), 2) : unit === "lb" ? 135 : 60);
    return {
      total,
      bar: round(toUnit(settings.barKg, unit), 1),
      from: first?.from ?? null,
      fromTotal: first?.total ?? null,
    };
  });
  const [typing, setTyping] = useState<string | null>(null);
  const { total, bar } = state;
  const plates = [...(unit === "lb" ? settings.platesLb : settings.platesKg)].sort((a, b) => b - a);
  const { out, rest } = platesFor(total, bar, plates);
  const biggest = Math.max(...plates, 1);
  const counts = new Map<number, number>();
  for (const p of out) counts.set(p, (counts.get(p) ?? 0) + 1);
  const en = at ? draft?.entries[at.entry] : undefined;
  const set = at && en ? en.sets[at.set] : undefined;
  const bars = [...new Set([...(unit === "lb" ? [45, 35, 25] : [20, 15, 10]), bar])]
    .filter((v) => v > 0)
    .sort((a, b) => b - a);
  const tap = (change: () => void) => {
    vibrate(settings, 6);
    change();
  };
  const goTo = (d: 1 | -1) => {
    if (!at || !en) return;
    const next = { entry: at.entry, set: Math.min(en.sets.length - 1, Math.max(0, at.set + d)) };
    const w = loaded(model, next.entry, next.set);
    setAt(next);
    setState((s) => ({
      ...s,
      total: w?.total ?? s.total,
      from: w?.from ?? null,
      fromTotal: w?.total ?? null,
    }));
  };
  const apply = () => {
    const live = workoutDraft.get();
    if (!live || !at) return;
    workoutDraft.set(setValue(live, at.entry, at.set, "weightKg", round(fromUnit(total, unit), 3)));
    setState((s) => ({ ...s, from: null }));
  };
  const from =
    state.from &&
    state.from !== "set" &&
    state.fromTotal !== null &&
    Math.abs(total - state.fromTotal) < 1e-6
      ? state.from
      : null;
  const label = en && at ? setLabel(en, at.set, false) : "";
  return (
    <Modal dialog={dialog.id} title={t("pl.title")} size="sm">
      {en && at && set ? (
        <div className="pl-ctx">
          <button
            className="btn-icon"
            data-pn="-1"
            disabled={at.set <= 0}
            aria-label={t("pl.prevSet")}
            onClick={() => tap(() => goTo(-1))}
          >
            <Icon name="chevL" />
          </button>
          <div className="grow center" style={{ minWidth: 0 }}>
            <div className="bold ellipsis">{entryName(t, en)}</div>
            <div className="tiny dim">
              {`${t("pl.of", { label: setLabel(en, at.set), count: en.sets.length })}${set.done ? ` · ${t("pl.doneTag")}` : ""}${from ? ` · ${t(sourceLabel[from])}` : ""}`}
            </div>
          </div>
          <button
            className="btn-icon"
            data-pn="1"
            disabled={at.set >= en.sets.length - 1}
            aria-label={t("pl.nextSet")}
            onClick={() => tap(() => goTo(1))}
          >
            <Icon name="chevR" />
          </button>
        </div>
      ) : null}
      <div className="pl-target">
        <button
          className="btn-icon pl-step"
          data-pd="-1"
          aria-label={t("pl.less")}
          onClick={() =>
            tap(() =>
              setState((s) => ({
                ...s,
                total: Math.max(0, round(s.total - settings.weightSteps * 2, 2)),
              })),
            )
          }
        >
          <Icon name="minus" />
        </button>
        <div className="grow center">
          <input
            className="pl-input"
            id="plT"
            inputMode="decimal"
            value={typing ?? comma(total)}
            aria-label={t("pl.target")}
            onFocus={() => setTyping(comma(total))}
            onChange={(event) => setTyping(event.target.value)}
            onBlur={(event) => {
              const v = parseNumber(event.target.value) ?? 0;
              setState((s) => ({ ...s, total: Math.max(0, v) }));
              setTyping(null);
            }}
          />
          <div className="tiny dim">{t("pl.total", { unit })}</div>
        </div>
        <button
          className="btn-icon pl-step"
          data-pd="1"
          aria-label={t("pl.more")}
          onClick={() =>
            tap(() =>
              setState((s) => ({
                ...s,
                total: Math.max(0, round(s.total + settings.weightSteps * 2, 2)),
              })),
            )
          }
        >
          <Icon name="plus" />
        </button>
      </div>
      <div className="plates-vis" aria-hidden="true">
        <span className="bar-end" />
        <span className="sleeve" />
        {out.map((p, i) => (
          <span
            // Plates repeat; their position is their identity.
            // oxlint-disable-next-line react/no-array-index-key
            key={i}
            className="plate"
            style={{
              height: `${46 + (p / biggest) * 84}px`,
              width: `${p >= 10 ? 18 : 13}px`,
              background: plateColor(p),
            }}
          >
            <em className={contrast("#ffffff", plateColor(p)) < 2 ? "dark" : ""}>{nf(p, 2)}</em>
          </span>
        ))}
        <span className="sleeve" style={{ width: "26px", height: "12px", opacity: 0.6 }} />
      </div>
      <div className="center">
        {total < bar ? (
          <p className="warn-text">{t("pl.lighter")}</p>
        ) : out.length ? (
          <>
            <p className="dim small">{t("pl.perSide")}</p>
            <div className="pl-counts">
              {[...counts].map(([p, n]) => (
                <span key={p} className="pl-chip" style={{ "--pc": plateColor(p) }}>
                  <i />
                  <b>{`${n}×`}</b>
                  {` ${nf(p, 2)}`}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="dim">{t("pl.barOnly")}</p>
        )}
        {rest > 0.001 ? (
          <p className="warn-text small mt-8">
            {`${t("pl.inexact")} `}
            <b>{`${nf(round(total - rest, 2), 2)} ${unit}`}</b>
          </p>
        ) : null}
      </div>
      {set ? (
        set.weightKg !== null && Math.abs(toUnit(set.weightKg, unit) - total) < 1e-6 ? (
          <p className="center tiny dim mt-12">
            <Icon name="check" size={14} />
            {` ${t("pl.entered", { label, weight: nf(total, 2), unit })}`}
          </p>
        ) : (
          <button
            className="btn btn-primary btn-block mt-12"
            data-plapply
            onClick={() => tap(apply)}
          >
            <Icon name="check" />
            {` ${t("pl.apply", { weight: nf(total, 2), unit, label })}`}
          </button>
        )
      ) : null}
      <h4 className="mt-16 mb-8">{t("pl.bar")}</h4>
      <div className="chips wrap">
        {bars.map((v) => (
          <button
            key={v}
            className={`chip sm ${bar === v ? "active" : ""}`}
            data-plb={v}
            onClick={() => tap(() => setState((s) => ({ ...s, bar: v })))}
          >
            {`${nf(v, 1)} ${unit}`}
          </button>
        ))}
        <button
          className={`chip sm ${bar === 0 ? "active" : ""}`}
          data-plb="0"
          onClick={() => tap(() => setState((s) => ({ ...s, bar: 0 })))}
        >
          {t("pl.none")}
        </button>
      </div>
      <button
        className="btn btn-ghost btn-sm mt-12"
        data-act="openPlatesCfg"
        onClick={openPlatesConfig}
      >
        <Icon name="sliders" />
        {` ${t("pl.adjust")}`}
      </button>
    </Modal>
  );
}

/** The plate calculator; with `at` it works on that set of the running workout. */
export const openPlates = (kg: number | null, at: { entry: number; set: number } | null = null) =>
  openDialog<null>((dialog) => <Plates dialog={dialog} kg={kg} at={at} />);

function PlatesConfig({ dialog }: { dialog: Dialog<null> }) {
  const { settings } = useModel();
  const lb = settings.unit === "lb";
  const [picked, setPicked] = useState(() => new Set(lb ? settings.platesLb : settings.platesKg));
  const [bar, setBar] = useState(() => round(toUnit(settings.barKg, settings.unit), 1));
  const [typing, setTyping] = useState<string | null>(null);
  const save = () => {
    if (!picked.size) return toast(t("pc.pickOne"), "warn");
    void saveSettings({
      [lb ? "platesLb" : "platesKg"]: [...picked].sort((a, b) => b - a),
      barKg: round(fromUnit(bar, settings.unit), 3),
    });
    toast(t("pc.saved"), "success");
    dialog.close();
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t("pc.title")}
      info={t("pc.info")}
      size="sm"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="ok" onClick={save}>
            <Icon name="check" />
            {` ${t("wo.save")}`}
          </button>
        </>
      }
    >
      <h4 className="mb-8">{t("pc.available", { unit: settings.unit })}</h4>
      <div className="plate-pick">
        {allPlates[settings.unit].map((v) => (
          <button
            key={v}
            className={`pp ${picked.has(v) ? "on" : ""}`}
            data-pv={v}
            style={{ "--pc": plateColor(v) }}
            onClick={() =>
              setPicked((s) => {
                const next = new Set(s);
                if (!next.delete(v)) next.add(v);
                return next;
              })
            }
          >
            <i />
            {nf(v, 2)}
          </button>
        ))}
      </div>
      <h4 className="mt-24 mb-8">{t("pc.defaultBar")}</h4>
      <div className="chips wrap">
        {(lb ? [45, 35, 25, 15] : [20, 15, 10, 7]).map((v) => (
          <button
            key={v}
            className={`chip ${bar === v ? "active" : ""}`}
            data-bar={v}
            onClick={() => setBar(v)}
          >
            {`${v} ${settings.unit}`}
          </button>
        ))}
        <button
          className={`chip ${bar === 0 ? "active" : ""}`}
          data-bar="0"
          onClick={() => setBar(0)}
        >
          {t("pl.none")}
        </button>
      </div>
      <label className="field mt-12">
        <span>{t("pc.ownBar")}</span>
        <input
          className="input num-input"
          id="pcBar"
          inputMode="decimal"
          value={typing ?? comma(bar)}
          onFocus={() => setTyping(comma(bar))}
          onChange={(event) => setTyping(event.target.value)}
          onBlur={(event) => {
            const v = parseNumber(event.target.value);
            if (v !== null && v >= 0) setBar(v);
            setTyping(null);
          }}
        />
      </label>
    </Modal>
  );
}

export const openPlatesConfig = () =>
  void openDialog<null>((dialog) => <PlatesConfig dialog={dialog} />);
