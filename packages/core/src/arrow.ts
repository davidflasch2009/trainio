import { compareDays, isDay } from "./dates.ts";
import { entriesOf, keyOf, type Fields, type Put } from "./docs.ts";
import {
  categories,
  equipments,
  findExercise,
  muscles,
  norm,
  type Category,
  type Exercise,
  type Muscle,
} from "./exercises.ts";
import { isObject, type Json, type JsonObject } from "./json.ts";
import type { Doc } from "./store.ts";
import type { Format } from "./format.ts";
import { categoryLabel, muscleLabel, type Translate } from "./i18n.ts";

/** Body measurements in cm, as legacy stores them. */
const measures = [
  "chestCm",
  "waistCm",
  "hipCm",
  "armCm",
  "thighCm",
  "shoulderCm",
  "neckCm",
  "calfCm",
] as const;

type Docs = readonly Doc<Fields>[];

/** Arrow's lb factor, as legacy imports it. */
const lbFactor = 0.4536;

/** The sample the Arrow dialog pastes, in the format its prompt asks for. */
export const arrowExample = {
  source: "arrow",
  exportedAt: "2026-10-01T12:00:00Z",
  version: 1,
  exercises: [
    {
      name: "Bankdrücken",
      category: "Push",
      muscleGroups: ["Brust", "Trizeps", "Schulter"],
      equipment: "Langhantel",
      notes: "",
    },
  ],
  workouts: [
    {
      date: "2026-07-14",
      name: "Push A",
      durationSec: 4200,
      bodyWeightKg: 82.0,
      notes: "Bank gut, Schulter zwickt",
      entries: [
        {
          exerciseName: "Bankdrücken",
          sets: [
            { reps: 8, weightKg: 70, rpe: 7, done: true },
            { reps: 6, weightKg: 80, rpe: 9, done: true },
            { reps: 3, weightKg: 90, rpe: 10, done: true },
          ],
        },
        { exerciseName: "Kreuzheben", sets: [{ reps: 5, weightKg: 120, rpe: 8, done: true }] },
      ],
    },
    {
      date: "2026-07-17",
      name: "Pull A",
      durationSec: 3900,
      bodyWeightKg: null,
      notes: "",
      entries: [
        {
          exerciseName: "Pull Up",
          sets: [
            { reps: 8, weightKg: 0, rpe: null, done: true },
            { reps: 7, weightKg: 0, rpe: null, done: true },
          ],
        },
        {
          exerciseName: "Reverse Pec Deck Machine",
          sets: [{ reps: 15, weightKg: 35, rpe: 8, done: true }],
        },
      ],
    },
  ],
  progressEntries: [
    { date: "2026-07-01", bodyWeightKg: 81.5, bodyFatPct: null, measurements: null, notes: "" },
  ],
};

