import { kmhValid, type Session, type StrengthSession } from "./analytics.ts";
import { formatClock, isoDate, parseDuration } from "./dates.ts";
import { isUnilateral, kindOf, type Exercise, type ExerciseKind } from "./exercises.ts";
import {
  efforts,
  hiitRounds,
  hiitState,
  type Effort,
  type HiitConfig,
  type HiitRun,
} from "./heart.ts";
import { isObject, text, type JsonObject } from "./json.ts";
import { parseRange, suggestion, weightStepKg, type Suggestion } from "./records.ts";
import type { Settings } from "./settings.ts";
import type { Template, TemplateExercise } from "./templates.ts";
import { fromUnit, parseNumber, toUnit } from "./units.ts";

export type SetKind = "drop" | "fail";

export type DraftSet = {
  uid: string;
  reps: number | null;
  repsR: number | null;
  weightKg: number | null;
  durationSec: number | null;
  durationSecR: number | null;
  distKm: number | null;
  level: number | null;
  rpe: number | null;
  done: boolean;
  doneAt: number | null;
  warmup: boolean;
  kind: SetKind | null;
  fix: boolean;
};

export type DraftEntry = {
  uid: string;
  exerciseId: string;
  exerciseName: string;
  uni: boolean;
  target: { sets: number; reps: string; restSec: number; notes: string; weightKg?: number | null };
  note: string;
  formFix: { note: string; at: number } | null;
  /** How hard a cardio entry felt, and its average pulse. */
  effort: Effort | null;
  hr: number | null;
  suggestion: Suggestion | null;
  sets: DraftSet[];
  extra: JsonObject;
};

export type Draft = {
  id: string;
  editing: JsonObject | null;
  name: string;
  planId: string | null;
  templateId: string | null;
  planDayName: string | null;
  date: string;
  startedAt: number;
  bodyWeightKg: number | null;
  notes: string;
  entries: DraftEntry[];
  selected: { entry: number; set: number } | null;
  /** The exercise opened by hand while the others stay collapsed. */
  open: number | null;
  /** The exercise the focus view shows. */
  focus: number | null;
  /** The running rest, and the set it leads to, as it was when the rest started. */
  rest: { endsAt: number; total: number; next: { name: string; set: number } | null } | null;
  /** The interval timer running for a cardio entry. */
  hiit: HiitRun | null;
};

export type DraftContext = {
  settings: Settings;
  exercise: (id: string) => Exercise | undefined;
  sessions: (exerciseId: string) => readonly Session[];
  now: number;
  newId: () => string;
};

const edit = (draft: Draft, change: (d: Draft) => void): Draft => {
  const next: Draft = JSON.parse(JSON.stringify(draft));
  change(next);
  return next;
};

const setUid = () => Math.random().toString(36).slice(2, 10);

/** A cardio section's typed value: minutes or mm:ss for the duration, a non-negative distance. */
export const cardioValue = (field: "durationSec" | "distKm" | "level", input: string) => {
  if (field === "durationSec") return parseDuration(input);
  const v = parseNumber(input);
  return v === null || (field === "distKm" && v < 0) ? null : v;
};
/** A duration as typed: whole minutes, else mm:ss. */
export const minutesText = (seconds: number | null) =>
  seconds === null ? "" : seconds % 60 ? formatClock(seconds) : String(Math.round(seconds / 60));

/** The sets that count: the warm-ups left out. */
export const workSets = (en: DraftEntry) => en.sets.filter((s) => !s.warmup);

/** The reps (or seconds) an entry aims for: its target, else the first set that has a value. */
export function goalReps(en: DraftEntry, kind: ExerciseKind) {
  if (en.target.reps) return en.target.reps.replace("-", "–");
  const s = workSets(en).find((x) => (kind === "sec" ? x.durationSec : x.reps) !== null);
  return s ? String(kind === "sec" ? s.durationSec : s.reps) : "–";
}

export const newSet = (from: Partial<DraftSet> = {}): DraftSet => ({
  uid: setUid(),
  reps: from.reps ?? null,
  repsR: from.repsR ?? null,
  weightKg: from.weightKg ?? null,
  durationSec: from.durationSec ?? null,
  durationSecR: from.durationSecR ?? null,
  distKm: from.distKm ?? null,
  level: from.level ?? null,
  rpe: from.rpe ?? null,
  done: false,
  doneAt: null,
  warmup: from.warmup ?? false,
  kind: from.kind ?? null,
  fix: false,
});

const kindIn = (ctx: DraftContext, exerciseId: string): ExerciseKind =>
  kindOf(ctx.exercise(exerciseId));

export const lastSession = (draft: Draft, ctx: DraftContext, exerciseId: string) =>
  ctx.sessions(exerciseId).findLast((s) => s.workoutId !== draft.id);

type Previous = {
  weight: number;
  reps: number;
  seconds: number;
  repsSides: [number, number];
  secondsSides: [number, number];
  sided: boolean;
};

const previousFor = (
  entry: DraftEntry,
  index: number,
  last: Session | undefined,
): Previous | null => {
  const set = entry.sets[index];
  if (!last || last.kind !== "strength" || !set || set.warmup) return null;
  const number = entry.sets.slice(0, index + 1).filter((s) => !s.warmup).length;
  const item = last.list[number - 1];
  if (!item) return null;
  return {
    weight: item.weight,
    reps: item.reps,
    seconds: item.seconds,
    repsSides: item.sides ?? [item.reps, item.reps],
    secondsSides: item.secondsSides ?? [item.seconds, item.seconds],
    sided: Boolean(item.sides),
  };
};

export type Hints = {
  weightKg: number | null;
  count: number | null;
  countR: number | null;
  durationSec: number | null;
  distKm: number | null;
  level: number | null;
};

