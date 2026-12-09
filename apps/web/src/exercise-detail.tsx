import {
  kmhValid,
  strengthSessions,
  type CardioSession,
  type SetItem,
  type StrengthSession,
} from "@trainio/core/analytics";
import { formatClock } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { addExercises } from "@trainio/core/draft";
import {
  cardioOf,
  categories,
  equipments,
  exerciseOf,
  isUnilateral,
  kindOf,
  muscles,
  type CardioMode,
  type Exercise,
  type ExerciseUnit,
} from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import { categoryLabel, equipmentLabel, muscleLabel } from "@trainio/core/i18n";
import type { Model } from "@trainio/core/model";
import { newId } from "@trainio/core/store";
import { fromUnit, toUnit } from "@trainio/core/units";
import { snapshot } from "@trainio/core/undo";
import { useState, type ReactNode } from "react";
import { ChartBox, chartColors, fixLines, lineDS, nf, timeLine } from "./charts.tsx";
import { Modal, openDialog, promptDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { store, uiState, useModel, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import {
  Dropdown,
  EmptyState,
  InfoBtn,
  joinNodes,
  relDays,
  smallIcon,
  t,
  useFormat,
  useToday,
} from "./ui.tsx";
import { contextOf } from "./workout-context.ts";

const unitTypes = {
  kg: "unitType.kg",
  reps: "unitType.reps",
  sec: "unitType.sec",
  cardio: "unitType.cardio",
} as const;
const chartKeys = {
  kg: ["e1rm", "vol", "maxw"],
  reps: ["reps", "sets"],
  sec: ["reps", "sets"],
} as const;

const chartKeyFor = (
  kind: "kg" | "reps" | "sec" | "cardio",
  exercise: Exercise,
  stored: string,
) => {
  if (kind === "cardio") {
    const info = cardioOf(exercise);
    const ok = [
      "cdur",
      ...(info.mode === "dist" ? ["ckm", "ckmh"] : []),
      ...(info.level ? ["clvl"] : []),
    ];
    return ok.includes(stored) ? stored : "cdur";
  }
  const list: readonly string[] = chartKeys[kind];
  return list.includes(stored) ? stored : (list[0] ?? "e1rm");
};

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const maxOf = <T,>(list: readonly T[], f: (x: T) => number) =>
  list.reduce((m, x) => Math.max(m, f(x)), Number.NEGATIVE_INFINITY);

function exerciseChart(model: Model, exercise: Exercise, key: string, f: Format) {
  const sessions = model.index.sessions.get(exercise.id) ?? [];
  if (!sessions.length) return null;
  const kind = kindOf(exercise);
  const unit = model.settings.unit;
  const level = cardioOf(exercise).level;
  const strength = (g: (s: StrengthSession) => number) => (s: (typeof sessions)[number]) =>
    s.kind === "strength" ? g(s) : 0;
  const cardio = (g: (s: CardioSession) => number) => (s: (typeof sessions)[number]) =>
    s.kind === "cardio" ? g(s) : 0;
  const map: Record<
    string,
    [string, (s: (typeof sessions)[number]) => number, (v: number) => string]
  > = {
    e1rm: [t("chart.e1rm"), strength((s) => toUnit(s.best, unit)), (v) => `${nf(v, 1)} ${unit}`],
    vol: [
      t("chart.volume"),
      strength((s) => toUnit(s.volume, unit)),
      (v) => f.volume(fromUnit(v, unit)),
    ],
    maxw: [
      t("chart.maxWeight"),
      strength((s) => toUnit(s.maxWeight, unit)),
      (v) => `${nf(v, 1)} ${unit}`,
    ],
    reps: [
      kind === "sec" ? t("chart.longestSet") : t("chart.maxReps"),
      strength((s) =>
        kind === "sec" ? maxOf(s.list, (x) => x.seconds) : maxOf(s.list, (x) => x.reps),
      ),
      (v) => (kind === "sec" ? formatClock(v) : nf(v, 0)),
    ],
    sets: [t("chart.sets"), (s) => s.sets, (v) => nf(v, 0)],
    cdur: [t("chart.duration"), cardio((s) => round(s.seconds / 60, 1)), (v) => `${nf(v, 0)} min`],
    ckm: [
      t("chart.distance"),
      cardio((s) => round(s.km, 2)),
      (v) => `${nf(v, v < 100 ? 2 : 1)} km`,
    ],
    ckmh: [
      t("chart.pace"),
      cardio((s) => (kmhValid(s.km, s.seconds) ? round(s.kmh, 2) : 0)),
      (v) => `${nf(v, 1)} km/h`,
    ],
    clvl: [
      t("chart.levelMax", { level: t(`level.${level ?? "level"}`) }),
      cardio((s) => s.level || 0),
      (v) => nf(v, 1),
    ],
  };
  const entry = map[key] ?? map.e1rm;
  if (!entry) return null;
  const [label, value, show] = entry;
  const data = sessions.map((s) => ({ x: s.day, y: value(s) })).filter((p) => p.y > 0);
  if (!data.length) return null;
  return timeLine([lineDS(label, data, chartColors().accent)], {
    tooltipFmt: show,
    thresholds: fixLines(sessions),
  });
}

const setText = (x: SetItem, kind: string, unit: "kg" | "lb") => {
  const w = (kg: number) => nf(toUnit(kg, unit), 1);
  const reps = x.sides ? x.sides.join("/") : String(x.reps);
  const secs = x.secondsSides
    ? `${formatClock(x.secondsSides[0])}/${formatClock(x.secondsSides[1])}`
    : formatClock(x.seconds);
  return kind === "sec"
    ? `${secs}${x.weight ? ` +${w(x.weight)}` : ""}`
    : x.weight
      ? `${w(x.weight)} × ${reps}`
      : `${reps} ${t("unit.repsShort")}`;
};

function StrengthSets({ s, kind, unit }: { s: StrengthSession; kind: string; unit: "kg" | "lb" }) {
  const parts: ReactNode[] = [];
  s.list.forEach((x, i) => {
    if (i) parts.push("  ·  ");
    parts.push(setText(x, kind, unit));
    if (x.rpe && kind !== "sec") {
      parts.push(" ");
      parts.push(<span className="faint">{`@${nf(x.rpe, 1)}`}</span>);
    }
    if (x.fix && kind !== "sec") {
      parts.push(" ");
      parts.push(<span className="fix-line tiny bold">{t("formFix.label")}</span>);
    }
  });
  return <div className="small num">{joinNodes(parts)}</div>;
}

function deleteExercise(model: Model, exercise: Exercise, close: () => void) {
  const id = exercise.id;
  const templates = model.templates.filter((tpl) => tpl.exercises.some((x) => x.exerciseId === id));
  const keys = [keyOf("exercises", id), ...templates.map((tpl) => keyOf("templates", tpl.id))];
  const restore = snapshot(store, keys);
  close();
  for (const tpl of templates) {
    const raw = store.docs().find((d) => d.id === keyOf("templates", tpl.id))?.data ?? {};
    const exercises = Array.isArray(raw.exercises)
      ? raw.exercises.filter(
          (x) => !(x && typeof x === "object" && !Array.isArray(x) && x.exerciseId === id),
        )
      : [];
    void store.put({ ...raw, exercises, updatedAt: Date.now() }, keyOf("templates", tpl.id));
  }
  void store.remove({ id: keyOf("exercises", id) });
  toast(t("exercise.deleted", { name: exercise.name }), "info", {
    duration: 6000,
    action: {
      label: t("undo"),
      fn: () => {
        void restore();
        toast(t("undo.restored"), "success");
      },
    },
  });
}

function ExerciseDetail({ dialog, id }: { dialog: Dialog<string>; id: string }) {
  const model = useModel();
  const f = useFormat();
  const today = useToday();
  const ui = uiState.get();
  const [showAll, setShowAll] = useState(false);
  const [chart, setChart] = useState(ui.exChart);
  const exercise = model.exerciseById.get(id);
  if (!exercise) return null;
  const sessions = model.index.sessions.get(id) ?? [];
  const strength = strengthSessions(model.index, id);
  const pr = model.records.get(id);
  const num = (key: string, from = pr) => (typeof from?.[key] === "number" ? from[key] : 0);
  const kind = kindOf(exercise);
  const prEvents = model.index.prEvents.filter((p) => p.exerciseId === id);
  const live = workoutDraft.get();
  const reversed = [...sessions].reverse();
  const shown = showAll ? reversed : reversed.slice(0, 8);
  const rawNote = model.exerciseFields.get(id)?.myNote;
  const note = typeof rawNote === "string" ? rawNote.trim() : "";
  const key = chartKeyFor(kind, exercise, chart);
  const w = (kg: number) => f.weight(kg);
  const last = sessions.at(-1);
  const fixDate = typeof pr?.fixDate === "string" ? pr.fixDate : "";
  const before =
    pr?.beforeFix && typeof pr.beforeFix === "object" && !Array.isArray(pr.beforeFix)
      ? pr.beforeFix
      : null;
  const date = (
    day: string,
    o: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "2-digit" },
  ) => f.day(day, o);
  const pick = (k: string) => {
    setChart(k);
    uiState.set({ ...uiState.get(), exChart: k });
  };

  const chartCard = (keys: readonly (readonly [string, string])[]) => (
    <div className="chart-card mt-16" style={{ padding: 12 }}>
      {keys.length > 1 || kind !== "cardio" ? (
        <div className="seg sm">
          {keys.map(([k, l]) => (
            <button
              key={k}
              data-x="chart"
              data-v={k}
              className={key === k ? "active" : ""}
              onClick={() => pick(k)}
            >
              {l}
            </button>
          ))}
        </div>
      ) : null}
      <div className="chart-box">
        <ChartBox
          id="exd"
          label={
            kind === "cardio" ? t("chart.history") : t("chart.historyOf", { name: exercise.name })
          }
          draw={() => exerciseChart(model, exercise, key, f)}
          version={[model.index, key, document.documentElement.dataset.theme]}
          full={model.settings.motion === "full"}
        />
      </div>
    </div>
  );

  const cardioBody = () => {
    const info = cardioOf(exercise);
    const cs = sessions.flatMap((s) => (s.kind === "cardio" ? [s] : []));
    const best = (
      g: (s: CardioSession) => number,
      ok: (s: CardioSession) => boolean = () => true,
    ) =>
      cs.filter(ok).reduce<CardioSession | null>((b, x) => (g(x) > (b ? g(b) : 0) ? x : b), null);
    const bD = best((x) => x.seconds);
    const bK = best((x) => x.km);
    const bS = best(
      (x) => x.kmh,
      (x) => kmhValid(x.km, x.seconds),
    );
    const keys: [string, string][] = [["cdur", t("chart.durationShort")]];
    if (info.mode === "dist")
      keys.push(["ckm", t("chart.distanceShort")], ["ckmh", t("chart.paceShort")]);
    if (info.level) keys.push(["clvl", t(`level.${info.level}`)]);
    const short = (day: string) => f.day(day, { day: "2-digit", month: "2-digit" });
    const lvl = info.level ? t(`level.${info.level}`) : null;
    return (
      <>
        <div className="pr-grid mt-16">
          <div className="pr-box">
            <span>{t("cardio.longest")}</span>
            <b>{bD ? f.duration(bD.seconds) : "–"}</b>
            <em>{bD ? short(bD.date) : ""}</em>
          </div>
          {info.mode === "dist" ? (
            <>
              <div className="pr-box">
                <span>{t("cardio.farthest")}</span>
                <b>{bK && bK.km ? `${nf(bK.km, bK.km < 100 ? 2 : 1)} km` : "–"}</b>
                <em>{bK && bK.km ? short(bK.date) : ""}</em>
              </div>
              <div className="pr-box">
                <span>{t("cardio.fastest")}</span>
                <b>{bS ? `${nf(bS.kmh, 1)} km/h` : "–"}</b>
                <em>{bS ? short(bS.date) : ""}</em>
              </div>
            </>
          ) : (
            <div className="pr-box">
              <span>{t("cardio.total")}</span>
              <b>{f.duration(cs.reduce((a, x) => a + x.seconds, 0))}</b>
            </div>
          )}
          <div className="pr-box">
            <span>{t("cardio.units")}</span>
            <b>{cs.length}</b>
            <em>{t("detail.lastTime", { when: relDays(cs.at(-1)?.day ?? today, today) })}</em>
          </div>
        </div>
        {chartCard(keys)}
        <h4 className="mt-24 mb-8">{t("cardio.allUnits")}</h4>
        {shown.flatMap((s) =>
          s.kind === "cardio"
            ? [
                <div
                  key={s.workoutId}
                  className="card tight mb-8"
                  style={{ background: "var(--surface-2)" }}
                >
                  <div className="row between">
                    <button
                      className="link-btn"
                      style={{ padding: 0, minHeight: 30 }}
                      data-x="wo"
                      data-id={s.workoutId}
                    >
                      {date(s.date, {
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit",
                        year: "2-digit",
                      })}
                    </button>
                    <span className="tiny dim">
                      {s.list.length > 1 ? t("cardio.sections", { count: s.list.length }) : ""}
                    </span>
                  </div>
                  <div className="small num">
                    {[
                      s.seconds
                        ? s.seconds % 60
                          ? `${formatClock(s.seconds)} min`
                          : f.duration(s.seconds)
                        : "",
                      s.km ? `${nf(s.km, s.km < 100 ? 2 : 1)} km` : "",
                      s.km && s.seconds && kmhValid(s.km, s.seconds)
                        ? `${nf(s.km / (s.seconds / 3600), 1)} km/h`
                        : "",
                      s.level && lvl
                        ? `${lvl} ${nf(s.level, 1)}${lvl === t("level.incline") ? " %" : lvl === t("level.weight") ? " kg" : ""}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "–"}
                  </div>
                </div>,
              ]
            : [],
        )}
        {reversed.length > 8 && !showAll ? (
          <button
            className="btn btn-secondary btn-block"
            data-x="all"
            onClick={() => setShowAll(true)}
          >
            {t("cardio.showAll", { count: reversed.length })}
          </button>
        ) : null}
      </>
    );
  };

  const strengthBody = () => {
    const keys = (
      kind === "kg"
        ? [
            ["e1rm", t("chart.tab.e1rm")],
            ["vol", t("chart.tab.volume")],
            ["maxw", t("chart.tab.maxWeight")],
          ]
        : [
            ["reps", kind === "sec" ? t("chart.tab.duration") : t("chart.tab.reps")],
            ["sets", t("chart.tab.sets")],
          ]
    ) as readonly (readonly [string, string])[];
    const lastEvent = prEvents.at(-1);
    return (
      <>
        <div className="pr-grid mt-16">
          {kind === "kg" ? (
            <>
              <div className="pr-box">
                <span>{t("detail.best1rm")}</span>
                <b>{pr ? w(num("best1RM")) : "–"}</b>
                {fixDate ? <em>{t("detail.sinceFix")}</em> : ""}
              </div>
              <div className="pr-box">
                <span>{t("detail.maxWeight")}</span>
                <b>{pr ? w(num("bestWeightKg")) : "–"}</b>
                <em>
                  {pr && num("bestReps") ? t("detail.timesReps", { reps: num("bestReps") }) : ""}
                </em>
              </div>
              <div className="pr-box">
                <span>{t("detail.bestVolume")}</span>
                <b>{pr ? f.volume(num("bestVolume")) : "–"}</b>
              </div>
            </>
          ) : (
            <>
              <div className="pr-box">
                <span>{kind === "sec" ? t("detail.longestSet") : t("detail.maxReps")}</span>
                <b>
                  {kind === "sec"
                    ? formatClock(maxOf(strength, (s) => maxOf(s.list, (x) => x.seconds)))
                    : pr
                      ? num("bestReps")
                      : "–"}
                </b>
              </div>
              <div className="pr-box">
                <span>{t("detail.extraWeight")}</span>
                <b>{pr && num("bestWeightKg") ? w(num("bestWeightKg")) : "–"}</b>
              </div>
              <div className="pr-box">
                <span>{t("detail.totalSets")}</span>
                <b>{sessions.reduce((a, s) => a + s.sets, 0)}</b>
              </div>
            </>
          )}
          <div className="pr-box">
            <span>{t("detail.sessions")}</span>
            <b>{sessions.length}</b>
            <em>{t("detail.lastTime", { when: relDays(last?.day ?? today, today) })}</em>
          </div>
        </div>
        {chartCard(keys)}
        {fixDate ? (
          <div className="card tight mt-12 fix-card">
            <Icon name="refresh" />
            <span>
              <b>{t("detail.fixOn", { date: date(fixDate) })}</b>
              {` ${t("detail.fixFrom")}${before && num("best1RM", before) ? ` ${t("detail.fixBefore", { e1rm: w(num("best1RM", before)) })}${num("bestWeightKg", before) ? ` · ${t("detail.fixMax", { weight: w(num("bestWeightKg", before)) })}${num("bestReps", before) ? ` × ${num("bestReps", before)}` : ""}` : ""}.` : ""}`}
            </span>
          </div>
        ) : null}
        {lastEvent ? (
          <div className="mt-12 small dim">
            <Icon name="trophy" size={14} style={smallIcon} />
            {` ${t("detail.prs", { count: prEvents.length, date: date(lastEvent.date), set: `${w(lastEvent.weight)} × ${lastEvent.reps}` })}`}
          </div>
        ) : null}
        <h4 className="mt-24 mb-8">{t("detail.allSets")}</h4>
        {shown.flatMap((s) =>
          s.kind === "strength"
            ? [
                <div
                  key={s.workoutId}
                  className="card tight mb-8"
                  style={{ background: "var(--surface-2)" }}
                >
                  <div className="row between">
                    <button
                      className="link-btn"
                      style={{ padding: 0, minHeight: 30 }}
                      data-x="wo"
                      data-id={s.workoutId}
                    >
                      {date(s.date, {
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit",
                        year: "2-digit",
                      })}
                    </button>
                    {s.fix ? (
                      <>
                        <span className="badge warn" title={s.fix.note}>
                          {t("formFix.label")}
                        </span>
                        <span className="grow" />
                      </>
                    ) : null}
                    <span className="tiny dim">
                      {kind === "kg"
                        ? `e1RM ${w(s.best)} · ${f.volume(s.volume)}`
                        : t("detail.setsCount", { count: s.sets })}
                    </span>
                  </div>
                  <StrengthSets s={s} kind={kind} unit={model.settings.unit} />
                </div>,
              ]
            : [],
        )}
        {reversed.length > 8 && !showAll ? (
          <button
            className="btn btn-secondary btn-block"
            data-x="all"
            onClick={() => setShowAll(true)}
          >
            {t("detail.showAll", { count: reversed.length })}
          </button>
        ) : null}
      </>
    );
  };

  return (
    <Modal
      dialog={dialog.id}
      title={exercise.name}
      size="lg"
      foot={
        <>
          {live ? (
            <button
              className="btn btn-primary"
              data-x="add"
              onClick={() => {
                const current = workoutDraft.get();
                if (!current) return;
                workoutDraft.set(addExercises(current, contextOf(model), [exercise]));
                dialog.close();
                uiState.set({ ...uiState.get(), tab: "training" });
                toast(t("exercise.added", { name: exercise.name }), "success", { cat: "workout" });
              }}
            >
              <Icon name="plus" />
              {` ${t("detail.toWorkout")}`}
            </button>
          ) : null}
          <button
            className="btn btn-secondary"
            data-x="edit"
            onClick={async () => {
              const saved = await openExerciseForm(model, exercise);
              if (!saved) return;
              dialog.close();
              void openExerciseDetail(saved);
            }}
          >
            <Icon name="edit" />
            {` ${t("detail.edit")}`}
          </button>
          <button
            className="btn btn-danger-ghost"
            data-x="del"
            style={{ flex: "0 0 auto" }}
            aria-label={t("detail.delete")}
            onClick={() => deleteExercise(model, exercise, () => dialog.close())}
          >
            <Icon name="trash" />
          </button>
        </>
      }
    >
      <div className="row wrap">
        <span className={`badge cat-${exercise.category.replace(/\s+/g, "")}`}>
          {categoryLabel(t, exercise.category)}
        </span>
        <span className="badge">{equipmentLabel(t, exercise.equipment)}</span>
        {kind === "cardio" && exercise.category === "Cardio" ? (
          ""
        ) : (
          <span className="badge">{t(unitTypes[kind])}</span>
        )}
        {exercise.isCustom ? <span className="badge info">{t("detail.custom")}</span> : ""}
      </div>
      <div className="muscle-pick mt-12">
        {exercise.muscleGroups.length ? (
          exercise.muscleGroups.map((mg) => (
            <span key={mg} className="chip soft active" style={{ minHeight: 30 }}>
              {muscleLabel(t, mg)}
            </span>
          ))
        ) : (
          <span className="dim small">{t("detail.noMuscles")}</span>
        )}
      </div>
      <button
        className="card tight mt-12 pin-card"
        data-act="pinNoteEdit"
        data-id={id}
        onClick={async () => {
          const v = await promptDialog({
            title: t("pin.title"),
            label: t("pin.label", { name: exercise.name }),
            value: note,
            placeholder: t("pin.placeholder"),
          });
          if (v === null) return;
          const fields = model.exerciseFields.get(id) ?? {};
          void store.put(
            { ...fields, myNote: v.trim(), updatedAt: Date.now() },
            keyOf("exercises", id),
          );
          toast(v.trim() ? t("pin.saved") : t("pin.removed"), "success");
        }}
      >
        {note ? (
          <>
            <Icon name="note" size={13} style={{ ...smallIcon, flexShrink: 0 }} />{" "}
            <span className="bold">{t("pin.mine")}</span>
            {` ${note}`}
          </>
        ) : (
          <span className="dim">{t("pin.add")}</span>
        )}
      </button>
      {exercise.notes ? (
        <div className="card tight mt-12" style={{ background: "var(--surface-2)" }}>
          <span className="bold">{t("detail.tip")}</span>
          {` ${exercise.notes}`}
        </div>
      ) : null}
      {sessions.length && kind === "cardio" ? (
        cardioBody()
      ) : sessions.length ? (
        strengthBody()
      ) : (
        <div className="mt-16">
          <EmptyState icon="chart" title={t("detail.emptyTitle")} text={t("detail.emptyText")} />
        </div>
      )}
    </Modal>
  );
}

export const openExerciseDetail = (id: string) =>
  openDialog<string>((dialog) => <ExerciseDetail dialog={dialog} id={id} />);

type Draft = {
  name: string;
  category: Exercise["category"];
  equipment: Exercise["equipment"];
  defaultUnit: ExerciseUnit;
  cardioMode?: CardioMode;
  unilateral?: boolean;
  muscleGroups: Exercise["muscleGroups"];
  notes: string;
  aliases: string;
};

const formUnits = [
  ["kg", "form.unit.kg"],
  ["reps", "form.unit.reps"],
  ["sec", "form.unit.sec"],
  ["cardio", "form.unit.cardio"],
] as const;
const formModes = [
  ["dist", "form.mode.dist"],
  ["level", "form.mode.level"],
  ["time", "form.mode.time"],
] as const;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function ExerciseForm({
  dialog,
  model,
  exercise,
  name,
}: {
  dialog: Dialog<string>;
  model: Model;
  exercise: Exercise | null;
  name: string;
}) {
  const [d, setD] = useState<Draft>(() => ({
    name: exercise?.name ?? name,
    category: exercise?.category ?? "Push",
    equipment: exercise?.equipment ?? "Langhantel",
    defaultUnit: exercise?.defaultUnit ?? "kg",
    ...(exercise?.cardioMode ? { cardioMode: exercise.cardioMode } : {}),
    ...(exercise?.unilateral === undefined ? {} : { unilateral: exercise.unilateral }),
    muscleGroups: exercise ? [...exercise.muscleGroups] : [],
    notes: exercise?.notes ?? "",
    aliases: exercise ? exercise.aliases.join(", ") : "",
  }));
  const asExercise = (): Exercise =>
    exerciseOf(exercise?.id ?? "", { ...d, aliases: d.aliases, isCustom: true });
  const kind = kindOf(asExercise());
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch });

  const save = () => {
    const trimmed = d.name.trim();
    if (!trimmed) return toast(t("form.needName"), "warn");
    const dup = model.exercises.find(
      (x) => x.id !== exercise?.id && norm(x.name) === norm(trimmed),
    );
    if (dup) return toast(t("form.exists", { name: dup.name }), "warn");
    const id = exercise?.id ?? newId();
    const raw = exercise ? (model.exerciseFields.get(exercise.id) ?? {}) : {};
    const aliases = d.aliases
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    const now = Date.now();
    void store.put(
      {
        ...raw,
        name: trimmed,
        category: d.category,
        muscleGroups: d.muscleGroups,
        equipment: d.equipment,
        defaultUnit: d.defaultUnit,
        ...(d.cardioMode ? { cardioMode: d.cardioMode } : {}),
        notes: d.notes.trim(),
        aliases,
        isCustom: exercise ? exercise.isCustom : true,
        unilateral: isUnilateral(asExercise()),
        createdAt: typeof raw.createdAt === "number" ? raw.createdAt : now,
        updatedAt: now,
      },
      keyOf("exercises", id),
    );
    toast(exercise ? t("form.saved") : t("form.created", { name: trimmed }), "success");
    dialog.close(id);
  };

  return (
    <Modal
      dialog={dialog.id}
      title={exercise ? t("form.editTitle") : t("form.newTitle")}
      size="lg"
      foot={
        <>
          <button className="btn btn-secondary" data-x="cancel" onClick={() => dialog.close()}>
            {t("dialog.cancel")}
          </button>
          <button className="btn btn-primary" data-x="save" onClick={save}>
            {t("dialog.save")}
          </button>
        </>
      }
    >
      <div className="stack">
        <label className="field">
          <span>{t("form.name")}</span>
          <input
            className="input"
            data-f="name"
            value={d.name}
            placeholder={t("form.namePlaceholder")}
            autoComplete="off"
            onChange={(e) => set({ name: e.target.value })}
          />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>{t("form.category")}</span>
            <Dropdown
              className="select"
              ariaLabel={t("form.category")}
              value={d.category}
              options={categories}
              label={(c) => categoryLabel(t, c)}
              onChange={(category) => set({ category })}
            />
          </label>
          <label className="field">
            <span>{t("form.equipment")}</span>
            <Dropdown
              className="select"
              ariaLabel={t("form.equipment")}
              value={d.equipment}
              options={equipments}
              label={(c) => equipmentLabel(t, c)}
              onChange={(equipment) => set({ equipment })}
            />
          </label>
        </div>
        <div className="field">
          <span>{t("form.recording")}</span>
          <div className="seg">
            {formUnits.map(([k, l]) => (
              <button
                key={k}
                data-u={k}
                className={kind === k ? "active" : ""}
                onClick={() =>
                  set({
                    defaultUnit: k,
                    category:
                      k === "cardio"
                        ? "Cardio"
                        : d.category === "Cardio" && kind === "cardio"
                          ? "Full Body"
                          : d.category,
                  })
                }
              >
                {t(l)}
              </button>
            ))}
          </div>
        </div>
        {kind === "cardio" ? (
          <div className="field">
            <span>{t("form.cardioFields")}</span>
            <div className="seg">
              {formModes.map(([k, l]) => (
                <button
                  key={k}
                  data-cm={k}
                  className={cardioOf(asExercise()).mode === k ? "active" : ""}
                  onClick={() => set({ cardioMode: k })}
                >
                  {t(l)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="list">
          <div className="set-line">
            <div className="sl-main">
              <div className="sl-title">
                {t("form.unilateral")}
                <InfoBtn text={t("form.unilateralInfo")} />
              </div>
            </div>
            <label className="switch">
              <input
                ref={(el) => el?.setAttribute("switch", "")}
                type="checkbox"
                data-uni
                checked={isUnilateral(asExercise())}
                aria-label={t("form.unilateralShort")}
                onChange={(e) => set({ unilateral: e.target.checked })}
              />
              <span />
            </label>
          </div>
        </div>
        <div className="field">
          <span>{t("form.muscles")}</span>
          <div className="muscle-pick">
            {muscles.map((mg) => (
              <button
                key={mg}
                className={`chip soft ${d.muscleGroups.includes(mg) ? "active" : ""}`}
                data-m={mg}
                onClick={() =>
                  set({
                    muscleGroups: d.muscleGroups.includes(mg)
                      ? d.muscleGroups.filter((x) => x !== mg)
                      : [...d.muscleGroups, mg],
                  })
                }
              >
                {muscleLabel(t, mg)}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span>{t("form.tip")}</span>
          <textarea
            className="textarea"
            data-f="notes"
            placeholder={t("form.tipPlaceholder")}
            value={d.notes}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </label>
        <label className="field">
          <span>{t("form.aliases")}</span>
          <input
            className="input"
            data-f="aliases"
            value={d.aliases}
            placeholder={t("form.aliasesPlaceholder")}
            onChange={(e) => set({ aliases: e.target.value })}
          />
        </label>
      </div>
    </Modal>
  );
}

export const openExerciseForm = (model: Model, exercise: Exercise | null, name = "") =>
  openDialog<string>((dialog) => (
    <ExerciseForm dialog={dialog} model={model} exercise={exercise} name={name} />
  ));