const categoryRules: [Category, RegExp][] = [
  ["Full Body", /(clean|snatch|thruster|burpee|kettlebell swing|get.?up|farmer|reißen|umsetzen)/u],
  [
    "Cardio",
    /(lauf|run|jog|treadmill|bike|fahrrad|cycl|rowing machine|rudergerät|rower|ergometer|stepper|stair|elliptical|crosstrainer|seil|jump rope|hiit|swim|schwimm|sprint)/u,
  ],
  [
    "Core",
    /(crunch|plank|sit.?up|bauch|\babs?\b|core|leg raise|beinheben|russian|hollow|dead bug|wood.?chop|pallof|ab wheel|rollout)/u,
  ],
  [
    "Legs",
    /(squat|kniebeug|\bleg\b|bein|lunge|ausfall|calf|wade|hip thrust|glute|gesäß|hack|split|step.?up|adduct|abduct|nordic)/u,
  ],
  [
    "Pull",
    /(row|ruder|pull|zug|chin|curl|deadlift|kreuzheb|shrug|face|rear|reverse|\blat\b|lats|bizeps|bicep|back|rücken)/u,
  ],
  [
    "Push",
    /(press|drück|bench|bank|push|dip|fly|flie|butterfly|raise|heben|tricep|trizeps|extension|skull|chest|brust|shoulder|schulter|ohp)/u,
  ],
];
const muscleRules: [Muscle, RegExp][] = [
  [
    "Brust",
    /(bench|bank|chest|brust|\bfly|flie|butterfly|pec deck(?! rev)|push.?up|liegestütz|\bdips?\b)/u,
  ],
  ["Schulter", /(shoulder|schulter|overhead|ohp|military|lateral|seitheb|front raise|arnold)/u],
  ["Hintere Schulter", /(rear|reverse|face pull|hintere)/u],
  ["Trizeps", /(tricep|trizeps|skull|pushdown|\bdips?\b|close.?grip|french)/u],
  ["Bizeps", /(bicep|bizeps|hammer|preacher|\bchin)/u],
  ["Rücken", /(\brow\b|rowing|ruder|pull.?up|klimm|\blat\b|pulldown|latzug|\bchin)/u],
  ["Trapez", /(shrug|trap|schulterheben)/u],
  ["Unterer Rücken", /(deadlift|kreuzheb|back extension|hyperext|good morning|rückenstreck)/u],
  ["Bauch", /(crunch|plank|sit.?up|bauch|\babs?\b|core|leg raise|russian|hollow)/u],
  [
    "Quadrizeps",
    /(squat|kniebeug|leg press|beinpress|lunge|ausfall|leg extension|beinstreck|hack|step.?up)/u,
  ],
  ["Beinbeuger", /(leg curl|beincurl|hamstring|romanian|rdl|stiff|nordic)/u],
  ["Gesäß", /(hip thrust|glute|gesäß|bridge|kickback|abduct)/u],
  ["Adduktoren", /(adduct|adduktor|inner thigh|copenhagen)/u],
  ["Abduktoren", /(abduct|abduktor|outer thigh|band walk|monster)/u],
  ["Waden", /(calf|wade)/u],
];

/** A new exercise's category from its name; null when nothing fits. */
export const guessCategory = (name: string) => {
  const n = norm(name);
  return categoryRules.find(([, re]) => re.test(n))?.[0] ?? null;
};

/** A new exercise's muscles from its name, at most 4. */
export function guessMuscles(name: string) {
  const n = norm(name);
  const legs = /(leg|bein)/u.test(n);
  const out = muscleRules
    .filter(([, re]) => re.test(n))
    .map(([m]) => m)
    .filter((m) => !(legs && m === "Bizeps"))
    .filter((m) => !(/(reverse|rear)/u.test(n) && m === "Brust"));
  if (/curl/u.test(n) && !legs && !out.includes("Bizeps")) out.push("Bizeps");
  return out.slice(0, 4);
}

/** Where a JSON text stops being JSON; null when it parses. Browsers word (or omit) this differently. */
export function jsonErrorAt(s: string) {
  let i = 0;
  const fail = () => {
    throw new RangeError(String(i));
  };
  const ws = () => {
    while (i < s.length && /\s/u.test(s[i] ?? "")) i++;
  };
  const str = () => {
    i++;
    while (i < s.length) {
      const ch = s[i] ?? "";
      if (ch === "\\") i += 2;
      else if (ch === '"') {
        i++;
        return;
      } else if (ch < " ") fail();
      else i++;
    }
    fail();
  };
  const val = (): void => {
    ws();
    const ch = s[i];
    if (ch === "{") {
      i++;
      ws();
      if (s[i] === "}") {
        i++;
        return;
      }
      for (;;) {
        ws();
        if (s[i] !== '"') fail();
        str();
        ws();
        if (s[i] !== ":") fail();
        i++;
        val();
        ws();
        if (s[i] === ",") i++;
        else if (s[i] === "}") {
          i++;
          return;
        } else fail();
      }
    }
    if (ch === "[") {
      i++;
      ws();
      if (s[i] === "]") {
        i++;
        return;
      }
      for (;;) {
        val();
        ws();
        if (s[i] === ",") i++;
        else if (s[i] === "]") {
          i++;
          return;
        } else fail();
      }
    }
    if (ch === '"') return str();
    const m = /^(-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|true|false|null)/u.exec(s.slice(i, i + 64));
    if (!m) fail();
    i += m?.[0].length ?? 0;
  };
  try {
    val();
    ws();
    if (i < s.length) fail();
    return null;
  } catch {
    return i;
  }
}

