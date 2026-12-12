import { formatClock } from "@trainio/core/dates";
import {
  addSet,
  cardioValue,
  completeSet,
  goalReps,
  goalWeight,
  hintsFor,
  minutesText,
  restLeft,
  setValue,
  stopRest,
  workSets,
  type Draft,
  type DraftEntry,
  type DraftSet,
} from "@trainio/core/draft";
import { cardioOf, kindOf, type Cardio, type ExerciseKind } from "@trainio/core/exercises";
import { formatter } from "@trainio/core/format";
import { keyOf } from "@trainio/core/docs";
import type { Model } from "@trainio/core/model";
import { contextOf, saveWorkout } from "@trainio/core/save";
import { goalsOf, goalsReached } from "@trainio/core/goals";
import { goalsWithReached } from "@trainio/core/summary";
import { workoutOf } from "@trainio/core/workouts";
import { router } from "expo-router";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, weightInput, type Unit } from "@trainio/core/units";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNow, workoutDraft } from "./draft.ts";
import { language, t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { saveSettings, store, useModel } from "./store.ts";
import { finished } from "./summary.ts";
import { type Palette, usePalette } from "./theme.ts";

const problemText = {
  duration: "wo.needDuration",
  weight: "wo.needWeight",
  reps: "wo.needReps",
  seconds: "wo.needSeconds",
} as const;

const ctxOf = (model: Model) => contextOf(model, Date.now(), newId);

function complete(model: Model, ei: number, si: number) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const result = completeSet(draft, ctxOf(model), ei, si);
  workoutDraft.set(result.draft);
  if (result.problem) Alert.alert(t(problemText[result.problem]));
  else if (result.allDone) Alert.alert(t("wo.allDone"));
}

/** Saving: the workout and its records go to the store, the draft goes away. */
async function finish(model: Model) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const result = saveWorkout(model, draft, ctxOf(model));
  await Promise.all([
    store.put(result.fields, keyOf("workouts", result.id)),
    ...result.records.map((r) => store.put(r.fields, keyOf("prs", r.id))),
    ...result.removes.map((id) => store.remove({ id: keyOf("prs", id) })),
  ]);
  workoutDraft.set(null);
  const workout = workoutOf(result.id, result.fields);
  if (draft.editing || !workout) {
    Alert.alert(t("fin.updated"));
    return;
  }
  const reached = goalsReached(goalsOf(model.settingsFields), workout, model.settings.e1rmFormula);
  if (reached.length)
    await saveSettings({
      goals: goalsWithReached(
        model.settingsFields.goals,
        new Set(reached.map((r) => r.goal.id)),
        Date.now(),
      ),
    });
  finished.set({ id: result.id, draft, results: result.results, reached });
  router.push("/summary");
}

/** Asks before finishing as the setting says; a workout with nothing done always asks. */
function askFinish(model: Model, draft: Draft) {
  const open = draft.entries.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
  const done = draft.entries.some((e) => e.sets.some((s) => s.done));
  const ask = model.settings.finishConfirm;
  if (done && !(ask === "always" || (ask === "open" && open))) {
    void finish(model);
    return;
  }
  Alert.alert(
    done ? t(draft.editing ? "fin.saveTitle" : "fin.title") : t("fin.noneTitle"),
    done ? (open ? t("fin.open", { count: open }) : t("fin.allDone")) : t("fin.noneText"),
    [
      { text: t("dialog.cancel"), style: "cancel" },
      {
        text: t(done && !draft.editing ? "fin.ok" : "wo.save"),
        onPress: () => void finish(model),
      },
    ],
  );
}

/** A number field that commits when the keyboard leaves it. */
function Field({
  value,
  hint,
  keyboard,
  commit,
  c,
}: {
  value: string;
  hint: string;
  keyboard: "decimal-pad" | "number-pad" | "numbers-and-punctuation";
  commit: (text: string) => void;
  c: Palette;
}) {
  return (
    <TextInput
      key={value}
      defaultValue={value}
      placeholder={hint}
      placeholderTextColor={c.textFaint}
      keyboardType={keyboard}
      selectTextOnFocus
      onEndEditing={(e) => {
        if (e.nativeEvent.text !== value) commit(e.nativeEvent.text);
      }}
      style={{
        flex: 1,
        textAlign: "center",
        color: c.text,
        fontSize: 17,
        fontWeight: "600",
        backgroundColor: c.surface2,
        borderRadius: c.radius,
        paddingVertical: 10,
      }}
    />
  );
}