export function hintsFor(
  draft: Draft,
  ctx: DraftContext,
  entryIndex: number,
  setIndex: number,
): Hints {
  const entry = draft.entries[entryIndex];
  const set = entry?.sets[setIndex];
  const none: Hints = {
    weightKg: null,
    count: null,
    countR: null,
    durationSec: null,
    distKm: null,
    level: null,
  };
  if (!entry || !set) return none;
  const last = ctx.settings.showLast ? lastSession(draft, ctx, entry.exerciseId) : undefined;
  const kind = kindIn(ctx, entry.exerciseId);
  if (kind === "cardio") {
    const previous = last?.kind === "cardio" ? last.list[setIndex] : undefined;
    const targetMinutes = parseNumber(entry.target.reps) ?? 0;
    return {
      ...none,
      durationSec:
        previous?.seconds ||
        (setIndex === 0 && targetMinutes > 0 ? Math.round(targetMinutes * 60) : null),
      distKm: previous?.km || null,
      level: previous?.level ?? null,
    };
  }
  const previous = previousFor(entry, setIndex, last);
  const [left, right] = previous
    ? kind === "sec"
      ? previous.secondsSides
      : previous.repsSides
    : [null, null];
  const current = kind === "sec" ? set.durationSec : set.reps;
  const low = parseRange(entry.target.reps)?.[0] ?? null;
  return {
    ...none,
    weightKg: previous?.weight || null,
    count: left || low,
    countR: current ?? (right || left || null),
  };
}

export function entryFor(
  exercise: Exercise,
  target: Partial<TemplateExercise>,
  ctx: DraftContext,
): DraftEntry {
  const { settings } = ctx;
  const sessions = ctx.sessions(exercise.id);
  const last = sessions.at(-1);
  const base = {
    uid: ctx.newId(),
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    note: "",
    formFix: null,
    effort: null,
    hr: null,
    extra: {},
  };
  if (kindOf(exercise) === "cardio") {
    const previous = last?.kind === "cardio" ? last.list : [];
    const count = Math.max(1, previous.length);
    return {
      ...base,
      uni: false,
      target: { sets: count, reps: target.reps ?? "", restSec: 0, notes: target.notes ?? "" },
      suggestion: null,
      sets: Array.from({ length: count }, (_, i) => {
        const p = previous[i];
        return settings.prefill && p
          ? newSet({ durationSec: p.seconds || null, distKm: p.km || null, level: p.level })
          : newSet();
      }),
    };
  }
  const count = target.sets || 3;
  const strength = sessions.filter((s): s is StrengthSession => s.kind === "strength");
  const reps = target.reps ?? "";
  const suggested =
    reps && settings.suggest && kindOf(exercise) === "kg"
      ? suggestion(
          strength,
          { sets: count, reps },
          weightStepKg(exercise, fromUnit(settings.weightSteps, settings.unit)),
        )
      : null;
  const low = parseRange(reps)?.[0] ?? null;
  const uni = target.uni ?? isUnilateral(exercise);
  const lastStrength = last?.kind === "strength" ? last : undefined;
  return {
    ...base,
    uni,
    target: {
      sets: count,
      reps,
      restSec: target.restSec || settings.defaultRestSec,
      notes: target.notes ?? "",
    },
    suggestion: suggested,
    sets: Array.from({ length: count }, (_, i) => {
      if (!settings.prefill) return newSet();
      const p = lastStrength ? (lastStrength.list[i] ?? lastStrength.list.at(-1)) : undefined;
      if (kindOf(exercise) === "sec")
        return newSet({
          durationSec: (p ? (p.secondsSides?.[0] ?? p.seconds) : low) || null,
          durationSecR: uni && p?.secondsSides ? p.secondsSides[1] || null : null,
          weightKg: p?.weight || null,
        });
      if (suggested?.type === "up")
        return newSet({ weightKg: suggested.weightKg, reps: suggested.reps });
      if (p)
        return newSet({
          weightKg: p.weight || null,
          reps: (p.sides ? p.sides[0] : p.reps) || low,
          repsR: uni && p.sides ? p.sides[1] || null : null,
        });
      return newSet({ reps: low });
    }),
  };
}

const firstOpen = (draft: Draft) => {
  for (const [entry, e] of draft.entries.entries()) {
    const set = e.sets.findIndex((s) => !s.done);
    if (set >= 0) return { entry, set };
  }
  return null;
};

export const autoSelect = (draft: Draft): Draft => ({ ...draft, selected: firstOpen(draft) });

export function startDraft(
  from: { template: Template; planId: string | null } | { name: string },
  ctx: DraftContext,
  bodyWeightKg: number | null,
): Draft {
  const template = "template" in from ? from.template : null;
  const entries = (template?.exercises ?? []).flatMap((x) => {
    const exercise = ctx.exercise(x.exerciseId);
    return exercise ? [entryFor(exercise, x, ctx)] : [];
  });
  return autoSelect({
    id: ctx.newId(),
    editing: null,
    name: template ? template.name : "name" in from ? from.name : "",
    planId: "planId" in from ? from.planId : null,
    templateId: template?.id ?? null,
    planDayName: template?.name ?? null,
    date: isoDate(new Date(ctx.now)),
    startedAt: ctx.now,
    bodyWeightKg,
    notes: "",
    entries,
    selected: null,
    open: null,
    focus: null,
    rest: null,
    hiit: null,
  });
}

const numberOr = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function elapsedSeconds(draft: Draft, now: number) {
  const { editing, startedAt } = draft;
  if (!editing) return Math.max(0, Math.floor((now - startedAt) / 1000));
  const saved = numberOr(editing.durationSec);
  if (saved !== null && saved > 0) return saved;
  const end = numberOr(editing.endedAt) ?? startedAt;
  return Math.max(0, Math.round((end - startedAt) / 1000));
}