const num = (v: Json | undefined) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
const objects = (v: Json | undefined) => (Array.isArray(v) ? v.filter(isObject) : []);
const list = (v: Json | undefined) => (Array.isArray(v) ? v : []);
const uniq = <T>(a: readonly T[]) => [...new Set(a)];
const positive = (kg: Json | undefined, lb: Json | undefined) => {
  const k = num(kg);
  const l = num(lb);
  return k !== null && k > 0 ? k : l !== null && l > 0 ? l * lbFactor : null;
};

export type ArrowSet = {
  reps: number;
  weightKg: number;
  rpe: number | null;
  done: boolean;
  durationSec?: number;
};
export type BrokenReason =
  | { kind: "object" }
  | { kind: "date" }
  | { kind: "entries" }
  | { kind: "name"; entry: number }
  | { kind: "sets"; exercise: string }
  | { kind: "setObject" | "setMissing" | "setNumber"; exercise: string; set: number };

export type ArrowError =
  | { kind: "empty" }
  | { kind: "json"; line: number; column: number; source: string; message: string }
  | { kind: "object" }
  | { kind: "head"; problems: ("source" | "version" | "workouts")[] };

/** Reads and checks an Arrow export without writing anything; workouts of the import `replaceId`
 *  will be replaced, so they count as no duplicates. */