function SetRow({
  model,
  draft,
  en,
  ei,
  si,
  s,
  kind,
  unit,
  c,
}: {
  model: Model;
  draft: Draft;
  en: DraftEntry;
  ei: number;
  si: number;
  s: DraftSet;
  kind: ExerciseKind;
  unit: Unit;
  c: Palette;
}) {
  const hints = hintsFor(draft, ctxOf(model), ei, si);
  const count = kind === "sec" ? s.durationSec : s.reps;
  const put = (field: "weightKg" | "reps" | "durationSec", value: number | null) => {
    const live = workoutDraft.get();
    if (live) workoutDraft.set(setValue(live, ei, si, field, value));
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, opacity: s.done ? 0.6 : 1 }}>
      <Text style={{ width: 28, textAlign: "center", color: c.textDim, fontWeight: "700" }}>
        {s.warmup ? "W" : String(workSets(en).indexOf(s) + 1)}
      </Text>
      {kind === "kg" ? (
        <Field
          c={c}
          value={weightInput(s.weightKg, unit)}
          hint={weightInput(hints.weightKg, unit)}
          keyboard="decimal-pad"
          commit={(text) => {
            const v = parseNumber(text);
            put("weightKg", v === null ? null : fromUnit(v, unit));
          }}
        />
      ) : null}
      <Field
        c={c}
        value={count === null ? "" : String(count)}
        hint={hints.count === null ? "" : String(hints.count)}
        keyboard="number-pad"
        commit={(text) => {
          const v = parseNumber(text);
          put(kind === "sec" ? "durationSec" : "reps", v === null ? null : Math.round(v));
        }}
      />
      <Pressable
        accessibilityLabel={t("wo.set")}
        onPress={() => complete(model, ei, si)}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: s.done ? c.accent : c.surface2,
        }}
      >
        <Icon name="check" size={20} color={s.done ? c.accentInk : c.textDim} />
      </Pressable>
    </View>
  );
}

/** One more set (or section) at the end of an entry. */
function AddSet({ model, ei, c }: { model: Model; ei: number; c: Palette }) {
  return (
    <Pressable
      onPress={() => {
        const live = workoutDraft.get();
        if (live) workoutDraft.set(addSet(live, ctxOf(model), ei));
      }}
      style={{
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: 6,
        paddingVertical: 8,
      }}
    >
      <Icon name="plus" size={18} color={c.textDim} />
      <Text style={{ color: c.textDim, fontWeight: "600" }}>{t("wo.set")}</Text>
    </Pressable>
  );
}

const levelHead = (level: Cardio["level"]) =>
  level === "incline"
    ? t("cd.inclineHead")
    : level === "weight"
      ? "kg"
      : level
        ? t(`level.${level}`)
        : "";

/** A cardio entry's sections: minutes, the distance and the level where the exercise has them. */
function CardioSets({
  model,
  draft,
  en,
  ei,
  c,
}: {
  model: Model;
  draft: Draft;
  en: DraftEntry;
  ei: number;
  c: Palette;
}) {
  const exercise = model.exerciseById.get(en.exerciseId);
  const info = exercise ? cardioOf(exercise) : { mode: "time" as const, level: null };
  const dist = info.mode === "dist";
  const level = info.level;
  const f = formatter(language, model.settings.unit);
  const put = (si: number, field: "durationSec" | "distKm" | "level", text: string) => {
    const live = workoutDraft.get();
    if (live) workoutDraft.set(setValue(live, ei, si, field, cardioValue(field, text)));
  };
  const head = {
    flex: 1,
    textAlign: "center",
    color: c.textFaint,
    fontSize: 11,
    fontWeight: "700",
  } as const;
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8, paddingRight: 52, paddingLeft: 36 }}>
        <Text style={head}>{t("cd.minutes").toUpperCase()}</Text>
        {dist ? <Text style={head}>KM</Text> : null}
        {level ? <Text style={head}>{levelHead(level).toUpperCase()}</Text> : null}
      </View>
      {en.sets.map((s, si) => {
        const hints = hintsFor(draft, ctxOf(model), ei, si);
        return (
          <View
            key={s.uid}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              opacity: s.done ? 0.6 : 1,
            }}
          >
            <Text style={{ width: 28, textAlign: "center", color: c.textDim, fontWeight: "700" }}>
              {String(si + 1)}
            </Text>
            <Field
              c={c}
              value={minutesText(s.durationSec)}
              hint={hints.durationSec ? minutesText(hints.durationSec) : "min"}
              keyboard="numbers-and-punctuation"
              commit={(text) => put(si, "durationSec", text)}
            />
            {dist ? (
              <Field
                c={c}
                value={s.distKm === null ? "" : f.number(s.distKm, 3)}
                hint={hints.distKm ? f.number(hints.distKm, 2) : "km"}
                keyboard="decimal-pad"
                commit={(text) => put(si, "distKm", text)}
              />
            ) : null}
            {level ? (
              <Field
                c={c}
                value={s.level === null ? "" : f.number(s.level, 1)}
                hint={hints.level === null ? "–" : f.number(hints.level, 1)}
                keyboard="decimal-pad"
                commit={(text) => put(si, "level", text)}
              />
            ) : null}
            <Pressable
              accessibilityLabel={t(s.done ? "cd.sectionUndo" : "cd.sectionDone")}
              onPress={() => complete(model, ei, si)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: s.done ? c.accent : c.surface2,
              }}
            >
              <Icon name="check" size={20} color={s.done ? c.accentInk : c.textDim} />
            </Pressable>
          </View>
        );
      })}
      <AddSet model={model} ei={ei} c={c} />
    </>
  );
}

