import { exerciseMatches, regionOf, regions, type Exercise } from "@trainio/core/exercises";
import { exerciseName, equipmentLabel, muscleLabel, regionLabel } from "@trainio/core/i18n";
import { useDeferredValue, useState } from "react";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { openExerciseForm } from "./exercise-detail.tsx";
import { RegionDot } from "./exercises.tsx";
import { Icon } from "./icons.tsx";
import { useModel } from "./store.ts";
import { EmptyState, language, t } from "./ui.tsx";

const regionKeys = regions.map(([region]) => region);
const byName = (a: Exercise, b: Exercise) =>
  exerciseName(t, a).localeCompare(exerciseName(t, b), language);
type Category = "all" | (typeof regionKeys)[number];

function Picker({
  dialog,
  multi,
  title,
  start,
}: {
  dialog: Dialog<string[]>;
  multi: boolean;
  title: string;
  start: Category;
}) {
  const model = useModel();
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [category, setCategory] = useState<Category>(start);
  const query = useDeferredValue(text);

  const usage = new Map<string, number>();
  for (const row of model.index.rows)
    for (const id of [...row.exercises, ...Object.keys(row.cardioBy)])
      usage.set(id, (usage.get(id) ?? 0) + 1);
  const used = (e: Exercise) => usage.get(e.id) ?? 0;
  const list = model.exercises
    .filter(
      (e) =>
        (category === "all" || regionOf(e) === category) &&
        (!query.trim() || exerciseMatches(e, query, [exerciseName(t, e)])),
    )
    .sort(byName);
  if (!query.trim() && (category === "all" || category === "cardio"))
    list.sort((a, b) => used(b) - used(a) || byName(a, b));

  const pick = (id: string) => {
    if (!multi) return dialog.close([id]);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const create = async () => {
    const id = await openExerciseForm(model, null, text);
    if (!id) return;
    if (!multi) dialog.close([id]);
    else setPicked((p) => [...p, id]);
  };
  const newButton = (
    <button className="btn btn-secondary" data-x="new" onClick={() => void create()}>
      <Icon name="plus" />
      {` ${t("exercises.new")}`}
    </button>
  );

  return (
    <Modal
      dialog={dialog.id}
      title={title}
      size="full"
      foot={
        multi ? (
          <>
            {newButton}
            <button
              className="btn btn-primary"
              data-x="ok"
              id="pkOk"
              disabled={!picked.length}
              onClick={() => dialog.close(picked)}
            >
              {picked.length ? t("pick.addCount", { count: picked.length }) : t("pick.add")}
            </button>
          </>
        ) : (
          newButton
        )
      }
    >
      <div className="search">
        <input
          className="input"
          id="pkQ"
          placeholder={t("pick.search")}
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Icon name="search" />
      </div>
      <div className="chips mt-12" id="pkCats">
        {(["all", ...regionKeys] as const).map((c) => (
          <button
            key={c}
            className={`chip ${category === c ? "active" : ""}`}
            data-c={c}
            onClick={() => setCategory(c)}
          >
            {c === "all" ? t("exercises.all") : regionLabel(t, c)}
          </button>
        ))}
      </div>
      <div className="col mt-12" id="pkList" style={{ gap: 8 }}>
        {list.length ? (
          list.map((e) => {
            const at = picked.indexOf(e.id);
            return (
              <button
                key={e.id}
                className={`ex-item ${at >= 0 ? "picked" : ""}`}
                data-pick={e.id}
                onClick={() => pick(e.id)}
              >
                <RegionDot exercise={e} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <div className="bold ellipsis">{exerciseName(t, e)}</div>
                  <div className="ex-meta ellipsis">
                    {`${e.muscleGroups.map((m) => muscleLabel(t, m)).join(", ")} · ${equipmentLabel(t, e.equipment)}`}
                  </div>
                </span>
                {at >= 0 ? (
                  <span className="badge accent">{at + 1}</span>
                ) : used(e) ? (
                  <span className="tiny dim">{`${used(e)}×`}</span>
                ) : null}
              </button>
            );
          })
        ) : (
          <EmptyState icon="search" title={t("pick.noneTitle")} text={t("pick.noneText")} />
        )}
      </div>
    </Modal>
  );
}

/** Lets the user choose exercises from the library; resolves with their ids in picking order. */
export const pickExercises = ({
  multi = true,
  title = t("pick.title"),
  category = "all",
}: { multi?: boolean; title?: string; category?: Category } = {}) =>
  openDialog<string[]>((dialog) => (
    <Picker dialog={dialog} multi={multi} title={title} start={category} />
  ));
