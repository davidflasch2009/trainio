import { seedRows } from "./exerciseSeeds.ts";
import { strings, text, type JsonObject } from "./json.ts";

// Stored values are the wire format shared with legacy/: German words, mapped to labels in i18n.
export const categories = ["Push", "Pull", "Legs", "Core", "Cardio", "Full Body"] as const;
export type Category = (typeof categories)[number];

export const equipments = [
  "Langhantel",
  "Kurzhantel",
  "Kettlebell",
  "Maschine",
  "Kabel",
  "Körpergewicht",
  "Band",
] as const;
export type Equipment = (typeof equipments)[number];

export const muscles = [
  "Brust",
  "Schulter",
  "Hintere Schulter",
  "Trizeps",
  "Bizeps",
  "Unterarme",
  "Rücken",
  "Trapez",
  "Unterer Rücken",
  "Bauch",
  "Quadrizeps",
  "Beinbeuger",
  "Gesäß",
  "Adduktoren",
  "Abduktoren",
  "Waden",
  "Ausdauer",
] as const;
export type Muscle = (typeof muscles)[number];

export const exerciseUnits = ["kg", "reps", "sec", "cardio"] as const;
export type ExerciseUnit = (typeof exerciseUnits)[number];

export const cardioModes = ["dist", "level", "time"] as const;
export type CardioMode = (typeof cardioModes)[number];
export type LevelField = "incline" | "level" | "floors" | "weight";

export type Exercise = {
  id: string;
  name: string;
  category: Category;
  muscleGroups: Muscle[];
  equipment: Equipment;
  defaultUnit: ExerciseUnit;
  notes: string;
  aliases: string[];
  isCustom: boolean;
  unilateral?: boolean;
  cardioMode?: CardioMode;
  /** The user's own note, shown in every workout. */
  myNote?: string;
};

export type SeedRow = readonly [
  id: string,
  name: string,
  category: Category,
  muscles: readonly Muscle[],
  equipment: Equipment,
  unit: ExerciseUnit,
  notes: string,
  aliases: readonly string[],
];

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T) =>
  list.find((item) => item === value) ?? fallback;

export const exerciseOf = (id: string, fields: JsonObject): Exercise => {
  const aliases = fields.aliases;
  const exercise: Exercise = {
    id,
    name: text(fields.name).trim() || id,
    category: oneOf(categories, fields.category, "Full Body"),
    muscleGroups: strings(fields.muscleGroups).flatMap((m) => muscles.filter((x) => x === m)),
    equipment: oneOf(equipments, fields.equipment, "Körpergewicht"),
    defaultUnit: oneOf(exerciseUnits, fields.defaultUnit, "kg"),
    notes: text(fields.notes),
    aliases:
      typeof aliases === "string"
        ? aliases
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean)
        : strings(aliases).map((a) => a.trim()),
    isCustom: fields.isCustom === true,
  };
  if (typeof fields.unilateral === "boolean") exercise.unilateral = fields.unilateral;
  const mode = cardioModes.find((m) => m === fields.cardioMode);
  if (mode) exercise.cardioMode = mode;
  const myNote = text(fields.myNote).trim();
  if (myNote) exercise.myNote = myNote;
  return exercise;
};

export const seedPrefix = "ex_";

export const seedExercises = (): Exercise[] =>
  seedRows.map(([id, name, category, muscleGroups, equipment, defaultUnit, notes, aliases]) => ({
    id: seedPrefix + id,
    name,
    category,
    muscleGroups: [...muscleGroups],
    equipment,
    defaultUnit,
    notes,
    aliases: [...aliases],
    isCustom: false,
  }));

export type ExerciseKind = "kg" | "reps" | "sec" | "cardio";

export const kindOf = (exercise: Exercise | undefined): ExerciseKind => {
  if (!exercise) return "kg";
  const unit = exercise.defaultUnit;
  if (unit === "cardio" || (unit === "sec" && exercise.category === "Cardio")) return "cardio";
  return unit;
};