function Entry({
  model,
  draft,
  en,
  ei,
  c,
}: {
  model: Model;
  draft: Draft;
  en: DraftEntry;
  ei: number;
  c: Palette;
}) {
  const kind = kindOf(model.exerciseById.get(en.exerciseId));
  const unit = model.settings.unit;
  const f = formatter(language, unit);
  const weight = goalWeight(en);
  const done = en.sets.filter((s) => s.done).length;
  return (
    <View
      style={{
        ...c.card,
        padding: 14,
        gap: 10,
        // Fokus: only the exercise being trained stands out.
        opacity: c.design === "fokus" && draft.selected && draft.selected.entry !== ei ? 0.45 : 1,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>{en.exerciseName}</Text>
          {kind === "cardio" ? null : (
            <Text style={{ color: c.textDim, fontSize: 13, marginTop: 2 }}>
              {`${workSets(en).length} × ${goalReps(en, kind)}${kind === "sec" ? " s" : ""}${en.uni ? t("wo.perSide") : ""}${weight ? ` · ${f.weight(weight)}` : ""}`}
            </Text>
          )}
        </View>
        <Text
          style={{ color: done === en.sets.length ? c.accentText : c.textDim, fontWeight: "700" }}
        >
          {`${done}/${en.sets.length}`}
        </Text>
      </View>
      {kind === "cardio" ? (
        <CardioSets model={model} draft={draft} en={en} ei={ei} c={c} />
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: 8, paddingRight: 52, paddingLeft: 36 }}>
            {kind === "kg" ? (
              <Text
                style={{
                  flex: 1,
                  textAlign: "center",
                  color: c.textFaint,
                  fontSize: 11,
                  fontWeight: "700",
                }}
              >
                {unit.toUpperCase()}
              </Text>
            ) : null}
            <Text
              style={{
                flex: 1,
                textAlign: "center",
                color: c.textFaint,
                fontSize: 11,
                fontWeight: "700",
              }}
            >
              {(kind === "sec" ? t("wo.seconds") : t("wo.reps")).toUpperCase()}
            </Text>
          </View>
          {en.sets.map((s, si) => (
            <SetRow
              key={s.uid}
              model={model}
              draft={draft}
              en={en}
              ei={ei}
              si={si}
              s={s}
              kind={kind}
              unit={unit}
              c={c}
            />
          ))}
          <AddSet model={model} ei={ei} c={c} />
        </>
      )}
    </View>
  );
}

function Rest({ draft, now, c }: { draft: Draft; now: number; c: Palette }) {
  const left = restLeft(draft, now);
  if (left === null || !draft.rest) return null;
  const next = draft.rest.next;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: c.accentSoft,
        borderRadius: c.radius,
        padding: 12,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "700" }}>
          {t("rest.label").toUpperCase()}
        </Text>
        <Text style={{ color: c.text, fontSize: 24, fontWeight: "700" }}>
          {left > 0 ? formatClock(Math.ceil(left)) : t("rest.go")}
        </Text>
        {next ? (
          <Text style={{ color: c.textDim, fontSize: 12 }}>
            {t("rest.next", { name: next.name, n: next.set })}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={() => {
          const live = workoutDraft.get();
          if (live) workoutDraft.set(stopRest(live));
        }}
        style={{
          backgroundColor: c.surface,
          borderRadius: c.radius,
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        <Text style={{ color: c.text, fontWeight: "600" }}>{t("rest.skip")}</Text>
      </Pressable>
    </View>
  );
}

/** The running workout: its exercises and sets, the rest, finishing. */
export function Workout({ draft }: { draft: Draft }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const now = useNow();
  const sets = draft.entries.flatMap((e) => e.sets);
  const done = sets.filter((s) => s.done).length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 16,
          paddingTop: insets.top + 10,
          paddingBottom: 10,
          borderBottomColor: c.border,
          borderBottomWidth: 1,
          backgroundColor: c.bg,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>
            {draft.name}
          </Text>
          <Text style={{ color: c.textDim, fontSize: 13, marginTop: 2 }}>
            {`${formatClock(Math.max(0, Math.floor((now - draft.startedAt) / 1000)))}  ·  ${done}/${sets.length} ${t("wo.sets")}`}
          </Text>
        </View>
        <Pressable
          onPress={() => askFinish(model, draft)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            backgroundColor: c.btnBg,
            borderRadius: c.radius,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <Icon name="check" size={18} color={c.btnFg} />
          <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("wo.done")}</Text>
        </Pressable>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 10, padding: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <Rest draft={draft} now={now} c={c} />
        {draft.entries.map((en, ei) => (
          <Entry key={en.uid} model={model} draft={draft} en={en} ei={ei} c={c} />
        ))}
      </ScrollView>
    </View>
  );
}
