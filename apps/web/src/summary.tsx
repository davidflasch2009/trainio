import { scoreWeights, workoutScore, type Score } from "@trainio/core/analytics";
import { keyOf } from "@trainio/core/docs";
import { liveStats, type Draft } from "@trainio/core/draft";
import { kindOf } from "@trainio/core/exercises";
import { formatter, type Format } from "@trainio/core/format";
import { goalsOf, goalsReached, type Goal } from "@trainio/core/goals";
import { isObject } from "@trainio/core/json";
import { modelOf, type Model } from "@trainio/core/model";
import { cardioTotals, type RecordResult } from "@trainio/core/records";
import { saveWorkout } from "@trainio/core/save";
import { feature } from "@trainio/core/settings";
import { volumeReps, workoutOf, type Workout } from "@trainio/core/workouts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { nf } from "./charts.tsx";
import { confirmDialog, Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { confetti, vibrate } from "./feedback.ts";
import { Icon } from "./icons.tsx";
import { saveSettings, store, workoutDraft } from "./store.ts";
import { shareWorkout } from "./share.tsx";
import { toast } from "./toast.tsx";
import { countUp, Delta, goTab, language, motionFull, replay, smallIcon, t } from "./ui.tsx";
import { save, saveAsTemplate } from "./workout-actions.tsx";
import { contextOf } from "./workout-context.ts";

const ringLength = 2 * Math.PI * 52;

const goalLabel = (f: Format, goal: Goal) =>
  goal.type === "wr" ? `${goal.reps} × ${f.weight(goal.kg)}` : `${f.weight(goal.kg)} 1RM`;

function prLabel(f: Format, model: Model, r: RecordResult) {
  if (r.kind === "cardio") {
    const c = r.totals;
    return `${r.name} ${r.kmh ? `${nf(c.kmh, 1)} km/h` : r.km ? `${nf(c.km, c.km < 100 ? 2 : 1)} km` : f.duration(c.seconds)}`;
  }
  const b = r.bests;
  if (r.kind === "better" && r.weight && b.heavy)
    return `${r.name} ${f.weight(b.heavy.weight)} × ${b.heavy.reps}`;
  if (r.kind === "better" && r.e1rm && b.bestSet)
    return t("pr.e1rm", {
      name: r.name,
      weight: f.weight(b.best1),
      set: `${f.weight(b.bestSet.weight)} × ${b.bestSet.reps}`,
    });
  if (r.kind === "better" && r.reps)
    return t("pr.reps", {
      name:
        kindOf(model.exerciseById.get(r.exerciseId)) === "reps" && !b.bestWeight
          ? r.name
          : `${r.name} ${f.weight(b.bestWeight)} ×`,
      reps: b.bestReps,
    });
  return t("pr.volume", { name: r.name, volume: f.volume(b.volume) });
}

const improvements = (r: RecordResult) =>
  r.kind === "better"
    ? [
        r.weight && t("sum.imp.weight"),
        r.e1rm && t("sum.imp.e1rm"),
        r.volume && t("sum.imp.volume"),
        r.reps && t("sum.imp.reps"),
      ]
    : r.kind === "cardio"
      ? [r.duration && t("sum.imp.duration"), r.km && t("sum.imp.km"), r.kmh && t("sum.imp.kmh")]
      : [];

/** The score ring: fills and counts up; gold at 100, with confetti right after a workout. */
export function ScoreRing({
  score,
  celebrate,
  small = false,
  open,
  onToggle,
}: {
  score: Score;
  celebrate: boolean;
  small?: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const ring = useRef<HTMLButtonElement>(null);
  const settings = modelOf(store.docs()).settings;
  const [perfect, setPerfect] = useState(false);
  useEffect(() => {
    const root = ring.current;
    const fg = root?.querySelector<SVGElement>(".ring-fg");
    const num = root?.querySelector(".score-num");
    if (!root || !fg || !num) return undefined;
    const value = score.score;
    const draw = (v: number) => (fg.style.strokeDashoffset = String(ringLength * (1 - v / 100)));
    const finish = () => {
      draw(value);
      num.textContent = String(value);
      if (value < 100) return;
      setPerfect(true);
      if (!celebrate) return;
      const box = root.getBoundingClientRect();
      confetti(settings, {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        colors: [
          "#ffe9a8",
          "#f6bb2a",
          "#d38800",
          "#ffffff",
          getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
        ],
      });
      vibrate(settings, [30, 60, 90]);
    };
    fg.style.transition = "none";
    if (!motionFull(settings) || !(value > 0)) {
      finish();
      return undefined;
    }
    const share = value / 100;
    const duration = 1000 + 2400 * share * share;
    const ease = 2.2 + 1.3 * share;
    num.textContent = "0";
    draw(0);
    let start: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      start ??= now + 250;
      const p = Math.max(0, Math.min(1, (now - start) / duration));
      if (p >= 1) return finish();
      const v = value * (1 - (1 - p) ** ease);
      draw(v);
      num.textContent = String(Math.floor(v));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [score.score, celebrate, settings]);
  return (
    <button
      ref={ring}
      type="button"
      className={`score-ring${small ? " sm" : ""}${perfect ? ` perfect${motionFull(settings) ? " pop" : ""}` : ""}${open ? " open" : ""}`}
      data-act="scoreMore"
      data-score={score.score}
      aria-expanded={open}
      onClick={onToggle}
      aria-label={t("sum.scoreAria", { score: score.score })}
    >
      <svg viewBox="0 0 120 120">
        {perfect ? (
          <defs>
            <linearGradient id="scoreGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffe9a8" />
              <stop offset=".45" stopColor="#f6bb2a" />
              <stop offset="1" stopColor="#d38800" />
            </linearGradient>
          </defs>
        ) : null}
        <circle className="ring-bg" cx="60" cy="60" r="52" fill="none" strokeWidth="10" />
        <circle
          className="ring-fg"
          cx="60"
          cy="60"
          r="52"
          fill="none"
          strokeWidth="10"
          strokeDasharray={ringLength}
          style={{
            strokeDashoffset: String(ringLength),
            ...(perfect ? { stroke: "url(#scoreGold)" } : {}),
          }}
          data-len={ringLength}
        />
      </svg>
      <div className="score-mid">
        <b className="score-num">{score.score}</b>
      </div>
    </button>
  );
}

/** The toggle and the parts of the score under the ring. */
export function Breakdown({
  score,
  open,
  onToggle,
}: {
  score: Score;
  open: boolean;
  onToggle: () => void;
}) {
  const item = (key: keyof Score["parts"], label: string, why: string) => {
    const part = score.parts[key];
    const weight = scoreWeights[key];
    return part === null ? (
      <div className="sb-item na">
        <span>{label}</span>
        <b>–</b>
        <small>{why}</small>
      </div>
    ) : (
      <div className="sb-item">
        <span>{label}</span>
        <b>
          {Math.round(part * weight)}
          <small>{` / ${weight}`}</small>
        </b>
        <i style={{ "--p": `${Math.round(part * 100)}%` }} />
      </div>
    );
  };
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) replay(more.current, "fx-open");
  }, [open]);
  return (
    <>
      <button
        type="button"
        className={`score-toggle${open ? " open" : ""}`}
        data-act="scoreMore"
        aria-expanded={open}
        aria-label={t("sum.breakdownAria")}
        onClick={onToggle}
      >
        <Icon name="chevD" />
      </button>
      <div className="score-more" ref={more} hidden={!open}>
        <div className="score-bd">
          {item("progress", t("sum.progress"), t("sum.noCompare"))}
          {item("done", t("sum.done"), "")}
          {item("effort", t("sum.effort"), t("sum.noRpe"))}
          <div className="sb-item">
            <span>{t("sum.bonus")}</span>
            <b>{score.bonus ? `+${score.bonus}` : "0"}</b>
            <small>{score.prs ? t("sum.prs", { count: score.prs }) : t("sum.noPr")}</small>
          </div>
        </div>
        {score.scaled ? <p className="tiny faint center mt-8">{t("sum.scaled")}</p> : null}
      </div>
    </>
  );
}