export function draftFromWorkout(
  id: string,
  fields: JsonObject,
  mode: "edit" | "repeat",
  ctx: DraftContext,
): Draft {
  const editing = mode === "edit";
  const entries = (Array.isArray(fields.entries) ? fields.entries.filter(isObject) : []).map(
    (en): DraftEntry => {
      const exerciseId = text(en.exerciseId);
      const sets = Array.isArray(en.sets) ? en.sets.filter(isObject) : [];
      const {
        exerciseId: _id,
        exerciseName: _name,
        note: _note,
        uni: _uni,
        sets: _sets,
        formFix,
        effort,
        hr,
        ...extra
      } = en;
      const fix = formFix !== undefined && isObject(formFix) ? formFix : null;
      return {
        uid: ctx.newId(),
        exerciseId,
        exerciseName: ctx.exercise(exerciseId)?.name ?? text(en.exerciseName),
        uni:
          en.uni === true ||
          sets.some((s) => numberOr(s.repsR) !== null || numberOr(s.durationSecR) !== null),
        target: { sets: sets.length, reps: "", restSec: ctx.settings.defaultRestSec, notes: "" },
        note: text(en.note),
        formFix: editing && fix ? { note: text(fix.note), at: numberOr(fix.at) ?? 0 } : null,
        effort: editing ? (efforts.find((e) => e === effort) ?? null) : null,
        hr: editing ? numberOr(hr) : null,
        suggestion: null,
        extra: editing ? extra : {},
        sets: sets.map((s) => {
          const set = newSet({
            reps: numberOr(s.reps),
            repsR: numberOr(s.repsR),
            weightKg: numberOr(s.weightKg),
            durationSec: numberOr(s.durationSec),
            durationSecR: numberOr(s.durationSecR),
            distKm: numberOr(s.distKm),
            level: numberOr(s.level),
            rpe: editing ? numberOr(s.rpe) : null,
            warmup: s.warmup === true,
            kind: s.kind === "drop" || s.kind === "fail" ? s.kind : null,
          });
          if (!editing) return set;
          return Object.assign(set, {
            done: s.done !== false,
            doneAt: numberOr(s.doneAt),
            fix: s.fix === true,
          });
        }),
      };
    },
  );
  const name = text(fields.name) || text(fields.planDayName);
  return autoSelect({
    id: editing ? id : ctx.newId(),
    editing: editing ? fields : null,
    name,
    planId: text(fields.planId) || null,
    templateId: editing ? text(fields.templateId) || null : null,
    planDayName: text(fields.planDayName) || null,
    date: editing ? text(fields.date) : isoDate(new Date(ctx.now)),
    startedAt: editing ? (numberOr(fields.startedAt) ?? ctx.now) : ctx.now,
    bodyWeightKg: editing ? numberOr(fields.bodyWeightKg) : null,
    notes: editing ? text(fields.notes) : "",
    entries,
    selected: null,
    open: null,
    focus: null,
    rest: null,
    hiit: null,
  });
}

const nextOpenAfter = (draft: Draft, entry: number, set: number) => {
  const n = draft.entries.length;
  for (let k = 0; k < n; k++) {
    const e = (entry + k) % n;
    const sets = draft.entries[e]?.sets ?? [];
    const from = k === 0 ? set + 1 : 0;
    for (let i = from; i < sets.length; i++) if (!sets[i]?.done) return { entry: e, set: i };
    if (k === 0) for (let i = 0; i < set; i++) if (!sets[i]?.done) return { entry: e, set: i };
  }
  return null;
};

export type Completion =
  | { draft: Draft; problem: null; restSec: number; allDone: boolean; exerciseDone: boolean }
  | { draft: Draft; problem: "duration" | "weight" | "reps" | "seconds" };

export function completeSet(
  draft: Draft,
  ctx: DraftContext,
  entryIndex: number,
  setIndex: number,
): Completion {
  const before = draft.entries[entryIndex]?.sets[setIndex];
  if (!before) return { draft, problem: null, restSec: 0, allDone: false, exerciseDone: false };
  if (before.done)
    return {
      draft: edit(draft, (d) => {
        const s = d.entries[entryIndex]?.sets[setIndex];
        if (s) Object.assign(s, { done: false, doneAt: null });
        d.selected = { entry: entryIndex, set: setIndex };
      }),
      problem: null,
      restSec: 0,
      allDone: false,
      exerciseDone: false,
    };
  const hints = hintsFor(draft, ctx, entryIndex, setIndex);
  const entryId = draft.entries[entryIndex]?.exerciseId ?? "";
  const kind = kindIn(ctx, entryId);
  const { settings } = ctx;
  let problem: "duration" | "weight" | "reps" | "seconds" | null = null;
  const next = edit(draft, (d) => {
    const en = d.entries[entryIndex];
    const s = en?.sets[setIndex];
    if (!en || !s) return;
    if (kind === "cardio") {
      s.durationSec ??= hints.durationSec;
      s.distKm ??= hints.distKm;
      s.level ??= hints.level;
      if (!s.durationSec && !s.distKm) problem = "duration";
    } else {
      s.weightKg ??= hints.weightKg;
      const key = kind === "sec" ? "durationSec" : "reps";
      const keyR = kind === "sec" ? "durationSecR" : "repsR";
      s[key] ??= hints.count;
      if (en.uni) s[keyR] ??= hints.countR ?? s[key];
      if (kind === "kg" && s.weightKg === null) problem = "weight";
      else if ((s[key] ?? 0) < 1) problem = kind === "sec" ? "seconds" : "reps";
    }
    if (problem) {
      d.selected = { entry: entryIndex, set: setIndex };
      return;
    }
    s.done = true;
    s.doneAt = ctx.now;
    d.selected = nextOpenAfter(d, entryIndex, setIndex);
    const exerciseDone = en.sets.every((x) => x.done);
    if (d.open === entryIndex && exerciseDone) d.open = null;
    d.focus = exerciseDone && settings.autoScroll && d.selected ? d.selected.entry : entryIndex;
    const following = en.sets[setIndex + 1];
    if (
      settings.carryNext &&
      following &&
      !following.done &&
      !following.warmup &&
      !s.warmup &&
      kind !== "cardio"
    ) {
      const hint = hintsFor(d, ctx, entryIndex, setIndex + 1);
      const key = kind === "sec" ? "durationSec" : "reps";
      const keyR = kind === "sec" ? "durationSecR" : "repsR";
      const previous = previousFor(en, setIndex + 1, lastSession(d, ctx, en.exerciseId));
      if (following.weightKg === null && !hint.weightKg) following.weightKg = s.weightKg;
      const previousCount = previous ? (kind === "sec" ? previous.seconds : previous.reps) : 0;
      if (following[key] === null && !previousCount) {
        following[key] = s[key];
        if (s[keyR] !== null && following[keyR] === null) following[keyR] = s[keyR];
      }
    }
  });
  if (problem) return { draft: next, problem };
  const entry = next.entries[entryIndex];
  const set = entry?.sets[setIndex];
  const allDone = next.entries.every((e) => e.sets.every((s) => s.done));
  const exerciseDone = entry?.sets.every((s) => s.done) ?? false;
  let restSec = 0;
  if (entry && set && !allDone && !next.editing && settings.autoRest && kind !== "cardio") {
    const normal = entry.target.restSec || settings.defaultRestSec;
    restSec = set.warmup
      ? settings.restWarmSec === "same"
        ? normal
        : Math.min(settings.restWarmSec || 60, normal)
      : normal;
    const upcoming = next.selected
      ? next.entries[next.selected.entry]?.sets[next.selected.set]
      : undefined;
    if (upcoming?.kind === "drop" && !upcoming.done && settings.restDropSec !== "normal")
      restSec = settings.restDropSec || 0;
  }
  return {
    draft: restSec > 0 ? startRest(next, restSec, ctx.now) : next,
    problem: null,
    restSec,
    allDone,
    exerciseDone,
  };
}

