import { expect, test } from "vite-plus/test";
import {
  cardioOf,
  exerciseForm,
  exerciseOf,
  findExercise,
  isUnilateral,
  kindOf,
  regionOf,
  savedExercise,
  seedExercises,
  textMatches,
  withNote,
  withUnilateral,
} from "./exercises.ts";

const seeds = seedExercises();
const seed = (id: string) => {
  const found = seeds.find((e) => e.id === id);
  if (!found) throw new Error(id);
  return found;
};

test("the library has unique ids and only known values", () => {
  expect(seeds.length).toBe(323);
  expect(new Set(seeds.map((e) => e.id)).size).toBe(seeds.length);
  for (const e of seeds) expect(exerciseOf(e.id, { ...e })).toEqual(e);
});

test("stored exercises are read leniently", () => {
  const e = exerciseOf("x", {
    name: " Curl ",
    category: "Arms",
    muscleGroups: ["Bizeps", "Unknown", 3],
    aliases: "Biceps Curl, , DB Curl",
    defaultUnit: "lbs",
    unilateral: true,
  });
  expect(e).toMatchObject({
    name: "Curl",
    category: "Full Body",
    muscleGroups: ["Bizeps"],
    aliases: ["Biceps Curl", "DB Curl"],
    defaultUnit: "kg",
    unilateral: true,
    isCustom: false,
  });
  expect(exerciseOf("y", {}).name).toBe("y");
});

test("kinds, sides and cardio fields", () => {
  expect(kindOf(seed("ex_bankdruecken"))).toBe("kg");
  expect(kindOf(seed("ex_laufband"))).toBe("cardio");
  expect(kindOf({ ...seed("ex_bankdruecken"), category: "Cardio", defaultUnit: "sec" })).toBe(
    "cardio",
  );
  expect(isUnilateral(seed("ex_kh_rudern"))).toBe(true);
  expect(isUnilateral({ ...seed("ex_kh_rudern"), unilateral: false })).toBe(false);
  expect(cardioOf(seed("ex_laufband"))).toEqual({ mode: "dist", level: "incline" });
  expect(cardioOf(seed("ex_tennis"))).toEqual({ mode: "time", level: null });
  const custom = { ...seed("ex_laufband"), id: "c1", name: "Morning jog", aliases: [] };
  expect(cardioOf(custom)).toEqual({ mode: "dist", level: null });
  expect(cardioOf({ ...custom, cardioMode: "level" })).toEqual({ mode: "level", level: "level" });
  expect(cardioOf({ ...seed("ex_fahrrad"), cardioMode: "time" })).toEqual({
    mode: "time",
    level: null,
  });
});

test("regions follow the main muscle", () => {
  expect(regionOf(seed("ex_bankdruecken"))).toBe("chest");
  expect(regionOf(seed("ex_kreuzheben"))).toBe("back");
  expect(regionOf(seed("ex_laufband"))).toBe("cardio");
  expect(regionOf({ ...seed("ex_bankdruecken"), muscleGroups: [] })).toBeNull();
  expect(regionOf({ ...seed("ex_kniebeuge"), muscleGroups: [] })).toBe("legs");
  expect(regionOf({ ...seed("ex_bankdruecken"), category: "Cardio", defaultUnit: "kg" })).toBe(
    "cardio",
  );
});

test("search matches phrases, glued words and words in any order", () => {
  const fields = ["T-Bar Rudern brustgestützt"];
  expect(textMatches(fields, "t bar")).toBe(true);
  expect(textMatches(fields, "tbar")).toBe(true);
  expect(textMatches(fields, "rudern brust")).toBe(true);
  expect(textMatches(fields, "rudern t")).toBe(false);
  expect(textMatches(fields, "bar t")).toBe(false);
  expect(textMatches(fields, "")).toBe(true);
  expect(textMatches(["Bankdrücken", "Bench Press"], "press bench")).toBe(true);
});

test("finding by name tries name, alias, then the same words in any order", () => {
  expect(findExercise(seeds, "bankdrücken")?.id).toBe("ex_bankdruecken");
  expect(findExercise(seeds, "Bench Press (Barbell)")?.id).toBe("ex_bankdruecken");
  expect(findExercise(seeds, "Press Bench")?.id).toBe("ex_bankdruecken");
  expect(findExercise(seeds, "   ")).toBeNull();
  expect(findExercise(seeds, "Unknown lift")).toBeNull();
});

test("own notes, sides and the exercise form keep the stored fields they do not change", () => {
  const raw = { name: "Rudern", createdAt: 1, extra: "kept" };
  expect(withNote(raw, "  elbows in ", 9)).toEqual({ ...raw, myNote: "elbows in", updatedAt: 9 });
  const row = seed("ex_kh_rudern");
  expect(withUnilateral(row, raw, true, 9)).toBeNull();
  expect(withUnilateral(row, raw, false, 9)).toEqual({ ...raw, unilateral: false, updatedAt: 9 });

  const form = { ...exerciseForm(null, "  Cable kickback "), aliases: "glute bridge, , hip" };
  expect(savedExercise(form, null, undefined, seeds, 9)).toEqual({
    name: "Cable kickback",
    fields: {
      name: "Cable kickback",
      category: "Push",
      muscleGroups: [],
      equipment: "Langhantel",
      defaultUnit: "kg",
      notes: "",
      aliases: ["glute bridge", "hip"],
      isCustom: true,
      unilateral: false,
      createdAt: 9,
      updatedAt: 9,
    },
  });
  expect(savedExercise({ ...form, name: " " }, null, undefined, seeds, 9)).toEqual({
    problem: "needName",
  });
  const bench = seed("ex_bankdruecken");
  expect(
    savedExercise({ ...form, name: ` ${bench.name.toUpperCase()}` }, null, undefined, seeds, 9),
  ).toEqual({ problem: "exists", dup: bench });
  const edited = savedExercise(exerciseForm(row, ""), row, raw, seeds, 20);
  expect(edited.fields).toMatchObject({ extra: "kept", isCustom: false, unilateral: true });
  expect(edited.fields?.createdAt).toBe(1);
});
