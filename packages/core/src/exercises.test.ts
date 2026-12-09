import { expect, test } from "vite-plus/test";
import {
  cardioOf,
  exerciseOf,
  findExercise,
  isUnilateral,
  kindOf,
  regionOf,
  seedExercises,
  textMatches,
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