export function startRest(draft: Draft, seconds: number, now: number): Draft {
  if (seconds <= 0) return draft;
  const sel = draft.selected;
  const entry = sel && draft.entries[sel.entry];
  const next = sel && entry ? { name: entry.exerciseName, set: sel.set + 1 } : null;
  return { ...draft, rest: { endsAt: now + seconds * 1000, total: seconds, next } };
}

export const adjustRest = (draft: Draft, delta: number, now: number): Draft =>
  draft.rest
    ? {
        ...draft,
        rest: {
          ...draft.rest,
          endsAt: Math.max(now, draft.rest.endsAt + delta * 1000),
          total: Math.max(draft.rest.total + delta, 5),
        },
      }
    : draft;

export const stopRest = (draft: Draft): Draft => ({ ...draft, rest: null });

export const restLeft = (draft: Draft, now: number) =>
  draft.rest ? Math.min(draft.rest.total, (draft.rest.endsAt - now) / 1000) : null;

type SetField =
  | "weightKg"
  | "reps"
  | "repsR"
  | "durationSec"
  | "durationSecR"
  | "distKm"
  | "level"
  | "rpe";

export const setValue = (
  draft: Draft,
  entryIndex: number,
  setIndex: number,
  field: SetField,
  value: number | null,
) =>
  edit(draft, (d) => {
    const s = d.entries[entryIndex]?.sets[setIndex];
    if (s) s[field] = value;
  });

/** One step up or down; odd values (e.g. converted from lb) snap to the grid first. */
export function stepOnGrid(value: number, direction: 1 | -1, step: number) {
  const k = value / step;
  const onGrid = Math.abs(k - Math.round(k)) < 1e-6;
  const next = onGrid
    ? value + direction * step
    : (direction > 0 ? Math.ceil(k) : Math.floor(k)) * step;
  return Math.max(0, Math.round(next * 100) / 100);
}

export function stepValue(
  draft: Draft,
  ctx: DraftContext,
  entryIndex: number,
  setIndex: number,
  field: "weightKg" | "count" | "countR",
  direction: 1 | -1,
) {
  const entry = draft.entries[entryIndex];
  const set = entry?.sets[setIndex];
  if (!entry || !set) return draft;
  const previous = previousFor(entry, setIndex, lastSession(draft, ctx, entry.exerciseId));
  const { unit, weightSteps } = ctx.settings;
  if (field === "weightKg") {
    const current = toUnit(set.weightKg ?? (previous?.weight || 0), unit);
    const next = stepOnGrid(current, direction, weightSteps);
    return setValue(draft, entryIndex, setIndex, "weightKg", fromUnit(next, unit));
  }
  const sec = kindIn(ctx, entry.exerciseId) === "sec";
  const key = sec
    ? field === "countR"
      ? "durationSecR"
      : "durationSec"
    : field === "countR"
      ? "repsR"
      : "reps";
  const base = sec ? set.durationSec : set.reps;
  const sides: [number, number] = previous
    ? sec
      ? previous.secondsSides
      : previous.repsSides
    : [0, 0];
  const current =
    set[key] ?? (field === "countR" && base !== null ? base : sides[field === "countR" ? 1 : 0]);
  return setValue(
    draft,
    entryIndex,
    setIndex,
    key,
    Math.max(0, current + direction * (sec ? 5 : 1)),
  );
}