const unilateralSeeds = new Set(
  [
    "kh_rudern",
    "konzentrations_curl",
    "bulgarian",
    "side_plank",
    "landmine_press",
    "trizeps_einarmig",
    "meadows_row",
    "latzug_einarmig",
    "beinpresse_einbeinig",
    "reverse_lunge",
    "step_up",
    "pistol_squat",
    "rdl_einbeinig",
    "beincurl_stehend",
    "kabel_kickback",
    "copenhagen_plank",
    "waden_einbeinig",
    "sandbag_carry",
    "kabel_fly_einarmig",
    "seitheben_lean_away",
    "aussenrotation_kabel",
    "aussenrotation_kh",
    "kickback_kabel",
    "kabelrudern_einarmig",
    "preacher_kh",
    "kabel_curl_einarmig",
    "split_squat_multipresse",
    "hip_thrust_einbeinig",
    "seitl_ausfall",
    "curtsy_lunge",
    "cossack_squat",
    "abduktion_kabel",
    "adduktion_kabel",
    "beinstrecker_einbeinig",
    "beincurl_einbeinig",
    "glute_maschine",
    "kh_rdl_einbeinig_kabel",
    "oblique_rotation",
    "kabel_crunch_seitlich",
    "side_bend_roman",
    "kb_windmill",
    "kb_press",
    "kb_row",
  ].map((id) => seedPrefix + id),
);

export const isUnilateral = (exercise: Exercise) =>
  exercise.unilateral ?? unilateralSeeds.has(exercise.id);

export type Cardio = { mode: CardioMode; level: LevelField | null };

const cardioSeeds: Record<string, Cardio> = {};
for (const [mode, level, ids] of [
  ["dist", "incline", "laufen laufband laufband_steigung"],
  ["dist", null, "laufen_draussen sprints spazieren wandern nordic_walking rucking radfahren"],
  [
    "dist",
    null,
    "mountainbike assault_bike rudern_boot kajak sup schwimmen inlineskaten skilanglauf",
  ],
  ["dist", "level", "fahrrad spinning liegeergometer rudergeraet skierg crosstrainer"],
  ["level", "level", "stepper jump_rope hiit tabata zirkeltraining battle_ropes step_aerobic"],
  ["level", "level", "trampolin boxsack schattenboxen"],
  ["level", "floors", "treppensteigen"],
  ["level", "weight", "sled_push"],
  ["time", null, "aquajogging kampfsport tanzen klettern fussball basketball handball volleyball"],
  ["time", null, "tennis badminton squash tischtennis"],
] as const) {
  for (const id of ids.split(" ")) cardioSeeds[seedPrefix + id] = { mode, level };
}

const cardioByName = (exercise: Exercise): Cardio => {
  const name = [exercise.name, ...exercise.aliases].join(" ").toLowerCase();
  if (
    /(fußball|fussball|soccer|basketball|handball|volleyball|tennis|badminton|squash|klettern|boulder|tanz|dance|zumba|kampf|boxen|yoga|golf|hockey)/.test(
      name,
    )
  )
    return { mode: "time", level: null };
  if (/(laufband|treadmill)/.test(name)) return { mode: "dist", level: "incline" };
  if (/(ergometer|bike|rad|cycl|spinning|ruder|row|ski|crosstrainer|elliptical)/.test(name))
    return { mode: "dist", level: "level" };
  if (/(lauf|run|jog|geh|walk|wander|hike|schwimm|swim|skat|paddel|kajak|kanu)/.test(name))
    return { mode: "dist", level: null };
  return { mode: "level", level: "level" };
};

export const cardioOf = (exercise: Exercise): Cardio => {
  const base = cardioSeeds[exercise.id] ?? cardioByName(exercise);
  const mode = exercise.cardioMode;
  if (!mode || mode === base.mode) return base;
  return { mode, level: mode === "time" ? null : (base.level ?? "level") };
};

export const regions = [
  ["chest", ["Brust"]],
  ["back", ["Rücken", "Trapez", "Unterer Rücken"]],
  ["shoulders", ["Schulter", "Hintere Schulter"]],
  ["arms", ["Bizeps", "Trizeps", "Unterarme"]],
  ["legs", ["Quadrizeps", "Beinbeuger", "Gesäß", "Adduktoren", "Abduktoren", "Waden"]],
  ["core", ["Bauch"]],
  ["cardio", []],
] as const satisfies readonly (readonly [string, readonly Muscle[]])[];
export type Region = (typeof regions)[number][0];

export const regionOf = (exercise: Exercise): Region | null => {
  if (kindOf(exercise) === "cardio" || exercise.category === "Cardio") return "cardio";
  const main = exercise.muscleGroups[0];
  const found = regions.find(([, list]) => list.some((m) => m === main));
  if (found) return found[0];
  return exercise.category === "Legs" ? "legs" : exercise.category === "Core" ? "core" : null;
};

