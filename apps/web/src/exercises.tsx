import {
  equipments,
  exerciseMatches,
  kindOf,
  regionOf,
  regions,
  type Exercise,
} from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import {
  exerciseName,
  categoryLabel,
  equipmentLabel,
  muscleLabel,
  regionLabel,
} from "@trainio/core/i18n";
import type { Model } from "@trainio/core/model";
import { useDeferredValue, useState } from "react";
import { openExerciseDetail, openExerciseForm } from "./exercise-detail.tsx";
import { Icon } from "./icons.tsx";
import { exerciseSorts, uiState, type UiState } from "./store.ts";
import { Dropdown, EmptyState, language, relDays, t } from "./ui.tsx";

const regionKeys = regions.map(([region]) => region);
let query = "";
export const exerciseQuery = () => query;
const byName = (a: Exercise, b: Exercise) =>
  exerciseName(t, a).localeCompare(exerciseName(t, b), language);
const sortLabels = {
  az: "sort.az",
  recent: "sort.recent",
  freq: "sort.freq",
  strong: "sort.strong",
} as const;

export function RegionDot({ exercise }: { exercise: Exercise }) {
  const region = regionOf(exercise);
  const i = region ? regionKeys.indexOf(region) : -1;
  return (
    <span className={`cat-dot reg-${i < 0 ? "x" : i}`}>
      {region ? t(`region.short.${region}`) : "·"}
    </span>
  );
}

export function Exercises({
  model,
  f,
  today,
  ui,
}: {
  model: Model;
  f: Format;
  today: number;
  ui: UiState;
}) {
  const [text, setText] = useState(query);
  const search = useDeferredValue(text);
  const region = regionKeys.find((r) => r === ui.exRegion) ?? "all";
  const equipment = ui.exEquipment;
  const set = (patch: Partial<UiState>) => uiState.set({ ...ui, ...patch });
  const meta = (id: string) => {
    const ss = model.index.sessions.get(id) ?? [];
    return {
      n: ss.length,
      last: ss.at(-1)?.day ?? null,
      best: ss.reduce((m, s) => Math.max(m, s.kind === "strength" ? s.best : 0), 0),
    };
  };
  const items = model.exercises
    .filter(
      (e) =>
        (region === "all" || regionOf(e) === region) &&
        (equipment === "all" ||
          (equipment === "custom" ? e.isCustom : e.equipment === equipment)) &&
        (!search.trim() ||
          exerciseMatches(e, search, [
            exerciseName(t, e),
            e.equipment,
            e.category,
            equipmentLabel(t, e.equipment),
            categoryLabel(t, e.category),
            ...[regionOf(e)].flatMap((r) => (r ? [regionLabel(t, r)] : [])),
          ])),
    )
    .map((e) => ({ e, m: meta(e.id) }));
  items.sort((a, b) =>
    ui.exSort === "recent"
      ? (b.m.last ?? 0) - (a.m.last ?? 0) || byName(a.e, b.e)
      : ui.exSort === "freq"
        ? b.m.n - a.m.n || byName(a.e, b.e)
        : ui.exSort === "strong"
          ? b.m.best - a.m.best || byName(a.e, b.e)
          : byName(a.e, b.e),
  );

  const right = (e: Exercise, m: ReturnType<typeof meta>) => {
    if (!m.n) return null;
    const pr = model.records.get(e.id);
    const num = (key: string) => (typeof pr?.[key] === "number" ? pr[key] : 0);
    const kind = kindOf(e);
    const value =
      kind === "cardio"
        ? num("bestKmh")
          ? `${f.number(num("bestKmh"), 1)} km/h`
          : num("bestDurSec")
            ? f.duration(num("bestDurSec"))
            : `${m.n}×`
        : kind === "kg" && num("best1RM")
          ? f.weight(num("best1RM"), 0)
          : kind !== "kg" && pr
            ? `${num("bestReps") || "–"}${kind === "sec" ? "" : ` ${t("unit.repsShort")}`}`
            : `${m.n}×`;
    return (
      <>
        <b>{value}</b>
        {m.last === null ? "" : relDays(m.last, today)}
      </>
    );
  };

  return (
    <>
      <div className="search">
        <input
          className="input"
          id="exQ"
          type="search"
          placeholder={t("exercises.search")}
          value={text}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => {
            query = event.target.value;
            setText(query);
          }}
        />
        <Icon name="search" />
      </div>
      <div className="chips mt-12" aria-label={t("exercises.muscleGroup")}>
        {(["all", ...regionKeys] as const).map((c) => (
          <button
            key={c}
            className={`chip ${region === c ? "active" : ""}`}
            data-act="exCat"
            data-v={c}
            onClick={() => set({ exRegion: c })}
          >
            {c === "all" ? t("exercises.all") : regionLabel(t, c)}
          </button>
        ))}
      </div>
      <div className="chips mt-8" aria-label={t("exercises.equipment")}>
        {(["all", ...equipments, "custom"] as const).map((c) => (
          <button
            key={c}
            className={`chip soft ${equipment === c ? "active" : ""}`}
            data-act="exEq"
            data-v={c}
            onClick={() => set({ exEquipment: c })}
          >
            {c === "all"
              ? t("exercises.anyEquipment")
              : c === "custom"
                ? t("exercises.custom")
                : equipmentLabel(t, c)}
          </button>
        ))}
      </div>
      <div className="row between mt-12">
        <span className="grow" />
        <Dropdown
          className="select"
          style={{ width: "auto", minHeight: 38, paddingTop: 4, paddingBottom: 4, fontSize: 14 }}
          ariaLabel={t("exercises.sort")}
          value={ui.exSort}
          options={exerciseSorts}
          label={(k) => t(sortLabels[k])}
          onChange={(exSort) => set({ exSort })}
        />
      </div>
      <div className="ex-list mt-8" id="exList">
        {items.length ? (
          items.map(({ e, m }) => (
            <button
              key={e.id}
              className="ex-item"
              data-act="openExercise"
              data-id={e.id}
              onClick={() => void openExerciseDetail(e.id)}
            >
              <RegionDot exercise={e} />
              <span className="grow" style={{ minWidth: 0 }}>
                <div className="bold ellipsis">
                  {`${exerciseName(t, e)} `}
                  {e.isCustom ? (
                    <span className="badge" style={{ verticalAlign: 1 }}>
                      {t("exercises.custom")}
                    </span>
                  ) : (
                    ""
                  )}
                </div>
                <div className="ex-meta ellipsis">
                  {`${e.muscleGroups.map((mg) => muscleLabel(t, mg)).join(", ") || "–"} · ${equipmentLabel(t, e.equipment)}`}
                </div>
              </span>
              <span className="ex-right">{right(e, m)}</span>
            </button>
          ))
        ) : (
          <div className="card" style={{ gridColumn: "1/-1" }}>
            <EmptyState
              icon="search"
              title={t("exercises.noneTitle")}
              text={t("exercises.noneText")}
            >
              <button
                className="btn btn-primary"
                data-act="exNew"
                onClick={() => void openExerciseForm(model, null, query)}
              >
                <Icon name="plus" />
                {` ${t("exercises.new")}`}
              </button>
            </EmptyState>
          </div>
        )}
      </div>
    </>
  );
}