/** Fills the set's empty fields from last time; false when there is nothing to fill. */
function fillIn(en: DraftEntry, index: number, last: Session | undefined, kind: ExerciseKind) {
  const s = en.sets[index];
  if (!s || s.done) return false;
  if (kind === "cardio") {
    const p = last?.kind === "cardio" ? last.list[index] : undefined;
    if (!p) return false;
    const before = [s.durationSec, s.distKm, s.level].join();
    if (s.durationSec === null && p.seconds) s.durationSec = p.seconds;
    if (s.distKm === null && p.km) s.distKm = p.km;
    if (s.level === null && p.level !== null) s.level = p.level;
    return [s.durationSec, s.distKm, s.level].join() !== before;
  }
  const p = previousFor(en, index, last);
  if (!p) return false;
  const key = kind === "sec" ? "durationSec" : "reps";
  const keyR = kind === "sec" ? "durationSecR" : "repsR";
  const [left, right] = kind === "sec" ? p.secondsSides : p.repsSides;
  const countEmpty = s[key] === null && Boolean(left);
  const weightEmpty = s.weightKg === null && (Boolean(p.weight) || kind === "kg");
  if (!countEmpty && !weightEmpty) return false;
  if (weightEmpty) s.weightKg = p.weight || 0;
  s[key] ??= left || null;
  if (en.uni && p.sided) s[keyR] ??= right || null;
  return true;
}

/** Fills the open sets of an entry (or only `setIndex`) from last time. */
export function fillFromLast(
  draft: Draft,
  ctx: DraftContext,
  entryIndex: number,
  setIndex?: number,
) {
  let filled = 0;
  const next = edit(draft, (d) => {
    const en = d.entries[entryIndex];
    if (!en) return;
    const last = lastSession(d, ctx, en.exerciseId);
    const kind = kindIn(ctx, en.exerciseId);
    for (const i of en.sets.keys())
      if ((setIndex === undefined || i === setIndex) && fillIn(en, i, last, kind)) filled++;
    if (setIndex !== undefined && filled) d.selected = { entry: entryIndex, set: setIndex };
  });
  return { draft: next, filled };
}

/** Which sets of an entry last time could fill, for the fill buttons. */
export function fillable(draft: Draft, ctx: DraftContext, entryIndex: number) {
  const en = draft.entries[entryIndex];
  if (!en) return [];
  const copy: DraftEntry = JSON.parse(JSON.stringify(en));
  const last = lastSession(draft, ctx, en.exerciseId);
  const kind = kindIn(ctx, en.exerciseId);
  return en.sets.map((_, i) => fillIn(copy, i, last, kind));
}

const entryEdit = (draft: Draft, entryIndex: number, change: (e: DraftEntry, d: Draft) => void) =>
  edit(draft, (d) => {
    const e = d.entries[entryIndex];
    if (e) change(e, d);
  });

export const addSet = (draft: Draft, ctx: DraftContext, entryIndex: number) =>
  entryEdit(draft, entryIndex, (e, d) => {
    const last =
      kindIn(ctx, e.exerciseId) === "cardio" ? undefined : e.sets.findLast((s) => !s.warmup);
    e.sets.push(
      newSet(
        last
          ? {
              reps: last.reps,
              repsR: last.repsR,
              weightKg: last.weightKg,
              durationSec: last.durationSec,
              durationSecR: last.durationSecR,
            }
          : {},
      ),
    );
    d.selected = { entry: entryIndex, set: e.sets.length - 1 };
    d.focus = entryIndex;
  });

export const addDropSet = (draft: Draft, ctx: DraftContext, entryIndex: number) =>
  entryEdit(draft, entryIndex, (e, d) => {
    const last = e.sets.findLast((s) => !s.warmup);
    const { unit, weightSteps } = ctx.settings;
    const kg = last?.weightKg;
    const weightKg = kg
      ? fromUnit(
          Math.max(0, Math.floor((toUnit(kg, unit) * 0.8) / weightSteps) * weightSteps),
          unit,
        )
      : null;
    e.sets.push(newSet({ weightKg, durationSec: last?.durationSec ?? null, kind: "drop" }));
    d.selected = { entry: entryIndex, set: e.sets.length - 1 };
    d.focus = entryIndex;
  });

export const setKind = (
  draft: Draft,
  entryIndex: number,
  setIndex: number,
  kind: "normal" | "warmup" | SetKind,
) =>
  entryEdit(draft, entryIndex, (e) => {
    const s = e.sets[setIndex];
    if (!s) return;
    s.warmup = kind === "warmup";
    s.kind = kind === "drop" || kind === "fail" ? kind : null;
    if (s.warmup) s.fix = false;
  });

export const toggleSetFix = (draft: Draft, entryIndex: number, setIndex: number) =>
  entryEdit(draft, entryIndex, (e) => {
    const s = e.sets[setIndex];
    if (s && !s.warmup) s.fix = !s.fix;
  });

export const fillWeight = (draft: Draft, entryIndex: number, setIndex: number) =>
  entryEdit(draft, entryIndex, (e) => {
    const weight = e.sets[setIndex]?.weightKg ?? null;
    if (weight !== null) for (const s of e.sets) if (!s.done && !s.warmup) s.weightKg = weight;
  });

export const duplicateSet = (draft: Draft, entryIndex: number, setIndex: number) =>
  entryEdit(draft, entryIndex, (e) => {
    const s = e.sets[setIndex];
    if (s) e.sets.splice(setIndex + 1, 0, { ...s, uid: setUid(), done: false, doneAt: null });
  });

export const deleteSet = (draft: Draft, entryIndex: number, setIndex: number) =>
  autoSelect(entryEdit(draft, entryIndex, (e) => void e.sets.splice(setIndex, 1)));

/** Puts a deleted set back at its place, as long as its exercise is still in the workout. */
export const restoreSet = (draft: Draft, entryUid: string, setIndex: number, set: DraftSet) =>
  entryEdit(
    draft,
    draft.entries.findIndex((e) => e.uid === entryUid),
    (e) => void e.sets.splice(Math.min(setIndex, e.sets.length), 0, set),
  );