type Tile = readonly [label: string, value: ReactNode, extra?: ReactNode];

function Summary({
  dialog,
  model,
  workout,
  draft,
  results,
  reached,
}: {
  dialog: Dialog<null>;
  model: Model;
  workout: Workout;
  draft: Draft;
  results: readonly RecordResult[];
  reached: readonly { goal: Goal; best: number }[];
}) {
  const f = formatter(language, model.settings.unit);
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const score = feature(model.settingsFields, "f_score")
    ? workoutScore(model.index, workout.id)
    : null;
  const prsOn = feature(model.settingsFields, "f_prs");
  const isCardio = (id: string) => kindOf(model.exerciseById.get(id)) === "cardio";
  const done = workout.entries
    .filter((e) => !isCardio(e.exerciseId))
    .flatMap((e) => e.sets.filter((s) => s.done && !s.warmup));
  const cardio = cardioTotals(
    workout.entries.filter((e) => isCardio(e.exerciseId)).flatMap((e) => e.sets),
  );
  const volume = done.reduce((sum, s) => sum + volumeReps(s) * s.weightKg, 0);
  const rpes = done.flatMap((s) => (s.rpe ? [s.rpe] : []));
  const real = prsOn
    ? results.filter((r) => r.kind === "better" || (r.kind === "cardio" && !r.first))
    : [];
  const firsts = prsOn
    ? results.filter((r) => (r.kind === "first" && !r.fix) || (r.kind === "cardio" && r.first))
    : [];
  const fixes = results.filter((r) => r.kind === "first" && r.fix);
  const before = model.index.rows.findLast(
    (r) =>
      r.id !== workout.id &&
      (workout.planId
        ? r.planId === workout.planId && r.planDayName === workout.planDayName
        : r.name === workout.name),
  );
  const tiles: Tile[] = [
    [t("sum.duration"), ""],
    ...(done.length || !cardio.count
      ? ([
          [
            t("sum.volume"),
            f.volume(volume),
            before ? (
              <em>
                <Delta current={volume} previous={before.volume} f={f} />
              </em>
            ) : null,
          ],
          [t("sum.sets"), done.length],
          ...(rpes.length
            ? [[t("sum.rpe"), nf(rpes.reduce((a, b) => a + b, 0) / rpes.length, 1)] as const]
            : []),
        ] satisfies Tile[])
      : []),
    ...(cardio.count
      ? ([
          [t("sum.cardio"), f.duration(cardio.seconds)],
          ...(cardio.km
            ? [[t("sum.distance"), `${nf(cardio.km, cardio.km < 100 ? 2 : 1)} km`] as const]
            : []),
          ...(cardio.kmh ? [[t("sum.speed"), `${nf(cardio.kmh, 1)} km/h`] as const] : []),
        ] satisfies Tile[])
      : []),
  ];
  const n = tiles.length;
  const minutes = workout.durationSec ? `${Math.round(workout.durationSec / 60)} min` : "–";
  tiles[0] = [t("sum.duration"), n === 3 ? minutes : f.duration(workout.durationSec)];

  useEffect(() => {
    const root = body.current;
    if (!root) return;
    for (const node of root.querySelectorAll(".sum-draw svg *"))
      node.setAttribute("pathLength", "1");
    if (motionFull(model.settings)) countUp(root.querySelectorAll(".pr-box b"), 900, 150);
  }, [model.settings]);

  const toggle = () => setOpen(!open);

  return (
    <Modal
      dialog={dialog.id}
      title={t("sum.title")}
      foot={
        <>
          <button
            className="btn btn-secondary"
            data-x="share"
            onClick={() => shareWorkout(model, workout)}
            aria-label={t("sum.share")}
            style={{ flex: "0 0 auto" }}
          >
            <Icon name="share" />
          </button>
          <button
            className="btn btn-secondary"
            data-x="tpl"
            onClick={() => void saveAsTemplate(model, draft)}
          >
            <Icon name="copy" />
            {` ${t("sum.asTemplate")}`}
          </button>
          <button className="btn btn-primary" data-x="ok" onClick={() => dialog.close()}>
            {t("wo.done")}
          </button>
        </>
      }
    >
      <div ref={body}>
        <div className="center" style={{ padding: "14px 0 4px" }}>
          {score ? (
            <ScoreRing score={score} celebrate open={open} onToggle={toggle} />
          ) : (
            <div className="sum-badge sum-draw">
              <Icon name={real.length ? "trophy" : "checkCircle"} />
            </div>
          )}
          <h2 className="mt-8">{workout.name || t("sum.untitled")}</h2>
          <p className="dim">
            {new Date(`${workout.date}T00:00`).toLocaleDateString(language, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
        </div>
        {score ? <Breakdown score={score} open={open} onToggle={toggle} /> : null}
        <div
          className={`pr-grid ${n === 3 ? "n3" : n % 2 ? "odd" : ""} sum-tiles mt-16 fx-stagger`}
        >
          {tiles.map(([label, value, extra]) => (
            <div key={label} className="pr-box">
              <span>{label}</span>
              <b>{value}</b>
              {extra}
            </div>
          ))}
        </div>
        {real.length ? (
          <>
            <h4 className="mt-24 mb-8">{t("sum.newPrs")}</h4>
            <div className="list sum-prs">
              {real.map((r, i) => (
                <div key={r.exerciseId} className="list-item pr-shine" style={{ "--i": i }}>
                  <span className="li-icon" style={{ color: "var(--accent-text)" }}>
                    <Icon name="trophy" />
                  </span>
                  <span className="li-main">
                    <span className="li-title">{prLabel(f, model, r)}</span>
                    <div className="li-sub">{improvements(r).filter(Boolean).join(" · ")}</div>
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}
        {reached.length ? (
          <>
            <h4 className="mt-24 mb-8">{t("sum.goals")}</h4>
            <div className="list">
              {reached.map(({ goal, best }) => (
                <div key={goal.id} className="list-item am-featured fx-up">
                  <span className="li-icon">
                    <Icon name="target" />
                  </span>
                  <span className="li-main">
                    <span className="li-title">
                      {`${model.exerciseById.get(goal.exerciseId)?.name ?? ""} ${goalLabel(f, goal)}`}
                    </span>
                    <div className="li-sub">
                      {goal.type === "wr"
                        ? t("sum.goalWr", { weight: f.weight(best), reps: goal.reps })
                        : t("sum.goalE1rm", { weight: f.weight(best, 1) })}
                    </div>
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}
        {fixes.length ? (
          <p className="dim small mt-16">
            <Icon name="refresh" size={13} style={smallIcon} />
            {` ${t("sum.fixes", { list: fixes.map((r) => r.name).join(", ") })}`}
          </p>
        ) : null}
        {firsts.length ? (
          <p className="dim small mt-16">
            {t("sum.firsts", { list: firsts.map((r) => r.name).join(", ") })}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** Saves the running workout with its records and, for a new one, shows what it achieved. */
export async function finishWorkout(model: Model) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const stats = liveStats(draft);
  const open = stats.total - stats.done;
  const ask = model.settings.finishConfirm;
  if (!stats.done) {
    const ok = await confirmDialog({
      title: t("fin.noneTitle"),
      text: t("fin.noneText"),
      okLabel: t("wo.save"),
    });
    if (!ok) return;
  } else if (ask === "always" || (ask === "open" && open)) {
    const ok = await confirmDialog({
      title: t(draft.editing ? "fin.saveTitle" : "fin.title"),
      text: open ? t("fin.open", { count: open }) : t("fin.allDone"),
      okLabel: t(draft.editing ? "wo.save" : "fin.ok"),
    });
    if (!ok) return;
  }
  const live = workoutDraft.get();
  if (!live) return;
  const result = saveWorkout(model, live, contextOf(model));
  await Promise.all([
    store.put(result.fields, keyOf("workouts", result.id)),
    ...result.records.map((r) => store.put(r.fields, keyOf("prs", r.id))),
    ...result.removes.map((id) => store.remove({ id: keyOf("prs", id) })),
  ]);
  save(null);
  goTab("start", "fx-zoom-out");
  if (live.editing) return toast(t("fin.updated"), "success");
  const workout = workoutOf(result.id, result.fields);
  if (!workout) return;
  const reached = goalsReached(goalsOf(model.settingsFields), workout, model.settings.e1rmFormula);
  if (reached.length) {
    const ids = new Set(reached.map((r) => r.goal.id));
    const goals = Array.isArray(model.settingsFields.goals) ? model.settingsFields.goals : [];
    const now = Date.now();
    await saveSettings({
      goals: goals.map((g) =>
        isObject(g) && typeof g.id === "string" && ids.has(g.id)
          ? Object.assign({}, g, { reachedAt: now })
          : g,
      ),
    });
  }
  const fresh = modelOf(store.docs());
  const f = formatter(language, fresh.settings.unit);
  void openDialog<null>((dialog) => (
    <Summary
      dialog={dialog}
      model={fresh}
      workout={workout}
      draft={live}
      results={result.results}
      reached={reached}
    />
  ));
  const real = feature(fresh.settingsFields, "f_prs")
    ? result.results.filter((r) => r.kind === "better" || (r.kind === "cardio" && !r.first))
    : [];
  if (reached.length || real.length) confetti(fresh.settings);
  reached.forEach(({ goal }, i) =>
    setTimeout(
      () =>
        toast(
          t("sum.goalToast", {
            label: `${fresh.exerciseById.get(goal.exerciseId)?.name ?? ""} ${goalLabel(f, goal)}`,
          }),
          "pr",
        ),
      300 + i * 900,
    ),
  );
  for (const [i, r] of real.slice(0, 4).entries())
    setTimeout(() => toast(t("sum.prToast", { label: prLabel(f, fresh, r) }), "pr"), 500 + i * 900);
}
