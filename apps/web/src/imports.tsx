import { keyOf } from "@trainio/core/docs";
import { isoDate } from "@trainio/core/dates";
import {
  lastImport,
  parseWeightCsv,
  undoImportOf,
  weightDuplicates,
  weightImportOf,
  type Put,
} from "@trainio/core/imports";
import { modelOf } from "@trainio/core/model";
import { recomputeRecords } from "@trainio/core/records";
import { newId } from "@trainio/core/store";
import { toUnit } from "@trainio/core/units";
import { useRef, useState, useSyncExternalStore } from "react";
import { confirmDialog, Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { store, useModel } from "./store.ts";
import { toast } from "./toast.tsx";
import { language, t, useFormat } from "./ui.tsx";

/** Writes puts and removes, then lets the records follow the workouts that are there now. */
export async function apply(puts: readonly Put[], removes: readonly string[]) {
  await Promise.all([
    ...removes.map((id) => store.remove({ id })),
    ...puts.map((p) => store.put(p.fields, p.key)),
  ]);
  const model = modelOf(store.docs());
  const records = recomputeRecords(
    model.index,
    model.records.keys(),
    (id) => model.exerciseById.get(id)?.name ?? "",
    Date.now(),
  );
  await Promise.all([
    ...records.puts.map((r) => store.put(r.fields, keyOf("prs", r.id))),
    ...records.removes.map((id) => store.remove({ id: keyOf("prs", id) })),
  ]);
}

function Sparkline({ values }: { values: readonly number[] }) {
  if (values.length < 2) return <svg className="spark" />;
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo || 1;
  const points = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * 100).toFixed(2)},${(28 - ((v - lo) / span) * 24).toFixed(2)}`,
    )
    .join(" ");
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline
        points={points}
        fill="none"
        style={{ stroke: "var(--accent)" }}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

const longDay = { day: "2-digit", month: "2-digit", year: "numeric" } as const;

async function importWeights(rows: readonly { date: string; kg: number }[], over: boolean) {
  const { puts, created, overwritten } = weightImportOf(
    store.docs(),
    rows,
    over,
    Date.now(),
    newId,
  );
  if (!puts.length) {
    toast(t("imp.weightNothing"), "info", { cat: "always" });
    return;
  }
  await apply(puts, []);
  toast(
    overwritten
      ? t("imp.weightDoneOver", { count: created, over: overwritten })
      : t("imp.weightDone", { count: created }),
    "success",
    { cat: "always", duration: 4500 },
  );
}

function WeightImport({ dialog }: { dialog: Dialog<null> }) {
  const model = useModel();
  const f = useFormat();
  const [text, setText] = useState("");
  const [shown, setShown] = useState("");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);
  const docs = store.docs();
  const parsed = shown.trim() ? parseWeightCsv(shown, isoDate()) : null;
  const rows = parsed?.error === null ? parsed.rows : [];
  const dup = weightDuplicates(docs, rows);
  const count = over ? rows.length : rows.length - dup;
  const unit = model.settings.unit;
  const kgs = rows.map((r) => r.kg);
  const first = rows[0];
  const last = rows.at(-1);

  return (
    <Modal
      dialog={dialog.id}
      title={t("imp.weightTitle")}
      size="lg"
      info={t("imp.weightInfo")}
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button
            className="btn btn-primary"
            data-x="go"
            disabled={busy || !parsed || parsed.error !== null || !count}
            onClick={() => {
              setBusy(true);
              void importWeights(rows, over).then(() => dialog.close());
            }}
          >
            {!parsed || parsed.error !== null ? (
              <>
                <Icon name="check" />
                {` ${t("imp.weightGo")}`}
              </>
            ) : count ? (
              <>
                <Icon name="check" />
                {` ${t("imp.weightGoN", { count })}`}
              </>
            ) : (
              t("imp.weightAllThere")
            )}
          </button>
        </>
      }
    >
      <label className="btn btn-secondary btn-block">
        <Icon name="upload" />
        {` ${t("imp.weightFile")}`}
        <input
          type="file"
          id="bwiFile"
          accept=".csv,.txt,text/csv,text/plain"
          hidden
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const content = await file.text();
            setText(content);
            setShown(content);
          }}
        />
      </label>
      <label className="field mt-12">
        <span>{t("imp.weightPaste")}</span>
        <textarea
          className="textarea"
          id="bwiText"
          placeholder={'"Datum";"Gewicht (kg)"\n"2026-10-15";"75,8"'}
          style={{ minHeight: 96, fontFamily: "var(--mono)", fontSize: 13 }}
          value={text}
          onChange={(event) => {
            const value = event.target.value;
            setText(value);
            clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setShown(value), 250);
          }}
        />
      </label>
      <div id="bwiPrev" className="mt-12">
        {parsed?.error ? (
          <div className="card tight danger-text">
            <Icon name="xCircle" className="imp-ic" />
            {` ${t(`imp.weightError.${parsed.error}`)}`}
          </div>
        ) : first && last ? (
          <>
            <div className="card tight" style={{ background: "var(--surface-2)" }}>
              <div>
                <Icon name="checkCircle" className="imp-ic" /> <b>{rows.length}</b>
                {` ${parsed?.error === null && parsed.lb ? t("imp.weightDaysLb", { count: rows.length }) : t("imp.weightDays", { count: rows.length })}`}
              </div>
              <div className="mt-4">
                <Icon name="calendar" className="imp-ic" />
                {` ${f.day(first.date, longDay)} – ${f.day(last.date, longDay)}`}
              </div>
              <div className="mt-4">
                <Icon name="scale" className="imp-ic" />
                {` ${f.weight(first.kg)} → ${f.weight(last.kg)} · min ${f.weight(Math.min(...kgs))} · max ${f.weight(Math.max(...kgs))}`}
              </div>
              {parsed?.skipped ? (
                <div className="mt-4 dim">
                  <Icon name="warn" className="imp-ic" />
                  {` ${t("imp.weightSkipped", { count: parsed.skipped })}`}
                </div>
              ) : null}
              <div className="mt-8">
                <Sparkline values={kgs.map((kg) => toUnit(kg, unit))} />
              </div>
            </div>
            {dup ? (
              <label className="set-line mt-8" style={{ padding: "8px 0" }}>
                <div className="sl-main">
                  <div className="sl-title">{t("imp.weightDup", { count: dup })}</div>
                  <div className="sl-sub">{t("imp.weightDupSub")}</div>
                </div>
                <span className="switch">
                  <input
                    type="checkbox"
                    ref={(el) => el?.setAttribute("switch", "")}
                    id="bwiOver"
                    aria-label={t("imp.weightOver")}
                    checked={over}
                    onChange={(event) => setOver(event.target.checked)}
                  />
                  <span />
                </span>
              </label>
            ) : null}
          </>
        ) : null}
      </div>
    </Modal>
  );
}

export const openWeightImport = () =>
  void openDialog<null>((dialog) => <WeightImport dialog={dialog} />);

/** The newest import that was not undone, for the Daten page's undo button. */
export const useLastImport = () => lastImport(useSyncExternalStore(store.subscribe, store.docs));

export async function undoImport() {
  const last = lastImport(store.docs());
  if (!last) return;
  const when = new Date(last.importedAt).toLocaleString(language);
  const ok = await confirmDialog({
    title: t("imp.undoTitle"),
    text: last.weight
      ? last.overwritten.length
        ? t("imp.undoWeightOver", {
            count: last.progress.length,
            over: last.overwritten.length,
            when,
          })
        : t("imp.undoWeight", { count: last.progress.length, when })
      : t("imp.undoArrow", {
          workouts: last.workouts.length,
          exercises: last.exercises.length,
          progress: last.progress.length,
          when,
        }),
    okLabel: t("imp.undoOk"),
    danger: true,
  });
  if (!ok) return;
  const { puts, removes } = undoImportOf(last, Date.now());
  await apply(puts, removes);
  toast(t("imp.undone"), "success");
}