export function addWarmups(draft: Draft, ctx: DraftContext, entryIndex: number) {
  const entry = draft.entries[entryIndex];
  if (!entry) return { draft, added: 0, problem: null };
  const exercise = ctx.exercise(entry.exerciseId);
  const last = lastSession(draft, ctx, entry.exerciseId);
  const target =
    entry.sets.find((s) => !s.warmup)?.weightKg || (last?.kind === "strength" ? last.maxWeight : 0);
  if (!target) return { draft, added: 0, problem: "noWeight" as const };
  const { settings } = ctx;
  const bar = exercise?.equipment === "Langhantel" ? settings.barKg : 0;
  const step = fromUnit(settings.weightSteps, settings.unit);
  const scheme: (readonly [number, number])[] = [
    ...(bar && settings.warmupBar ? [[0, 10] as const] : []),
    ...[...settings.warmupSteps]
      .sort((a, b) => a[0] - b[0])
      .map(([pct, reps]) => [pct / 100, reps] as const),
  ];
  const sets: DraftSet[] = [];
  for (const [share, reps] of scheme) {
    const kg = share === 0 ? bar : Math.max(bar, Math.round((target * share) / step) * step);
    if (kg >= target || sets.some((s) => s.weightKg === kg)) continue;
    if (share === 0 && target - bar < 10) continue;
    sets.push(newSet({ weightKg: kg, reps, warmup: true }));
  }
  if (!sets.length) return { draft, added: 0, problem: "tooLight" as const };
  const next = autoSelect(
    entryEdit(draft, entryIndex, (e) => {
      const warm = e.sets.filter((s) => s.warmup);
      if (warm.length && warm.every((s) => !s.done)) e.sets = e.sets.filter((s) => !s.warmup);
      e.sets.unshift(...sets);
    }),
  );
  return { draft: next, added: sets.length, problem: null };
}

export const toggleUnilateral = (draft: Draft, entryIndex: number) =>
  entryEdit(draft, entryIndex, (e) => {
    e.uni = !e.uni;
    if (!e.uni) for (const s of e.sets) Object.assign(s, { repsR: null, durationSecR: null });
  });

export const setFormFix = (draft: Draft, entryIndex: number, note: string | null, now: number) =>
  entryEdit(draft, entryIndex, (e) => {
    e.formFix = note === null ? null : { note: note.trim(), at: now };
    if (note !== null) e.suggestion = null;
  });

export const setEntryNote = (draft: Draft, entryIndex: number, note: string) =>
  entryEdit(draft, entryIndex, (e) => void (e.note = note.trim()));

export const setEntryRest = (draft: Draft, entryIndex: number, seconds: number) =>
  entryEdit(draft, entryIndex, (e) => void (e.target.restSec = Math.round(seconds)));

export const addExercises = (draft: Draft, ctx: DraftContext, exercises: readonly Exercise[]) =>
  autoSelect(
    edit(draft, (d) => {
      for (const exercise of exercises)
        d.entries.push(entryFor(exercise, { sets: ctx.settings.defSets }, ctx));
    }),
  );

export const replaceExercise = (
  draft: Draft,
  ctx: DraftContext,
  entryIndex: number,
  exercise: Exercise,
) =>
  autoSelect(
    entryEdit(draft, entryIndex, (e, d) => {
      const fresh = entryFor(exercise, { ...e.target, sets: e.sets.length }, ctx);
      d.entries[entryIndex] = { ...fresh, target: { ...e.target }, note: e.note };
    }),
  );

export const moveEntry = (draft: Draft, entryIndex: number, to: number) =>
  edit(draft, (d) => {
    const at = (i: number | null) => (i === null ? undefined : d.entries[i]);
    const open = at(d.open);
    const focus = at(d.focus);
    const [moved] = d.entries.splice(entryIndex, 1);
    if (moved) d.entries.splice(Math.max(0, Math.min(to, d.entries.length)), 0, moved);
    d.open = open ? d.entries.indexOf(open) : null;
    d.focus = focus ? d.entries.indexOf(focus) : null;
  });

export const removeEntry = (draft: Draft, entryIndex: number) =>
  autoSelect(
    edit(draft, (d) => {
      d.entries.splice(entryIndex, 1);
      d.open = null;
    }),
  );

export type Goal = {
  sets: number;
  low: number;
  high: number | null;
  weightKg: number | null;
  restSec: number;
  note: string;
  /** Also write the reps and weight into every open work set. */
  apply: boolean;
};

/** Sets the target of an entry: adds or drops open work sets and, if asked, fills the open ones. */
export const applyGoal = (draft: Draft, ctx: DraftContext, entryIndex: number, goal: Goal) =>
  autoSelect(
    entryEdit(draft, entryIndex, (e) => {
      const sec = kindIn(ctx, e.exerciseId) === "sec";
      const work = e.sets.filter((s) => !s.warmup);
      const model = work.at(-1);
      for (let i = work.length; i < goal.sets; i++)
        e.sets.push(
          newSet(
            model
              ? {
                  reps: model.reps,
                  repsR: model.repsR,
                  weightKg: model.weightKg,
                  durationSec: model.durationSec,
                  durationSecR: model.durationSecR,
                }
              : {},
          ),
        );
      let remove = work.length - goal.sets;
      for (let i = e.sets.length - 1; i >= 0 && remove > 0; i--)
        if (!e.sets[i]?.warmup && !e.sets[i]?.done) {
          e.sets.splice(i, 1);
          remove--;
        }
      e.target = {
        ...e.target,
        sets: goal.sets,
        reps: goal.high ? `${goal.low}-${goal.high}` : String(goal.low || ""),
        restSec: goal.restSec,
        weightKg: goal.weightKg,
      };
      e.note = goal.note;
      if (!goal.apply) return;
      for (const s of e.sets) {
        if (s.done || s.warmup) continue;
        if (goal.weightKg !== null) s.weightKg = goal.weightKg;
        if (!goal.low) continue;
        if (sec) s.durationSec = goal.low;
        else s.reps = goal.low;
        if (e.uni && sec) s.durationSecR = goal.low;
        else if (e.uni) s.repsR = goal.low;
      }
    }),
  );

