import { entryName, exerciseName } from "@trainio/core/i18n";
import { formatClock } from "@trainio/core/dates";
import {
  addSet,
  cardioValue,
  deleteSet,
  elapsedSeconds,
  focusIndex,
  openIndex,
  restoreSet,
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
import { feature } from "@trainio/core/settings";
import { keyOf } from "@trainio/core/docs";
import type { Model } from "@trainio/core/model";
import { contextOf, saveWorkout } from "@trainio/core/save";
import { goalsOf, goalsReached } from "@trainio/core/goals";
import { goalsWithReached } from "@trainio/core/summary";
import { workoutOf } from "@trainio/core/workouts";
import { router } from "expo-router";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, weightInput, type Unit } from "@trainio/core/units";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNow, workoutDraft } from "./draft.ts";
import { language, t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { saveSettings, store, useModel } from "./store.ts";
import { finished } from "./summary.ts";
import { type Palette, usePalette } from "./theme.ts";
import { EntryGoalSheet } from "./entry-goal.tsx";
import { HiitPill, HiitRunning, HiitSetup, hiitRequest } from "./hiit.tsx";
import { ExercisePicker } from "./exercise-picker.tsx";
import { ActionMenu } from "./menu.tsx";
import { PlateSheet } from "./plates.tsx";
import { Prompt } from "./prompt.tsx";
import { useRestAlarm } from "./rest-alarm.ts";
import { Swipe } from "./swipe.tsx";
import { Collapsed, FocusBar } from "./workout-view.tsx";
import { editPinNote, exerciseMenu, setMenu, workoutMenu, type Sheet } from "./workout-menus.tsx";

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

function SetNumber({
  label,
  fix,
  onPress,
  c,
}: {
  label: string;
  fix: boolean;
  onPress: () => void;
  c: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("wo.set")}
      onPress={onPress}
      style={{
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: fix ? 1.5 : 0,
        borderColor: c.gold,
      }}
    >
      <Text style={{ color: c.textDim, fontWeight: "700" }}>{label}</Text>
    </Pressable>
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
  open,
  remove,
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
  open: (sheet: Sheet | null) => void;
  remove: (ei: number, si: number) => void;
  c: Palette;
}) {
  const hints = hintsFor(draft, ctxOf(model), ei, si);
  const count = kind === "sec" ? s.durationSec : s.reps;
  const put = (field: "weightKg" | "reps" | "durationSec" | "rpe", value: number | null) => {
    const live = workoutDraft.get();
    if (live) workoutDraft.set(setValue(live, ei, si, field, value));
  };
  return (
    <Swipe
      done={s.done}
      onRight={() => complete(model, ei, si)}
      onLeft={() => remove(ei, si)}
      c={c}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: 8, opacity: s.done ? 0.6 : 1 }}
      >
        <SetNumber
          label={
            s.warmup
              ? "W"
              : `${workSets(en).indexOf(s) + 1}${s.kind === "drop" ? "D" : s.kind === "fail" ? "F" : ""}`
          }
          fix={s.fix}
          onPress={() =>
            open(setMenu(model, draft, ei, si, formatter(language, model.settings.unit)))
          }
          c={c}
        />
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
        {model.settings.rpeColumn ? (
          <Field
            c={c}
            value={s.rpe === null ? "" : String(s.rpe).replace(".", ",")}
            hint="RPE"
            keyboard="decimal-pad"
            commit={(text) => {
              const v = parseNumber(text);
              put("rpe", v === null ? null : Math.min(10, Math.max(1, v)));
            }}
          />
        ) : null}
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
    </Swipe>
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
  open,
  remove,
  c,
}: {
  model: Model;
  draft: Draft;
  en: DraftEntry;
  ei: number;
  open: (sheet: Sheet | null) => void;
  remove: (ei: number, si: number) => void;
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
      {draft.hiit?.uid === en.uid ? (
        <HiitPill run={draft.hiit} onPress={() => open({ kind: "hiit" })} c={c} />
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, paddingRight: 52, paddingLeft: 36 }}>
        <Text style={head}>{t("cd.minutes").toUpperCase()}</Text>
        {dist ? <Text style={head}>KM</Text> : null}
        {level ? <Text style={head}>{levelHead(level).toUpperCase()}</Text> : null}
      </View>
      {en.sets.map((s, si) => {
        const hints = hintsFor(draft, ctxOf(model), ei, si);
        return (
          <Swipe
            key={s.uid}
            done={s.done}
            onRight={() => complete(model, ei, si)}
            onLeft={() => (en.sets.length > 1 ? remove(ei, si) : undefined)}
            c={c}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                opacity: s.done ? 0.6 : 1,
              }}
            >
              <SetNumber
                label={String(si + 1)}
                fix={false}
                onPress={() => open(setMenu(model, draft, ei, si, f))}
                c={c}
              />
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
          </Swipe>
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
  open,
  remove,
  c,
}: {
  model: Model;
  draft: Draft;
  en: DraftEntry;
  ei: number;
  open: (sheet: Sheet | null) => void;
  remove: (ei: number, si: number) => void;
  c: Palette;
}) {
  const pin = model.exerciseById.get(en.exerciseId)?.myNote;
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
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>{entryName(t, en)}</Text>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("tpl.options")}
          onPress={() => open(exerciseMenu(model, draft, ei, open))}
          style={{ minWidth: 36, minHeight: 32, alignItems: "flex-end", justifyContent: "center" }}
        >
          <Icon name="dots" size={20} color={c.textDim} />
        </Pressable>
      </View>
      {pin ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => editPinNote(model, en.exerciseId, open)}
        >
          <Text style={{ color: c.textDim, fontSize: 13 }}>{`📌 ${pin}`}</Text>
        </Pressable>
      ) : null}
      {en.note ? <Text style={{ color: c.textDim, fontSize: 13 }}>{en.note}</Text> : null}
      {en.formFix ? (
        <Text style={{ color: c.gold, fontSize: 13 }}>
          {[t("wd.formFix"), en.formFix.note].filter(Boolean).join(" · ")}
        </Text>
      ) : null}
      {kind === "cardio" ? (
        <CardioSets model={model} draft={draft} en={en} ei={ei} open={open} remove={remove} c={c} />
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
            {model.settings.rpeColumn ? (
              <Text
                style={{
                  flex: 1,
                  textAlign: "center",
                  color: c.textFaint,
                  fontSize: 11,
                  fontWeight: "700",
                }}
              >
                RPE
              </Text>
            ) : null}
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
              open={open}
              remove={remove}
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
            {t("rest.next", { name: exerciseName(t, next), n: next.set })}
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
  useRestAlarm(draft, model);
  const f = formatter(language, model.settings.unit);
  const focus =
    model.settings.focusView &&
    feature(model.settingsFields, "f_focus") &&
    draft.entries.length > 0;
  const focusAt = focusIndex(draft);
  const openAt = openIndex(draft);
  const openUid = draft.entries[openAt]?.uid ?? null;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef(new Map<string, number>());
  const autoScroll = model.settings.autoScroll;
  useEffect(() => {
    const y = openUid ? tops.current.get(openUid) : undefined;
    if (autoScroll && y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - 8) });
  }, [openUid, autoScroll]);
  const [chosen, open] = useState<Sheet | null>(null);
  const asked = useSyncExternalStore(hiitRequest.subscribe, hiitRequest.get);
  const sheet: Sheet | null = asked ? { kind: "hiitSetup", uid: asked } : chosen;
  const [undo, setUndo] = useState<{ uid: string; si: number; set: DraftSet } | null>(null);
  useEffect(() => {
    if (!undo) return undefined;
    const timer = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(timer);
  }, [undo]);
  const close = () => {
    hiitRequest.set(null);
    open(null);
  };
  const remove = (ei: number, si: number) => {
    const live = workoutDraft.get();
    const en = live?.entries[ei];
    const set = en?.sets[si];
    if (!live || !en || !set) return;
    workoutDraft.set(deleteSet(live, ei, si));
    setUndo({ uid: en.uid, si, set });
  };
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
            {`${formatClock(elapsedSeconds(draft, now))}  ·  ${done}/${sets.length} ${t("wo.sets")}`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("plan.options")}
          onPress={() => open(workoutMenu(model, draft, open))}
          style={{ minWidth: 40, minHeight: 40, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="dots" size={22} color={c.text} />
        </Pressable>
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
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 10, padding: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <Rest draft={draft} now={now} c={c} />
        {focus ? <FocusBar draft={draft} ei={focusAt} c={c} /> : null}
        {draft.entries.map((en, ei) =>
          focus && ei !== focusAt ? null : (
            <View
              key={en.uid}
              onLayout={(e) => {
                tops.current.set(en.uid, e.nativeEvent.layout.y);
              }}
            >
              {!focus && model.settings.collapse && ei !== openAt ? (
                <Collapsed model={model} en={en} ei={ei} f={f} c={c} />
              ) : (
                <Entry
                  model={model}
                  draft={draft}
                  en={en}
                  ei={ei}
                  open={open}
                  remove={remove}
                  c={c}
                />
              )}
            </View>
          ),
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => open(workoutMenu(model, draft, open))}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            borderRadius: c.radius,
            borderWidth: 1,
            borderColor: c.border,
            paddingVertical: 14,
          }}
        >
          <Icon name="dots" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: "600" }}>{t("plan.options")}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/cardio-start")}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            borderRadius: c.radius,
            borderWidth: 1,
            borderColor: c.border,
            paddingVertical: 14,
          }}
        >
          <Icon name="heart" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: "600" }}>{t("wo.addCardio")}</Text>
        </Pressable>
      </ScrollView>
      {undo ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            margin: 12,
            marginBottom: 12 + insets.bottom,
            padding: 12,
            borderRadius: c.radius,
            backgroundColor: c.surface3,
          }}
        >
          <Text style={{ color: c.text, flex: 1 }}>{t("wo.setDeleted", { n: undo.si + 1 })}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const live = workoutDraft.get();
              if (live) workoutDraft.set(restoreSet(live, undo.uid, undo.si, undo.set));
              setUndo(null);
            }}
          >
            <Text style={{ color: c.accentText, fontWeight: "700" }}>{t("undo")}</Text>
          </Pressable>
        </View>
      ) : null}
      {sheet?.kind === "menu" ? (
        <ActionMenu title={sheet.title} items={sheet.items} onPick={sheet.pick} onClose={close} />
      ) : null}
      {sheet?.kind === "prompt" ? <Prompt spec={sheet.spec} onClose={close} /> : null}
      {sheet?.kind === "picker" ? (
        <ExercisePicker
          title={sheet.title}
          onClose={close}
          onDone={(ids) => {
            close();
            sheet.done(ids);
          }}
        />
      ) : null}
      {sheet?.kind === "hiitSetup" ? (
        <HiitSetup
          model={model}
          uid={sheet.uid}
          onStart={() => {
            hiitRequest.set(null);
            open({ kind: "hiit" });
          }}
          onClose={close}
        />
      ) : null}
      {sheet?.kind === "hiit" ? <HiitRunning model={model} onClose={close} /> : null}
      {sheet?.kind === "goal" ? (
        <EntryGoalSheet model={model} ei={sheet.ei} onClose={close} />
      ) : null}
      {sheet?.kind === "plates" ? (
        <PlateSheet model={model} kg={sheet.kg} at={sheet.at} onClose={close} />
      ) : null}
    </View>
  );
}