export const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
const searchKey = (value: string) =>
  norm(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export const textMatches = (fields: readonly string[], query: string) => {
  const key = searchKey(query);
  if (!key) return true;
  const keys = fields.filter(Boolean).map(searchKey);
  const joined = key.replaceAll(" ", "");
  const single = !key.includes(" ");
  for (const field of keys) {
    if (single ? field.includes(key) : ` ${field}`.includes(` ${key}`)) return true;
    const words = field.split(" ");
    if (words.some((_, i) => words.slice(i).join("").startsWith(joined))) return true;
  }
  const words = key.split(" ");
  if (words.length < 2 || words.some((w) => w.length < 2)) return false;
  const all = keys.join(" ");
  return words.every((w) => all.includes(w));
};

export const exerciseMatches = (exercise: Exercise, query: string, extra: readonly string[] = []) =>
  textMatches([exercise.name, ...exercise.aliases, ...exercise.muscleGroups, ...extra], query);

const wordKey = (value: string) => searchKey(value).split(" ").sort().join(" ");

export const findExercise = (list: readonly Exercise[], name: string) => {
  const key = norm(name);
  if (!key) return null;
  const names = (e: Exercise) => [e.name, ...e.aliases];
  return (
    list.find((e) => norm(e.name) === key) ??
    list.find((e) => e.aliases.some((a) => norm(a) === key)) ??
    list.find((e) => names(e).some((n) => wordKey(n) === wordKey(name))) ??
    null
  );
};

/** The exercise's fields with the user's own note; an empty note removes it. */
export const withNote = (raw: JsonObject | undefined, note: string, now: number): JsonObject => ({
  ...raw,
  myNote: note.trim(),
  updatedAt: now,
});

/** The exercise's fields after a workout switched it to one side or both, or null when it
 *  already says so. */
export const withUnilateral = (
  exercise: Exercise,
  raw: JsonObject | undefined,
  unilateral: boolean,
  now: number,
): JsonObject | null =>
  isUnilateral(exercise) === unilateral ? null : { ...raw, unilateral, updatedAt: now };

export type ExerciseForm = {
  name: string;
  category: Category;
  equipment: Equipment;
  defaultUnit: ExerciseUnit;
  cardioMode?: CardioMode;
  unilateral?: boolean;
  muscleGroups: Muscle[];
  notes: string;
  aliases: string;
};

/** The form for a new exercise, or for editing this one. */
export const exerciseForm = (exercise: Exercise | null, name: string): ExerciseForm => ({
  name: exercise?.name ?? name,
  category: exercise?.category ?? "Push",
  equipment: exercise?.equipment ?? "Langhantel",
  defaultUnit: exercise?.defaultUnit ?? "kg",
  ...(exercise?.cardioMode ? { cardioMode: exercise.cardioMode } : {}),
  ...(exercise?.unilateral === undefined ? {} : { unilateral: exercise.unilateral }),
  muscleGroups: exercise ? [...exercise.muscleGroups] : [],
  notes: exercise?.notes ?? "",
  aliases: exercise ? exercise.aliases.join(", ") : "",
});

/** The exercise the form describes, as it would be saved. */
export const formExercise = (form: ExerciseForm, exercise: Exercise | null) =>
  exerciseOf(exercise?.id ?? "", { ...form, isCustom: true });

/** The fields to save from the form, or why it cannot be saved: no name, or the name of
 *  another exercise. */
export function savedExercise(
  form: ExerciseForm,
  exercise: Exercise | null,
  raw: JsonObject | undefined,
  exercises: readonly Exercise[],
  now: number,
) {
  const name = form.name.trim();
  if (!name) return { problem: "needName" } as const;
  const dup = exercises.find((x) => x.id !== exercise?.id && norm(x.name) === norm(name));
  if (dup) return { problem: "exists", dup } as const;
  const fields: JsonObject = {
    ...raw,
    name,
    category: form.category,
    muscleGroups: form.muscleGroups,
    equipment: form.equipment,
    defaultUnit: form.defaultUnit,
    ...(form.cardioMode ? { cardioMode: form.cardioMode } : {}),
    notes: form.notes.trim(),
    aliases: form.aliases
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean),
    isCustom: exercise ? exercise.isCustom : true,
    unilateral: isUnilateral(formExercise(form, exercise)),
    createdAt: typeof raw?.createdAt === "number" ? raw.createdAt : now,
    updatedAt: now,
  };
  return { name, fields } as const;
}
