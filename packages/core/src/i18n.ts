import type { Category, Equipment, Muscle, Region } from "./exercises.ts";

type Plural = { one?: string; other: string };
type Message = string | Plural;

const en = {
  "category.Push": "Push",
  "category.Pull": "Pull",
  "category.Legs": "Legs",
  "category.Core": "Core",
  "category.Cardio": "Cardio",
  "category.Full Body": "Full body",
  "equipment.Langhantel": "Barbell",
  "equipment.Kurzhantel": "Dumbbell",
  "equipment.Kettlebell": "Kettlebell",
  "equipment.Maschine": "Machine",
  "equipment.Kabel": "Cable",
  "equipment.Körpergewicht": "Bodyweight",
  "equipment.Band": "Band",
  "muscle.Brust": "Chest",
  "muscle.Schulter": "Shoulders",
  "muscle.Hintere Schulter": "Rear delts",
  "muscle.Trizeps": "Triceps",
  "muscle.Bizeps": "Biceps",
  "muscle.Unterarme": "Forearms",
  "muscle.Rücken": "Back",
  "muscle.Trapez": "Traps",
  "muscle.Unterer Rücken": "Lower back",
  "muscle.Bauch": "Abs",
  "muscle.Quadrizeps": "Quads",
  "muscle.Beinbeuger": "Hamstrings",
  "muscle.Gesäß": "Glutes",
  "muscle.Adduktoren": "Adductors",
  "muscle.Abduktoren": "Abductors",
  "muscle.Waden": "Calves",
  "muscle.Ausdauer": "Endurance",
  "region.chest": "Chest",
  "region.back": "Back",
  "region.shoulders": "Shoulders",
  "region.arms": "Arms",
  "region.legs": "Legs",
  "region.core": "Core",
  "region.cardio": "Cardio",
  "level.incline": "Incline",
  "level.level": "Level",
  "level.floors": "Floors",
  "level.weight": "Weight",
  "sets.count": { one: "{count} set", other: "{count} sets" },
};

export type Key = keyof typeof en;

const de: Record<Key, Message> = {
  "category.Push": "Push",
  "category.Pull": "Pull",
  "category.Legs": "Beine",
  "category.Core": "Rumpf",
  "category.Cardio": "Cardio",
  "category.Full Body": "Ganzkörper",
  "equipment.Langhantel": "Langhantel",
  "equipment.Kurzhantel": "Kurzhantel",
  "equipment.Kettlebell": "Kettlebell",
  "equipment.Maschine": "Maschine",
  "equipment.Kabel": "Kabel",
  "equipment.Körpergewicht": "Körpergewicht",
  "equipment.Band": "Band",
  "muscle.Brust": "Brust",
  "muscle.Schulter": "Schulter",
  "muscle.Hintere Schulter": "Hintere Schulter",
  "muscle.Trizeps": "Trizeps",
  "muscle.Bizeps": "Bizeps",
  "muscle.Unterarme": "Unterarme",
  "muscle.Rücken": "Rücken",
  "muscle.Trapez": "Trapez",
  "muscle.Unterer Rücken": "Unterer Rücken",
  "muscle.Bauch": "Bauch",
  "muscle.Quadrizeps": "Quadrizeps",
  "muscle.Beinbeuger": "Beinbeuger",
  "muscle.Gesäß": "Gesäß",
  "muscle.Adduktoren": "Adduktoren",
  "muscle.Abduktoren": "Abduktoren",
  "muscle.Waden": "Waden",
  "muscle.Ausdauer": "Ausdauer",
  "region.chest": "Brust",
  "region.back": "Rücken",
  "region.shoulders": "Schultern",
  "region.arms": "Arme",
  "region.legs": "Beine",
  "region.core": "Core",
  "region.cardio": "Cardio",
  "level.incline": "Steigung",
  "level.level": "Stufe",
  "level.floors": "Etagen",
  "level.weight": "Gewicht",
  "sets.count": { one: "{count} Satz", other: "{count} Sätze" },
};

const messages = { en, de };

export type Language = keyof typeof messages;
export const languages: readonly Language[] = ["en", "de"];

export const pickLanguage = (tags: readonly string[]): Language =>
  tags.map((tag) => tag.split("-")[0]).find((base) => base === "de" || base === "en") ?? "en";

export function translator(language: Language) {
  const number = new Intl.NumberFormat(language);
  return (key: Key, vars: Record<string, number | string> = {}) => {
    const message: Message = messages[language][key];
    const text =
      typeof message === "string" ? message : (vars.count === 1 && message.one) || message.other;
    return text.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = vars[name];
      return typeof value === "number" ? number.format(value) : (value ?? `{${name}}`);
    });
  };
}

export type Translate = ReturnType<typeof translator>;

export const categoryLabel = (t: Translate, category: Category) => t(`category.${category}`);
export const equipmentLabel = (t: Translate, equipment: Equipment) => t(`equipment.${equipment}`);
export const muscleLabel = (t: Translate, muscle: Muscle) => t(`muscle.${muscle}`);
export const regionLabel = (t: Translate, region: Region) => t(`region.${region}`);