export function analyzeArrow(
  text: string,
  docs: Docs,
  exercises: readonly Exercise[],
  replaceId: string | null,
) {
  if (!text.trim()) return { error: { kind: "empty" } satisfies ArrowError };
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/iu, "")
    .replace(/```\s*$/u, "");
  let json: Json;
  try {
    json = JSON.parse(cleaned);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const pos = Number(/position (\d+)/u.exec(message)?.[1] ?? jsonErrorAt(cleaned) ?? Number.NaN);
    const before = cleaned.slice(0, pos);
    const line = before.split("\n").length;
    return {
      error: {
        kind: "json",
        line: Number.isNaN(pos) ? 0 : line,
        column: pos - before.lastIndexOf("\n"),
        source: (cleaned.split("\n")[line - 1] ?? "").trim().slice(0, 120),
        message,
      } satisfies ArrowError,
    };
  }
  if (!isObject(json)) return { error: { kind: "object" } satisfies ArrowError };
  const problems = [
    ...(json.source === "arrow" ? [] : (["source"] as const)),
    ...(json.version === 1 ? [] : (["version"] as const)),
    ...(Array.isArray(json.workouts) ? [] : (["workouts"] as const)),
  ];
  if (problems.length) return { error: { kind: "head", problems } satisfies ArrowError };

  let lb = false;
  const broken: { index: number; date: string; reasons: BrokenReason[] }[] = [];
  const items = list(json.workouts).flatMap((w, index) => {
    if (!isObject(w)) {
      broken.push({ index, date: "", reasons: [{ kind: "object" }] });
      return [];
    }
    const reasons: BrokenReason[] = [];
    if (!isDay(w.date)) reasons.push({ kind: "date" });
    if (!Array.isArray(w.entries) || !w.entries.length) reasons.push({ kind: "entries" });
    const entries = list(w.entries).flatMap((en, j) => {
      const exercise =
        isObject(en) && typeof en.exerciseName === "string" ? en.exerciseName.trim() : "";
      if (!isObject(en) || !exercise) {
        reasons.push({ kind: "name", entry: j + 1 });
        return [];
      }
      if (!Array.isArray(en.sets) || !en.sets.length) {
        reasons.push({ kind: "sets", exercise });
        return [];
      }
      const sets = en.sets.flatMap((s, k): ArrowSet[] => {
        const at = { exercise, set: k + 1 };
        if (!isObject(s)) {
          reasons.push({ kind: "setObject", ...at });
          return [];
        }
        let kg = s.weightKg ?? null;
        if (kg === null && s.weightLb !== undefined && s.weightLb !== null) {
          kg = (num(s.weightLb) ?? Number.NaN) * lbFactor;
          lb = true;
        }
        if (s.reps === undefined || s.reps === null || kg === null) {
          reasons.push({ kind: "setMissing", ...at });
          return [];
        }
        const reps = num(s.reps);
        const weight = num(kg);
        if (reps === null || reps < 0 || weight === null || weight < 0) {
          reasons.push({ kind: "setNumber", ...at });
          return [];
        }
        const rpe = num(s.rpe ?? null);
        const duration = num(s.durationSec ?? null);
        return [
          Object.assign(
            {
              reps: Math.round(reps),
              weightKg: round(weight, 3),
              rpe: rpe !== null && rpe >= 0 ? rpe : null,
              done: s.done !== false,
            },
            duration !== null && duration > 0 ? { durationSec: Math.round(duration) } : {},
          ),
        ];
      });
      return sets.length ? [{ exerciseName: exercise, sets }] : [];
    });
    const date = typeof w.date === "string" ? w.date : "";
    if (reasons.length) {
      broken.push({ index, date, reasons });
      return [];
    }
    const duration = num(w.durationSec ?? null);
    const sets = entries.reduce((n, e) => n + e.sets.length, 0);
    const bodyWeight = positive(w.bodyWeightKg, w.bodyWeightLb);
    return [
      {
        index,
        date,
        name: (typeof w.name === "string" && w.name.trim()) || "",
        durationSec: duration !== null && duration > 0 ? Math.round(duration) : sets * 60,
        estimated: !(duration !== null && duration > 0),
        bodyWeightKg: bodyWeight ? round(bodyWeight, 2) : null,
        notes: typeof w.notes === "string" ? w.notes : "",
        entries,
        duplicate: false,
      },
    ];
  });
  items.sort((a, b) => compareDays(a.date, b.date));

  const block = new Map(
    objects(json.exercises).flatMap((e) =>
      typeof e.name === "string" && e.name.trim() ? [[norm(e.name), e] as const] : [],
    ),
  );
  type NewExercise = {
    key: string;
    name: string;
    category: Category;
    muscleGroups: Muscle[];
    equipment: string;
    notes: string;
    guessed: boolean;
    fromBlock: boolean;
  };
  const mapping = new Map<string, { id: string | null; name: string; fresh: NewExercise | null }>();
  const newExercises: NewExercise[] = [];
  for (const name of uniq(items.flatMap((w) => w.entries.map((e) => e.exerciseName)))) {
    const key = norm(name);
    if (mapping.has(key)) continue;
    const existing = findExercise(exercises, name);
    if (existing) {
      mapping.set(key, { id: existing.id, name: existing.name, fresh: null });
      continue;
    }
    const meta: JsonObject | undefined = block.get(key);
    const given = categories.find((c) => c === meta?.category);
    const groups = (meta && Array.isArray(meta.muscleGroups) ? meta.muscleGroups : []).filter(
      (m): m is Muscle => muscles.some((x) => x === m),
    );
    const fresh = {
      key,
      name: name.trim(),
      category: given ?? guessCategory(name) ?? "Full Body",
      muscleGroups:
        meta && Array.isArray(meta.muscleGroups) && meta.muscleGroups.length
          ? groups
          : guessMuscles(name),
      equipment: equipments.find((e) => e === meta?.equipment) ?? "Unbekannt",
      notes: typeof meta?.notes === "string" ? meta.notes : "",
      guessed: !given,
      fromBlock: Boolean(meta),
    };
    newExercises.push(fresh);
    mapping.set(key, { id: null, name: fresh.name, fresh });
  }

  type Lift = { id: string; sets: { reps?: Json; weightKg?: Json }[] };
  const signature = (date: string, lifts: readonly Lift[]) =>
    `${date}|${lifts
      .map(
        (l) =>
          `${l.id}:${l.sets.map((s) => `${num(s.reps ?? null)}x${round(num(s.weightKg ?? null) ?? 0, 1)}`).join(",")}`,
      )
      .join(";")}`;
  const loose = (date: string, lifts: readonly Lift[]) =>
    `${date}|${uniq(lifts.map((l) => l.id))
      .toSorted()
      .join(",")}`;
  const exact = new Set<string>();
  const near = new Set<string>();
  for (const { fields } of entriesOf(docs, "workouts")) {
    if (!isDay(fields.date) || (replaceId && fields.importId === replaceId)) continue;
    const lifts = objects(fields.entries).map((e) => ({
      id: typeof e.exerciseId === "string" ? e.exerciseId : "",
      sets: objects(e.sets).filter((s) => !s.warmup),
    }));
    exact.add(signature(fields.date, lifts));
    near.add(loose(fields.date, lifts));
  }
  const liftId = (name: string) => {
    const m = mapping.get(norm(name));
    return m?.id ?? `new:${m?.fresh?.key ?? ""}`;
  };
  const seen = new Set<string>();
  const dupes: string[] = [];
  const maybe: string[] = [];
  for (const w of items) {
    const lifts = w.entries.map((e) => ({ id: liftId(e.exerciseName), sets: e.sets }));
    const sig = signature(w.date, lifts);
    if (exact.has(sig) || seen.has(sig)) {
      w.duplicate = true;
      dupes.push(w.date);
    } else if (near.has(loose(w.date, lifts))) maybe.push(w.date);
    seen.add(sig);
  }

  const known = new Set(entriesOf(docs, "progress").map((p) => p.fields.date));
  const progressSkipped: number[] = [];
  const progress: (JsonObject & { date: string; duplicate: boolean })[] = [];
  list(json.progressEntries).forEach((p, i) => {
    if (!isObject(p) || !isDay(p.date)) {
      progressSkipped.push(i + 1);
      return;
    }
    const date = p.date;
    const weight = positive(p.bodyWeightKg, p.bodyWeightLb);
    const fat = num(p.bodyFatPct ?? null);
    const given = p.measurements;
    const values =
      given !== undefined && isObject(given)
        ? Object.fromEntries(
            measures.map((k) => {
              const v = num(given[k] ?? null);
              return [k, v !== null && v > 0 ? v : null];
            }),
          )
        : null;
    progress.push({
      date,
      bodyWeightKg: weight ? round(weight, 2) : null,
      bodyFatPct: fat !== null && fat >= 0 ? fat : null,
      measurements: values && Object.values(values).some(Boolean) ? values : null,
      notes: typeof p.notes === "string" ? p.notes : "",
      duplicate: known.has(date) || progress.some((x) => x.date === date),
    });
  });
  return {
    error: null,
    items,
    mapping,
    newExercises,
    progress,
    broken,
    progressSkipped,
    lb,
    dupes,
    maybe,
    estimated: items.filter((w) => w.estimated && !w.duplicate).length,
    progressDupes: progress.filter((p) => p.duplicate).length,
  };
}
export type ArrowAnalysis = Extract<ReturnType<typeof analyzeArrow>, { error: null }>;

/** The newest Arrow import that was not undone and still has workouts: the one to replace. */
export function previousArrow(docs: Docs) {
  const live = (f: Fields, c: "workouts" | "exercises") => {
    const have = new Set(entriesOf(docs, c).map((e) => e.id));
    const ids = f.docIds;
    return ids !== undefined && isObject(ids)
      ? list(ids[c]).filter((x): x is string => typeof x === "string" && have.has(x))
      : [];
  };
  const prev = entriesOf(docs, "imports")
    .filter(
      (i) => i.fields.source === "arrow" && !i.fields.undoneAt && live(i.fields, "workouts").length,
    )
    .toSorted((a, b) => Number(b.fields.importedAt ?? 0) - Number(a.fields.importedAt ?? 0))[0];
  return prev
    ? {
        id: prev.id,
        importedAt: Number(prev.fields.importedAt ?? 0),
        workouts: live(prev.fields, "workouts"),
        exercises: live(prev.fields, "exercises"),
        fields: prev.fields,
      }
    : null;
}

/** Writing an Arrow import: new exercises, the new workouts at 18:00, the body entries and the
 *  import doc for undo; replacing first removes the earlier import's workouts and the exercises
 *  only it used. Records are computed again afterwards. */
export function arrowCommitOf(
  a: ArrowAnalysis,
  docs: Docs,
  replace: ReturnType<typeof previousArrow>,
  fallbackName: string,
  now: number,
  newId: () => string,
) {
  const importId = newId();
  const puts: Put[] = [];
  const removes: string[] = [];
  const created = { exercises: [] as string[], workouts: [] as string[], progress: [] as string[] };
  if (replace) {
    const own = new Set(replace.workouts);
    const reused = new Set([...a.mapping.values()].flatMap((m) => (m.id ? [m.id] : [])));
    const used = new Set([
      ...entriesOf(docs, "workouts")
        .filter((w) => !own.has(w.id))
        .flatMap((w) => objects(w.fields.entries).map((e) => e.exerciseId)),
      ...entriesOf(docs, "templates").flatMap((t) =>
        objects(t.fields.exercises).map((x) => x.exerciseId),
      ),
    ]);
    created.exercises.push(...replace.exercises.filter((id) => reused.has(id)));
    removes.push(
      ...replace.workouts.map((id) => keyOf("workouts", id)),
      ...replace.exercises
        .filter((id) => !reused.has(id) && !used.has(id))
        .map((id) => keyOf("exercises", id)),
    );
    puts.push({
      key: keyOf("imports", replace.id),
      fields: Object.assign({}, replace.fields, { undoneAt: now, replacedBy: importId }),
    });
  }
  const ids = new Map<string, string>();
  for (const ne of a.newExercises) {
    const id = newId();
    ids.set(ne.key, id);
    created.exercises.push(id);
    puts.push({
      key: keyOf("exercises", id),
      fields: {
        name: ne.name,
        category: ne.category,
        muscleGroups: ne.muscleGroups,
        equipment: ne.equipment,
        isCustom: true,
        notes: ne.notes,
        defaultUnit: "kg",
        aliases: [],
        importId,
        createdAt: now,
      },
    });
  }
  const fresh = a.items.filter((w) => !w.duplicate);
  for (const w of fresh) {
    const id = newId();
    created.workouts.push(id);
    const [y = 0, m = 1, d = 1] = w.date.split("-").map(Number);
    const startedAt = new Date(y, m - 1, d, 18, 0, 0).getTime();
    const name = w.name || fallbackName;
    puts.push({
      key: keyOf("workouts", id),
      fields: Object.assign(
        {
          date: w.date,
          startedAt,
          endedAt: startedAt + w.durationSec * 1000,
          durationSec: w.durationSec,
          planId: null,
          planDayIndex: null,
          planDayName: name,
          name,
          notes: w.notes,
          bodyWeightKg: w.bodyWeightKg,
          entries: w.entries.map((e) => {
            const mapped = a.mapping.get(norm(e.exerciseName));
            return {
              exerciseId: mapped?.id ?? ids.get(mapped?.fresh?.key ?? "") ?? null,
              exerciseName: e.exerciseName,
              sets: e.sets,
            };
          }),
        },
        w.estimated ? { durationEstimated: true } : {},
        { importId, createdAt: now },
      ),
    });
  }
  for (const p of a.progress.filter((x) => !x.duplicate)) {
    const id = newId();
    created.progress.push(id);
    const { duplicate: _, ...rest } = p;
    puts.push({
      key: keyOf("progress", id),
      fields: Object.assign(rest, { photoUrl: null, importId, createdAt: now }),
    });
  }
  puts.push({
    key: keyOf("imports", importId),
    fields: {
      source: "arrow",
      importedAt: now,
      undoneAt: null,
      counts: {
        workouts: created.workouts.length,
        exercises: created.exercises.length,
        progress: created.progress.length,
        skippedDuplicates: a.items.length - fresh.length,
        broken: a.broken.length,
      },
      docIds: created,
    },
  });
  return {
    puts,
    removes,
    workouts: created.workouts.length,
    exercises: a.mapping.size,
    replaced: replace?.workouts.length ?? 0,
    fallback: a.newExercises.filter((e) => !e.fromBlock).length,
  };
}

const shortDay = { day: "2-digit", month: "2-digit" } as const;

function datesOf(f: Format, dates: readonly string[]) {
  const unique = [...new Set(dates)];
  return `${unique
    .slice(0, 6)
    .map((d) => `${f.day(d, shortDay)}.`)
    .join(", ")}${dates.length > 6 ? " …" : ""}`;
}

/** Why a workout of the import was skipped. */
export function brokenText(reason: BrokenReason, t: Translate) {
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

/** Why the import cannot be read at all. */
export function arrowErrorText(error: ArrowError, t: Translate) {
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

/** What the preview warns about. */
export function arrowWarnings(a: ArrowAnalysis, f: Format, t: Translate) {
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
