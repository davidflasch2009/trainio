import {
  analyzeArrow,
  arrowCommitOf,
  arrowExample,
  previousArrow,
  type ArrowAnalysis,
  type ArrowError,
  type BrokenReason,
} from "@trainio/core/arrow";
import { keyOf } from "@trainio/core/docs";
import { muscles, norm } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import { categoryLabel, muscleLabel } from "@trainio/core/i18n";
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
import { Fragment, useRef, useState, useSyncExternalStore } from "react";
import { confirmDialog, Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { store, uiState, useModel } from "./store.ts";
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
  return records.puts.length;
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

const shortDay = { day: "2-digit", month: "2-digit" } as const;
const tableDay = { day: "2-digit", month: "2-digit", year: "2-digit" } as const;

function datesOf(f: Format, dates: readonly string[]) {
  const list = [...new Set(dates)];
  return `${list
    .slice(0, 6)
    .map((d) => `${f.day(d, shortDay)}.`)
    .join(", ")}${dates.length > 6 ? " …" : ""}`;
}

function brokenText(reason: BrokenReason) {
  switch (reason.kind) {
    case "object":
      return t("arrow.brokenObject");
    case "date":
      return t("arrow.brokenDate");
    case "entries":
      return t("arrow.brokenEntries");
    case "name":
      return t("arrow.brokenName", { n: reason.entry });
    case "sets":
      return t("arrow.brokenSets", { name: reason.exercise });
    case "setObject":
      return t("arrow.brokenSetObject", { name: reason.exercise, n: reason.set });
    case "setMissing":
      return t("arrow.brokenSetMissing", { name: reason.exercise, n: reason.set });
    default:
      return t("arrow.brokenSetNumber", { name: reason.exercise, n: reason.set });
  }
}

function errorText(error: ArrowError) {
  switch (error.kind) {
    case "empty":
      return t("arrow.empty");
    case "object":
      return t("arrow.notObject");
    case "head":
      return error.problems.map((p) => t(`arrow.head.${p}`)).join("\n");
    default:
      return error.line
        ? t("arrow.jsonAt", {
            line: error.line,
            column: error.column,
            source: error.source,
            message: error.message,
          })
        : t("arrow.json", { message: error.message });
  }
}

function warningsOf(a: ArrowAnalysis, f: Format) {
  const guessed = a.newExercises.filter((e) => e.guessed);
  return [
    ...(a.lb ? [t("arrow.warnLb")] : []),
    ...(a.dupes.length
      ? [t("arrow.warnDupes", { count: a.dupes.length, dates: datesOf(f, a.dupes) })]
      : []),
    ...(a.maybe.length
      ? [t("arrow.warnMaybe", { count: a.maybe.length, dates: datesOf(f, a.maybe) })]
      : []),
    ...guessed.map((e) =>
      e.muscleGroups.length
        ? t("arrow.warnGuessedMuscles", {
            name: e.name,
            category: categoryLabel(t, e.category),
            muscles: e.muscleGroups.map((m) => muscleLabel(t, m)).join(", "),
          })
        : t("arrow.warnGuessed", { name: e.name, category: categoryLabel(t, e.category) }),
    ),
    ...(a.estimated ? [t("arrow.warnDuration", { count: a.estimated })] : []),
    ...(a.progressDupes ? [t("arrow.warnBodyDupes", { count: a.progressDupes })] : []),
  ];
}

type Workout = ArrowAnalysis["items"][number];

function WorkoutLine({ w, f }: { w: Workout; f: Format }) {
  const sets = w.entries.reduce((n, e) => n + e.sets.length, 0);
  return (
    <div
      className="row small"
      style={
        w.duplicate
          ? { padding: "4px 0", opacity: 0.5, textDecoration: "line-through" }
          : { padding: "4px 0" }
      }
    >
      <span className="num dim" style={{ width: 76 }}>
        {f.day(w.date, tableDay)}
      </span>
      <span className="grow ellipsis bold">{w.name || t("arrow.workout")}</span>
      <span className="dim">{t("arrow.line", { entries: w.entries.length, sets })}</span>
    </div>
  );
}

function Preview({
  a,
  prev,
  replace,
  setReplace,
}: {
  a: ArrowAnalysis;
  prev: ReturnType<typeof previousArrow>;
  replace: boolean;
  setReplace: (on: boolean) => void;
}) {
  const f = useFormat();
  const ok = a.items.filter((w) => !w.duplicate).length;
  const first = a.items[0];
  const last = a.items.at(-1);
  const aliased = [...a.mapping].filter(([k, m]) => !m.fresh && norm(m.name) !== k);
  const head = a.items.slice(0, 5);
  const tail = a.items.length > 10 ? a.items.slice(-5) : a.items.slice(5);
  return (
    <>
      {prev ? (
        <label
          className="card row mb-12"
          style={{ gap: 12, alignItems: "flex-start", cursor: "pointer" }}
        >
          <input
            type="checkbox"
            id="impReplace"
            checked={replace}
            onChange={(event) => setReplace(event.target.checked)}
            style={{
              width: 22,
              height: 22,
              marginTop: 2,
              flex: "0 0 auto",
              accentColor: "var(--accent)",
            }}
          />
          <span>
            <b>{t("arrow.replace")}</b>
            <br />
            <span className="small dim">
              {t("arrow.replaceSub", {
                date: new Date(prev.importedAt).toLocaleDateString(language),
                count: prev.workouts.length,
              })}
            </span>
          </span>
        </label>
      ) : null}
      <div className="preview-box">
        <div>
          <Icon name="checkCircle" className="imp-ic" />
          {` ${t("arrow.valid")}`}
        </div>
        {first && last ? (
          <div>
            <Icon name="calendar" className="imp-ic" />
            {` ${t("arrow.period", { from: f.day(first.date, longDay), to: f.day(last.date, longDay) })}`}
          </div>
        ) : null}
        <div>
          <Icon name="dumbbell" className="imp-ic" />
          {` ${
            a.items.length === ok
              ? t("arrow.found", { count: a.items.length })
              : t("arrow.foundSome", { count: a.items.length, ok })
          }`}
        </div>
        {prev && replace ? (
          <div>
            <Icon name="swap" className="imp-ic" />
            {` ${t("arrow.replaced", { count: prev.workouts.length })}`}
          </div>
        ) : null}
        <div>
          <Icon name="layers" className="imp-ic" />
          {` ${t("arrow.unique", { count: a.mapping.size, fresh: a.newExercises.length })}`}
        </div>
        <div>
          <Icon name="chart" className="imp-ic" />
          {` ${t("arrow.body", { count: a.progress.length })}`}
        </div>
        {warningsOf(a, f).map((w) => (
          <div key={w} className="warn-line">
            <Icon name="warn" className="imp-ic" />
            {` ${w}`}
          </div>
        ))}
        {a.broken.length ? (
          <>
            <div className="danger-text">
              <Icon name="xCircle" className="imp-ic" />
              {` ${t("arrow.broken", { count: a.broken.length })}`}
            </div>
            {a.broken.slice(0, 8).map((b) => (
              <div key={b.index} className="danger-text small">
                {`• ${b.date ? t("arrow.workoutAt", { n: b.index + 1, date: b.date }) : t("arrow.workoutN", { n: b.index + 1 })}: ${b.reasons
                  .slice(0, 3)
                  .map(brokenText)
                  .join("; ")}`}
              </div>
            ))}
          </>
        ) : null}
        {a.progressSkipped.map((n) => (
          <div key={n} className="danger-text small">
            <Icon name="xCircle" className="imp-ic" />
            {` ${t("arrow.bodySkipped", { n })}`}
          </div>
        ))}
      </div>
      {head.length ? (
        <>
          <h4 className="mt-16 mb-8">{t("arrow.first", { count: head.length })}</h4>
          {head.map((w) => (
            <WorkoutLine key={w.index} w={w} f={f} />
          ))}
          {tail.length ? (
            <>
              <h4 className="mt-16 mb-8">{t("arrow.last", { count: tail.length })}</h4>
              {tail.map((w) => (
                <WorkoutLine key={w.index} w={w} f={f} />
              ))}
            </>
          ) : null}
        </>
      ) : null}
      {a.newExercises.length ? (
        <>
          <h4 className="mt-16 mb-8">{t("arrow.newExercises")}</h4>
          <div className="chips wrap">
            {a.newExercises.map((e) => (
              <span key={e.key} className="chip" style={{ cursor: "default" }}>
                {`${e.name} `}
                <span className="faint">{`· ${categoryLabel(t, e.category)}`}</span>
              </span>
            ))}
          </div>
        </>
      ) : null}
      {aliased.length ? (
        <>
          <h4 className="mt-16 mb-8">{t("arrow.mapped")}</h4>
          <div className="small dim">
            {aliased.map(([k, m], i) => (
              <Fragment key={k}>
                {`${i ? " · " : ""}${k} → `}
                <b>{m.name}</b>
              </Fragment>
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}

async function copyPrompt() {
  const prompt = t("arrow.prompt", {
    muscles: muscles.filter((m) => m !== "Ausdauer").join(", "),
  });
  try {
    await navigator.clipboard.writeText(prompt);
    toast(t("arrow.promptCopied"), "success", { cat: "always" });
  } catch {
    void openDialog<null>((dialog) => (
      <Modal dialog={dialog.id} title={t("arrow.promptTitle")}>
        <textarea className="textarea code" readOnly style={{ minHeight: 360 }} value={prompt} />
      </Modal>
    ));
  }
}

async function commitArrow(a: ArrowAnalysis, replace: ReturnType<typeof previousArrow>) {
  const result = arrowCommitOf(a, store.docs(), replace, t("arrow.workout"), Date.now(), newId);
  const prs = await apply(result.puts, result.removes);
  toast(
    `${result.replaced ? `${t("arrow.doneReplaced", { count: result.replaced })} · ` : ""}${t("arrow.done", { workouts: result.workouts, exercises: result.exercises, prs })}`,
    "success",
    { cat: "always", duration: 6000 },
  );
  if (result.fallback)
    setTimeout(
      () => toast(t("arrow.fallback", { count: result.fallback }), "warn", { duration: 6000 }),
      800,
    );
  if (a.broken.length)
    setTimeout(
      () => toast(t("arrow.skipped", { count: a.broken.length }), "warn", { duration: 6000 }),
      1600,
    );
  uiState.set({ ...uiState.get(), tab: "progress" });
}

function ArrowImport({ dialog }: { dialog: Dialog<null> }) {
  const model = useModel();
  const [prev] = useState(() => previousArrow(store.docs()));
  const [text, setText] = useState("");
  const [checked, setChecked] = useState<string | null>(null);
  const [replace, setReplace] = useState(Boolean(prev));
  const [over, setOver] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | Error>("idle");
  const out = useRef<HTMLDivElement>(null);
  const analysis =
    checked === null
      ? null
      : analyzeArrow(checked, store.docs(), model.exercises, replace && prev ? prev.id : null);
  const ready = analysis?.error === null ? analysis : null;
  const count = ready
    ? ready.items.filter((w) => !w.duplicate).length +
      ready.progress.filter((p) => !p.duplicate).length
    : 0;
  const busy = state === "busy";
  const check = (value: string) => {
    setText(value);
    setChecked(value);
    requestAnimationFrame(() =>
      out.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const load = async (file: File | undefined) => {
    if (file) check(await file.text());
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t("arrow.title")}
      size="full"
      foot={
        <>
          <button
            className="btn btn-secondary"
            data-x="cancel"
            disabled={busy}
            onClick={() => dialog.close()}
          >
            {t("dialog.cancel")}
          </button>
          <button
            className="btn btn-primary"
            data-x="commit"
            id="impCommit"
            disabled={busy || !count}
            onClick={() => {
              if (!ready) return;
              setState("busy");
              requestAnimationFrame(() =>
                out.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
              );
              commitArrow(ready, replace ? prev : null).then(
                () => dialog.close(),
                (error: unknown) =>
                  setState(error instanceof Error ? error : new Error(String(error))),
              );
            }}
          >
            {!ready
              ? t("arrow.commit")
              : !count
                ? t("arrow.nothing")
                : replace && prev
                  ? t("arrow.commitReplace")
                  : t("arrow.commit")}
          </button>
        </>
      }
    >
      <p className="dim">{t("arrow.intro")}</p>
      <div className="row wrap mt-12">
        <label className="btn btn-secondary btn-sm">
          <Icon name="upload" />
          {` ${t("arrow.file")}`}
          <input
            type="file"
            accept=".json,application/json,text/plain"
            id="impFile"
            hidden
            disabled={busy}
            onChange={(event) => void load(event.target.files?.[0])}
          />
        </label>
        <button
          className="btn btn-ghost btn-sm"
          data-x="prompt"
          disabled={busy}
          onClick={() => void copyPrompt()}
        >
          <Icon name="copy" />
          {` ${t("arrow.copyPrompt")}`}
        </button>
        <button
          className="btn btn-ghost btn-sm"
          data-x="example"
          disabled={busy}
          onClick={() => {
            setText(JSON.stringify(arrowExample, null, 2));
            setChecked(null);
          }}
        >
          <Icon name="file" />
          {` ${t("arrow.example")}`}
        </button>
      </div>
      <textarea
        className={`textarea code mt-12 drop-zone${over ? " over" : ""}`}
        id="impText"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        placeholder='{ "source": "arrow", "version": 1, "workouts": [ … ] }'
        disabled={busy}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setChecked(null);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void load(event.dataTransfer.files[0]);
        }}
      />
      <button
        className="btn btn-primary btn-block mt-12"
        data-x="validate"
        disabled={busy}
        onClick={() => check(text)}
      >
        <Icon name="checkCircle" />
        {` ${t("arrow.validate")}`}
      </button>
      <div id="impOut" className="mt-16" ref={out}>
        {state === "busy" ? (
          <div className="card">
            <div className="bold" id="impStatus">
              {t("arrow.starting")}
            </div>
            <div className="progress-track mt-12">
              <i id="impBar" />
            </div>
          </div>
        ) : state instanceof Error ? (
          <div className="import-err">{t("arrow.failed", { message: state.message })}</div>
        ) : analysis?.error ? (
          <div className="import-err">{errorText(analysis.error)}</div>
        ) : ready ? (
          <Preview a={ready} prev={prev} replace={replace} setReplace={setReplace} />
        ) : null}
      </div>
    </Modal>
  );
}

export const openArrowImport = () =>
  void openDialog<null>((dialog) => <ArrowImport dialog={dialog} />);