/** The weight an entry aims for: its goal, the suggested increase, else its first weighted work set. */
export function goalWeight(en: DraftEntry) {
  if (en.target.weightKg !== undefined && en.target.weightKg !== null) return en.target.weightKg;
  if (en.suggestion?.weightKg) return en.suggestion.weightKg;
  return en.sets.find((s) => !s.warmup && s.weightKg !== null)?.weightKg ?? null;
}

/** The set the plate calculator opens on: the first open set of the entry (or of the selected or first weighted entry). */
export function plateTarget(draft: Draft, ctx: DraftContext, entryIndex?: number) {
  const weighted = (i: number) => kindIn(ctx, draft.entries[i]?.exerciseId ?? "") === "kg";
  const open = (i: number) => draft.entries[i]?.sets.some((s) => !s.done) ?? false;
  const sel = draft.selected?.entry;
  const ei =
    entryIndex ??
    (sel !== undefined && weighted(sel) && open(sel)
      ? sel
      : draft.entries.findIndex((_, i) => weighted(i) && open(i)));
  const sets = draft.entries[ei]?.sets;
  if (!sets?.length || !weighted(ei)) return null;
  const si = sets.findIndex((s) => !s.done);
  return { entry: ei, set: si < 0 ? sets.length - 1 : si };
}

/** A set's weight as its field shows it: entered, else last time, the goal, or the set before. */
export function plateWeight(draft: Draft, ctx: DraftContext, entryIndex: number, setIndex: number) {
  const en = draft.entries[entryIndex];
  const s = en?.sets[setIndex];
  if (!en || !s) return { kg: null, from: null };
  if (s.weightKg !== null) return { kg: s.weightKg, from: "set" as const };
  const last = hintsFor(draft, ctx, entryIndex, setIndex).weightKg;
  if (last) return { kg: last, from: "last" as const };
  const goal = s.warmup ? null : goalWeight(en);
  if (goal) return { kg: goal, from: "goal" as const };
  const before = en.sets
    .slice(0, setIndex)
    .findLast((x) => x.weightKg !== null && x.warmup === s.warmup)?.weightKg;
  return before === undefined || before === null
    ? { kg: null, from: null }
    : { kg: before, from: "prev" as const };
}

export const setEffort = (draft: Draft, entryIndex: number, effort: Effort) =>
  entryEdit(draft, entryIndex, (e) => void (e.effort = e.effort === effort ? null : effort));

/** Average pulse of a cardio entry; anything outside 40–230 clears it. */
export const setHeartRate = (draft: Draft, entryIndex: number, bpm: number | null) =>
  entryEdit(draft, entryIndex, (e) => {
    e.hr = bpm !== null && bpm >= 40 && bpm <= 230 ? Math.round(bpm) : null;
  });

/** Time, distance and top level of cardio sections; km/h only from sections with both. */
export function cardioTotals(sets: readonly DraftSet[]) {
  let seconds = 0;
  let km = 0;
  let timedSeconds = 0;
  let timedKm = 0;
  let level: number | null = null;
  for (const s of sets) {
    if (s.warmup || !s.done) continue;
    const a = s.durationSec ?? 0;
    const b = s.distKm ?? 0;
    if (!a && !b) continue;
    seconds += a;
    km += b;
    if (a && b) {
      timedSeconds += a;
      timedKm += b;
    }
    if (s.level !== null && (level === null || s.level > level)) level = s.level;
  }
  const kmh = kmhValid(timedKm, timedSeconds) ? timedKm / (timedSeconds / 3600) : 0;
  return { seconds, km, level, kmh };
}

/** The exercise shown open: the one opened by hand, else the first with open sets, else -1. */
export const openIndex = (draft: Draft) =>
  draft.open !== null && draft.entries[draft.open]
    ? draft.open
    : draft.entries.findIndex((e) => e.sets.some((s) => !s.done));

export const openEntry = (draft: Draft, entryIndex: number): Draft => {
  const set = draft.entries[entryIndex]?.sets.findIndex((s) => !s.done) ?? -1;
  return { ...draft, open: entryIndex, selected: set >= 0 ? { entry: entryIndex, set } : null };
};

/** The exercise in the focus view: the one navigated to, else the selected one, else the last. */
export const focusIndex = (draft: Draft) => {
  const focus = draft.focus ?? -1;
  if (draft.entries[focus]) return focus;
  const selected = draft.selected?.entry ?? -1;
  return draft.entries[selected] ? selected : Math.max(0, draft.entries.length - 1);
};

/** Shows the exercise in the focus view with its first open set, else its last. */
export const focusOn = (draft: Draft, entryIndex: number): Draft => {
  const sets = draft.entries[entryIndex]?.sets ?? [];
  const open = sets.findIndex((s) => !s.done);
  return {
    ...draft,
    focus: entryIndex,
    selected: { entry: entryIndex, set: open >= 0 ? open : sets.length - 1 },
  };
};

export const liveStats = (draft: Draft) => {
  let total = 0;
  let done = 0;
  let volume = 0;
  for (const e of draft.entries)
    for (const s of e.sets) {
      if (s.warmup) continue;
      total++;
      if (!s.done) continue;
      done++;
      volume += ((s.reps ?? 0) + (s.repsR ?? 0)) * (s.weightKg ?? 0);
    }
  return { total, done, volume };
};

