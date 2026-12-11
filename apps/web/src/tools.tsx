import { e1rm, repsAtPercent } from "@trainio/core/analytics";
import { parseNumber } from "@trainio/core/units";
import { useState } from "react";
import { nf } from "./charts.tsx";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { saveSettings, useModel } from "./store.ts";
import { toast } from "./toast.tsx";
import { InfoBtn, t, useFormat } from "./ui.tsx";

const comma = (value: number) => String(value).replace(".", ",");
const percents = [100, 95, 90, 85, 80, 75, 70, 65, 60, 50] as const;

/** A number field that keeps what is typed and commits it when it loses focus. */
function NumberField({
  id,
  label,
  value,
  inputMode,
  commit,
}: {
  id: string;
  label: string;
  value: number;
  inputMode: "decimal" | "numeric";
  commit: (text: string) => void;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="input num-input"
        id={id}
        inputMode={inputMode}
        value={typing ?? comma(value)}
        onChange={(event) => setTyping(event.target.value)}
        onBlur={(event) => {
          commit(event.target.value);
          setTyping(null);
        }}
      />
    </label>
  );
}

function OneRm({ dialog }: { dialog: Dialog<null> }) {
  const { settings } = useModel();
  const [weight, setWeight] = useState(80);
  const [reps, setReps] = useState(5);
  const formula = settings.e1rmFormula;
  const one = e1rm(weight, reps, formula) || weight;
  return (
    <Modal dialog={dialog.id} title={t("rm.title")} size="sm">
      <div className="form-grid">
        <NumberField
          id="rmW"
          label={t("rm.weight", { unit: settings.unit })}
          value={weight}
          inputMode="decimal"
          commit={(text) => setWeight(parseNumber(text) || 0)}
        />
        <NumberField
          id="rmR"
          label={t("rm.reps")}
          value={reps}
          inputMode="numeric"
          commit={(text) => setReps(Math.max(1, Math.round(parseNumber(text) || 1)))}
        />
      </div>
      <div className="center mt-16">
        <p className="dim small">
          {t("rm.estimated")}
          <InfoBtn text={t(`rm.formula.${formula}`)} />
        </p>
        <div style={{ fontSize: 42, fontWeight: 800 }}>
          {`${nf(one, 1)} `}
          <small className="dim" style={{ fontSize: 18 }}>
            {settings.unit}
          </small>
        </div>
      </div>
      <table className="tbl mt-12">
        <tbody>
          {percents.map((p) => (
            <tr key={p}>
              <td>{`${p} %`}</td>
              <td className="r bold">{`${nf((one * p) / 100, 1)} ${settings.unit}`}</td>
              <td className="r dim">{t("rm.repsAt", { n: repsAtPercent(p, formula) })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

export const open1RM = () => void openDialog<null>((dialog) => <OneRm dialog={dialog} />);

type Step = readonly [number, number];
const presets = [
  [
    "short",
    [
      [50, 8],
      [75, 3],
    ],
  ],
  [
    "standard",
    [
      [40, 5],
      [60, 3],
      [80, 2],
    ],
  ],
  [
    "strength",
    [
      [40, 5],
      [55, 3],
      [70, 2],
      [85, 1],
      [92, 1],
    ],
  ],
] as const satisfies readonly (readonly [string, readonly Step[]])[];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sorted = (steps: readonly Step[]) => steps.toSorted((a, b) => a[0] - b[0]);

function WarmupConfig({ dialog }: { dialog: Dialog<null> }) {
  const { settings } = useModel();
  const f = useFormat();
  const [steps, setSteps] = useState<readonly Step[]>(() => sorted(settings.warmupSteps));
  const [bar, setBar] = useState(settings.warmupBar);
  const change = (i: number, pct: number, reps: number) =>
    setSteps((s) =>
      sorted(
        s.map((x, j) => (j === i ? [clamp(x[0] + pct, 5, 95), clamp(x[1] + reps, 1, 20)] : x)),
      ),
    );
  const add = () =>
    setSteps((s) => {
      const last = s.at(-1);
      return sorted([
        ...s,
        last ? [Math.min(95, last[0] + 10), Math.max(1, last[1] - 1)] : [50, 5],
      ]);
    });
  const save = () => {
    void saveSettings({ warmupSteps: steps.map((s) => [...s]), warmupBar: bar });
    toast(t("wu.saved"), "success");
    dialog.close();
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t("wu.title")}
      info={t("wu.info")}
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
      <div className="chips">
        {presets.map(([k, list]) => (
          <button key={k} className="chip" data-pre={k} onClick={() => setSteps(list)}>
            {t(`wu.preset.${k}`)}
          </button>
        ))}
      </div>
      <div className="list mt-12">
        {steps.length ? (
          steps.map(([pct, reps], i) => (
            // oxlint-disable-next-line react/no-array-index-key -- a step is its position
            <div key={i} className="set-line wu-row">
              <div className="sl-main">
                <div className="sl-title">{t("wu.set", { n: i + 1 })}</div>
              </div>
              <div className="pe-step wu-step">
                <button
                  data-wp={i}
                  data-d="-5"
                  aria-label={t("wu.lessPct")}
                  onClick={() => change(i, -5, 0)}
                >
                  <Icon name="minus" />
                </button>
                <span>{`${pct} %`}</span>
                <button
                  data-wp={i}
                  data-d="5"
                  aria-label={t("wu.morePct")}
                  onClick={() => change(i, 5, 0)}
                >
                  <Icon name="plus" />
                </button>
              </div>
              <div className="pe-step wu-step">
                <button
                  data-wr={i}
                  data-d="-1"
                  aria-label={t("wu.lessReps")}
                  onClick={() => change(i, 0, -1)}
                >
                  <Icon name="minus" />
                </button>
                <span>{`${reps}×`}</span>
                <button
                  data-wr={i}
                  data-d="1"
                  aria-label={t("wu.moreReps")}
                  onClick={() => change(i, 0, 1)}
                >
                  <Icon name="plus" />
                </button>
              </div>
              <button
                className="btn-icon"
                data-wdel={i}
                aria-label={t("wu.remove")}
                onClick={() => setSteps((s) => s.filter((_, j) => j !== i))}
              >
                <Icon name="x" />
              </button>
            </div>
          ))
        ) : (
          <div className="list-item dim small">{t("wu.none")}</div>
        )}
      </div>
      <button
        className="btn btn-secondary btn-block mt-8"
        data-wadd=""
        disabled={steps.length >= 6}
        onClick={add}
      >
        <Icon name="plus" />
        {` ${t("wu.add")}`}
      </button>
      <div className="list mt-12">
        <div className="set-line">
          <div className="sl-main">
            <div className="sl-title">{t("wu.barFirst")}</div>
            <div className="sl-sub">{t("wu.barFirstSub", { w: f.weight(settings.barKg) })}</div>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              ref={(el) => el?.setAttribute("switch", "")}
              id="wuBar"
              checked={bar}
              onChange={(event) => setBar(event.target.checked)}
            />
            <span />
          </label>
        </div>
      </div>
    </Modal>
  );
}

export const openWarmupConfig = () =>
  void openDialog<null>((dialog) => <WarmupConfig dialog={dialog} />);
