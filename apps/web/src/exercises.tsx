import type { Session } from "@trainio/core/analytics";
import {
  cardioOf,
  exerciseMatches,
  kindOf,
  regionOf,
  regions,
  type Exercise,
  type Region,
} from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import { categoryLabel, equipmentLabel, muscleLabel, regionLabel } from "@trainio/core/i18n";
import type { Model } from "@trainio/core/model";
import { recordOf } from "@trainio/core/records";
import { useDeferredValue, useState } from "react";
import { Icon, icons, language, Segmented, Sheet, t } from "./ui.tsx";

type Filter = "all" | Region;
const filters: readonly Filter[] = ["all", ...regions.map(([region]) => region)];

export function Exercises({ model, f }: { model: Model; f: Format }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const search = useDeferredValue(query);
  const shown = model.exercises
    .filter((e) => (filter === "all" || regionOf(e) === filter) && exerciseMatches(e, search))
    .sort((a, b) => a.name.localeCompare(b.name, language));
  const exercise = open ? model.exerciseById.get(open) : undefined;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-32">
      <h1 className="font-display text-heading font-semibold">{t("tab.exercises")}</h1>
      <label className="mt-4 flex min-h-11 items-center gap-2 rounded-(--radius-control) bg-surface px-3 text-dim focus-within:outline-2 focus-within:outline-ink">
        <Icon d={icons.search} />
        <input
          type="search"
          className="min-w-0 flex-1 bg-transparent py-2 text-ink placeholder:text-dim focus-visible:outline-none"
          placeholder={t("exercises.search")}
          aria-label={t("exercises.search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="mt-3">
        <Segmented
          name={t("exercises.filter")}
          options={filters}
          value={filter}
          label={(option) => (option === "all" ? t("exercises.all") : regionLabel(t, option))}
          onPick={setFilter}
        />
      </div>
      <p className="mt-4 mb-2 text-caption text-dim">
        {t("exercises.count", { count: shown.length })}
      </p>
      <ul className="flex flex-col divide-y divide-line rounded-(--radius-card) bg-surface">
        {shown.map((e) => (
          <li key={e.id}>
            <button
              className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
              onClick={() => setOpen(e.id)}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.name}</span>
                <span className="block truncate text-caption text-dim">
                  {[
                    e.muscleGroups.map((m) => muscleLabel(t, m)).join(", "),
                    equipmentLabel(t, e.equipment),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </span>
              {e.isCustom && (
                <span className="rounded-full bg-raised px-2 py-0.5 text-caption text-dim">
                  {t("exercises.custom")}
                </span>
              )}
              <Icon d={icons.chevron} size={16} />
            </button>
          </li>
        ))}
      </ul>
      {exercise && (
        <ExerciseSheet exercise={exercise} model={model} f={f} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

function ExerciseSheet({
  exercise,
  model,
  f,
  onClose,
}: {
  exercise: Exercise;
  model: Model;
  f: Format;
  onClose: () => void;
}) {
  const sessions = model.index.sessions.get(exercise.id) ?? [];
  const record = recordOf(model.index, exercise.id, exercise.name, 0);
  const number = (key: string) => {
    const value = record?.[key];
    return typeof value === "number" && value > 0 ? value : null;
  };
  const cardio = kindOf(exercise) === "cardio";
  const level = cardioOf(exercise).level;
  const bests = cardio
    ? ([
        [t("record.longest"), number("bestDurSec"), (v: number) => f.duration(v)],
        [t("record.farthest"), number("bestKm"), (v: number) => `${f.number(v, 2)} km`],
        [t("record.fastest"), number("bestKmh"), (v: number) => `${f.number(v, 1)} km/h`],
      ] as const)
    : ([
        [t("record.e1rm"), number("best1RM"), (v: number) => f.weight(v)],
        [
          t("record.heaviest"),
          number("bestWeightKg"),
          (v: number) => `${f.weight(v)} × ${number("bestReps") ?? 0}`,
        ],
        [t("record.volume"), number("bestVolume"), (v: number) => f.volume(v)],
      ] as const);
  const recent = sessions.slice(-8).reverse();

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <p className="text-dim">
        {[
          categoryLabel(t, exercise.category),
          equipmentLabel(t, exercise.equipment),
          ...exercise.muscleGroups.map((m) => muscleLabel(t, m)),
        ].join(", ")}
      </p>
      {exercise.notes && (
        <p className="mt-4 rounded-(--radius-card) bg-surface p-4">{exercise.notes}</p>
      )}
      <h3 className="mt-8 mb-3 flex items-center gap-2 font-display text-title font-semibold">
        <Icon d={icons.trophy} />
        {t("record.title")}
      </h3>
      <dl className="grid grid-cols-3 gap-2">
        {bests.map(([label, value, show]) => (
          <div key={label} className="rounded-(--radius-card) bg-surface p-3">
            <dt className="text-caption text-dim">{label}</dt>
            <dd className="mt-1 font-display font-semibold text-gold">
              {value === null ? "–" : show(value)}
            </dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-8 mb-3 font-display text-title font-semibold">{t("exercise.history")}</h3>
      {recent.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-(--radius-card) bg-surface">
          {recent.map((s) => (
            <li key={s.workoutId} className="flex justify-between gap-4 px-4 py-3">
              <span className="text-dim">
                {f.day(s.date, { day: "numeric", month: "short", year: "2-digit" })}
              </span>
              <span className="text-right font-semibold">
                {sessionText(s, f, level ? t(`level.${level}`) : null)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-(--radius-card) bg-surface p-4 text-dim">{t("exercise.never")}</p>
      )}
    </Sheet>
  );
}

const sessionText = (s: Session, f: Format, levelName: string | null) => {
  if (s.kind === "cardio")
    return [
      s.seconds ? f.duration(s.seconds) : null,
      s.km ? `${f.number(s.km, 2)} km` : null,
      levelName && s.level ? `${levelName} ${f.number(s.level, 1)}` : null,
    ]
      .filter(Boolean)
      .join(", ");
  if (s.bestSet && s.bestSet.weight > 0) return `${f.weight(s.bestSet.weight)} × ${s.bestSet.reps}`;
  return t("sets.count", { count: s.sets });
};