const round = (value: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

export function finishDraft(draft: Draft, ctx: DraftContext) {
  const editing = draft.editing;
  const entries = draft.entries
    .map((en) => {
      const sets = en.sets
        .filter(
          (s) =>
            s.done ||
            [s.reps, s.repsR, s.weightKg, s.durationSec, s.distKm].some((v) => v !== null),
        )
        .map((s) => {
          const out: JsonObject = {
            reps: s.reps ?? 0,
            weightKg: s.weightKg === null ? 0 : round(s.weightKg, 3),
            rpe: s.rpe,
            done: s.done,
          };
          if (en.uni) {
            out.repsR = s.repsR ?? s.reps ?? 0;
            if (s.durationSec !== null) out.durationSecR = s.durationSecR ?? s.durationSec;
          }
          if (s.warmup) out.warmup = true;
          else if (s.kind) out.kind = s.kind;
          if (s.fix && !s.warmup) out.fix = true;
          if (s.durationSec !== null) out.durationSec = s.durationSec;
          if (s.distKm !== null) out.distKm = round(s.distKm, 3);
          if (s.level !== null) out.level = s.level;
          if (s.doneAt) out.doneAt = s.doneAt;
          return out;
        });
      const entry: JsonObject = { exerciseId: en.exerciseId, exerciseName: en.exerciseName };
      if (en.note) entry.note = en.note;
      if (en.uni) entry.uni = true;
      if (en.effort) entry.effort = en.effort;
      if (en.hr && en.hr > 0) entry.hr = en.hr;
      Object.assign(entry, en.extra);
      if (en.formFix) entry.formFix = en.formFix;
      entry.sets = sets;
      return { entry, sets: sets.length, cardio: kindIn(ctx, en.exerciseId) === "cardio", raw: en };
    })
    .filter((x) => x.sets > 0);
  const endedAt = editing ? numberOr(editing.endedAt) || ctx.now : ctx.now;
  const cardioSec = entries
    .filter((x) => x.cardio)
    .flatMap((x) => x.raw.sets)
    .filter((s) => !s.warmup && s.done)
    .reduce((t, s) => t + (s.durationSec ?? 0), 0);
  const elapsed = Math.round((endedAt - draft.startedAt) / 1000);
  const fields: JsonObject = {
    ...editing,
    date: draft.date,
    startedAt: draft.startedAt,
    endedAt,
    durationSec: editing ? numberOr(editing.durationSec) || elapsed : Math.max(elapsed, cardioSec),
    planId: draft.planId,
    planDayIndex: editing ? (numberOr(editing.planDayIndex) ?? null) : null,
    planDayName: draft.planDayName,
    templateId: draft.templateId,
    name: draft.name || draft.planDayName || "",
    notes: draft.notes,
    bodyWeightKg: draft.bodyWeightKg ? round(draft.bodyWeightKg, 2) : null,
    entries: entries.map((x) => x.entry),
    createdAt: editing ? numberOr(editing.createdAt) || ctx.now : ctx.now,
    updatedAt: ctx.now,
  };
  delete fields.id;
  return { id: draft.id, fields, editing: Boolean(editing) };
}

export const isDraft = (value: unknown): value is Draft => {
  if (typeof value !== "object" || value === null) return false;
  const d = value as Partial<Draft>;
  return (
    typeof d.id === "string" &&
    typeof d.name === "string" &&
    typeof d.date === "string" &&
    typeof d.startedAt === "number" &&
    Number.isFinite(d.startedAt) &&
    Array.isArray(d.entries) &&
    d.entries.every(
      (e) =>
        typeof e === "object" && e !== null && typeof e.uid === "string" && Array.isArray(e.sets),
    )
  );
};

/* ---------- Interval timer ---------- */

export const startHiit = (draft: Draft, entryUid: string, cfg: HiitConfig, now: number): Draft => ({
  ...draft,
  hiit: { uid: entryUid, cfg, startedAt: now, pausedMs: 0, pausedAt: null },
});

export const toggleHiitPause = (draft: Draft, now: number): Draft => {
  const run = draft.hiit;
  if (!run) return draft;
  return {
    ...draft,
    hiit: run.pausedAt
      ? { ...run, pausedMs: run.pausedMs + now - run.pausedAt, pausedAt: null }
      : { ...run, pausedAt: now },
  };
};

/** Jumps to the start of the next phase. */
export const skipHiitPhase = (draft: Draft, now: number): Draft => {
  const run = draft.hiit;
  const st = run && hiitState(run, now);
  if (!run || !st || st.done) return draft;
  return { ...draft, hiit: { ...run, startedAt: run.startedAt - Math.ceil(st.left * 1000) } };
};

/** Ends the timer, done or stopped: from a minute on, its time becomes a done section of its
 * entry (the first empty open one, else a new one) and the entry counts as hard. */
export function finishHiit(draft: Draft, now: number, complete: boolean) {
  const run = draft.hiit;
  if (!run) return null;
  const st = hiitState(run, now);
  const seconds = Math.round(complete ? st.total : st.elapsed);
  const rounds = complete ? run.cfg.rounds : hiitRounds(run, now);
  const entry = draft.entries.find((e) => e.uid === run.uid);
  const logged = entry !== undefined && seconds >= 60;
  const next = edit(draft, (d) => {
    d.hiit = null;
    const en = d.entries.find((e) => e.uid === run.uid);
    if (!logged || !en) return;
    en.effort = "hard";
    en.extra = { ...en.extra, hiit: { rounds, work: run.cfg.work, rest: run.cfg.rest } };
    let set = en.sets.find((x) => !x.done && x.durationSec === null && x.distKm === null);
    if (!set) {
      set = newSet();
      en.sets.push(set);
    }
    set.durationSec = seconds;
    set.done = true;
    set.doneAt = now;
  });
  return { draft: autoSelect(next), seconds, rounds, entry: logged ? entry : null };
}

/** The reps of a set as text: "8", "8/7" for left/right, "–" when empty. */
export const draftRepsText = (s: DraftSet) =>
  s.repsR !== null ? `${s.reps ?? 0}/${s.repsR}` : `${s.reps ?? "–"}`;

/** The seconds of a set as a clock: "0:45", "0:45/0:40" for left/right. */
export const draftSecText = (s: DraftSet) =>
  s.durationSecR !== null
    ? `${formatClock(s.durationSec ?? 0)}/${formatClock(s.durationSecR)}`
    : formatClock(s.durationSec ?? 0);
