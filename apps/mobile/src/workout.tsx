import { entryName, exerciseName } from "@trainio/core/i18n";
import { formatClock } from "@trainio/core/dates";
import {
  addSet,
  cardioValue,
  deleteSet,
  elapsedSeconds,
  fillable,
  fillFromLast,
  lastSession,
  openIndex,
  restoreSet,
  completeSet,
  goalReps,
  goalWeight,
  hintsFor,
  minutesText,
  restLeft,
  setEffort,
  setHeartRate,
  setValue,
  stopRest,
  workSets,
  type Draft,
  type DraftEntry,
  type DraftSet,
} from "@trainio/core/draft";
import { cardioOf, kindOf, type Cardio, type ExerciseKind } from "@trainio/core/exercises";
import { formatter } from "@trainio/core/format";
import { write } from "@trainio/core/docs";
import type { Model } from "@trainio/core/model";
import { contextOf, saveWorkout } from "@trainio/core/save";
import { goalsOf, goalsReached } from "@trainio/core/goals";
import { efforts, maxHeartRate, restingAt, zoneBounds, zoneOf } from "@trainio/core/heart";
import { feature } from "@trainio/core/settings";
import { cardioSum, cardioText, goalsWithReached } from "@trainio/core/summary";
import { workoutOf } from "@trainio/core/workouts";
import { router } from "expo-router";
import { newId } from "@trainio/core/store";
import { decimalText, fromUnit, parseNumber, weightInput, type Unit } from "@trainio/core/units";
import type { Box } from "@trainio/core/wave";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef } from "react";
import {
  Alert,
  Animated,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Segments } from "./choices.tsx";
import { useMinute, useNow, workoutDraft } from "./draft.ts";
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
import { WorkoutDetailsSheet } from "./workout-details.tsx";
import { Prompt, Question } from "./prompt.tsx";
import { useRestAlarm } from "./rest-alarm.ts";
import { Swipe } from "./swipe.tsx";
import { signedPad, TypedInput } from "./ui.tsx";
import { dimmed, Loose, pressed, useMotionFull, Wave } from "./wave.tsx";
import { Collapsed } from "./workout-view.tsx";
import {
  addExercisesSheet,
  editPinNote,
  exerciseMenu,
  setMenu,
  workoutMenu,
  type Sheet,
} from "./workout-menus.tsx";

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
  Keyboard.dismiss();
  const result = completeSet(draft, ctxOf(model), ei, si);
  workoutDraft.set(result.draft);
  if (result.problem) Alert.alert(t(problemText[result.problem]));
}

/** Saving: the workout and its records go to the store, the draft goes away. */
async function finish(model: Model) {
  const draft = workoutDraft.get();
  if (!draft) return;
  const result = saveWorkout(model, draft, ctxOf(model));
  await write(store, result.writes);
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

/** Asks before finishing. With `waves` something strikes the button, or `from` without a question,
 *  and the workout is saved once the wave has died down. */
function Finish({
  model,
  draft,
  from,
  waves,
  onClose,
}: {
  model: Model;
  draft: Draft;
  from: Box | null;
  waves: boolean;
  onClose: () => void;
}) {
  const [struck, strike] = useState(from);
  const sets = draft.entries.flatMap((e) => e.sets);
  const open = sets.filter((s) => !s.done).length;
  const done = open < sets.length;
  const save = () => {
    onClose();
    void finish(model);
  };
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={from ? "none" : "fade"}
      onRequestClose={() => (struck ? undefined : onClose())}
    >
      {from ? null : (
        // A view of its own, or on iOS the tilted card would cut through the light.
        <View collapsable={false} style={{ flex: 1, justifyContent: "center", padding: 24 }}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: "rgba(0,0,0,0.45)", opacity: dimmed },
            ]}
          />
          <Question
            title={done ? t(draft.editing ? "fin.saveTitle" : "fin.title") : t("fin.noneTitle")}
            text={
              done ? (open ? t("fin.open", { count: open }) : t("fin.allDone")) : t("fin.noneText")
            }
            okLabel={t(done && !draft.editing ? "fin.ok" : "wo.save")}
            ok={(event) => {
              const button = waves && pressed(event);
              if (button) strike(button);
              else save();
            }}
            cancel={onClose}
          />
        </View>
      )}
      {waves ? <Wave from={struck} onCalm={save} /> : null}
    </Modal>
  );
}

function Field({
  label,
  value,
  hint,
  keyboard,
  commit,
  c,
}: {
  label: string;
  value: string;
  hint: string;
  keyboard: "decimal-pad" | "number-pad" | typeof signedPad;
  commit: (text: string) => void;
  c: Palette;
}) {
  return (
    <TypedInput
      accessibilityLabel={label}
      value={value}
      commit={commit}
      placeholder={hint}
      placeholderTextColor={c.textFaint}
      keyboardType={keyboard}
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
      accessibilityLabel={t(fix ? "wo.setOptionsFix" : "wo.setOptions", { n: label })}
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
  const sides =
    kind === "sec"
      ? ([
          ["durationSec", en.uni ? "wo.secondsLeft" : "wo.seconds", hints.count],
          ["durationSecR", "wo.secondsRight", hints.countR],
        ] as const)
      : ([
          ["reps", en.uni ? "wo.repsLeft" : "wo.reps", hints.count],
          ["repsR", "wo.repsRight", hints.countR],
        ] as const);
  const put = (field: Parameters<typeof setValue>[3], value: number | null) => {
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
        <Field
          c={c}
          label={t("wo.weight")}
          value={weightInput(s.weightKg, unit, language)}
          hint={weightInput(hints.weightKg, unit, language)}
          keyboard="decimal-pad"
          commit={(text) => {
            const v = parseNumber(text);
            put("weightKg", v === null ? null : fromUnit(v, unit));
          }}
        />
        {sides.slice(0, en.uni ? 2 : 1).map(([field, label, hint]) => (
          <Field
            key={field}
            c={c}
            label={t(label)}
            value={s[field] === null ? "" : String(s[field])}
            hint={hint === null ? "" : String(hint)}
            keyboard="number-pad"
            commit={(text) => {
              const v = parseNumber(text);
              put(field, v === null ? null : Math.round(v));
            }}
          />
        ))}
        {model.settings.rpeColumn ? (
          <Field
            c={c}
            label="RPE"
            value={decimalText(s.rpe, language)}
            hint="RPE"
            keyboard="decimal-pad"
            commit={(text) => {
              const v = parseNumber(text);
              put("rpe", v === null ? null : Math.min(10, Math.max(1, v)));
            }}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(s.done ? "wo.setUndo" : "wo.setDone")}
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

/** One more set or section at the end of an entry. */
function AddSet({ model, ei, label, c }: { model: Model; ei: number; label: string; c: Palette }) {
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
      <Text style={{ color: c.textDim, fontWeight: "600" }}>{label}</Text>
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
  const heart = feature(model.settingsFields, "f_heart");
  const sum = cardioSum(f, en, info, t);
  const last = model.settings.showLast
    ? lastSession(draft, ctxOf(model), en.exerciseId)
    : undefined;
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
      {last?.kind === "cardio" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, color: c.textDim, fontSize: 13 }}>
            {t("cd.last", {
              date: f.day(last.date, { day: "2-digit", month: "2-digit" }),
              text: cardioText(
                f,
                { seconds: last.seconds, km: last.km, level: last.level || null },
                info,
                t,
              ),
            })}
          </Text>
          {fillable(draft, ctxOf(model), ei) ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => {
                const live = workoutDraft.get();
                if (live) workoutDraft.set(fillFromLast(live, ctxOf(model), ei).draft);
              }}
            >
              <Text style={{ color: c.accentText, fontSize: 13, fontWeight: "600" }}>
                {t("cd.take")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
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
                label={t("cd.duration")}
                value={minutesText(s.durationSec)}
                hint={hints.durationSec ? minutesText(hints.durationSec) : "min"}
                keyboard={signedPad}
                commit={(text) => put(si, "durationSec", text)}
              />
              {dist ? (
                <Field
                  c={c}
                  label={t("cd.distance")}
                  value={s.distKm === null ? "" : f.number(s.distKm, 3)}
                  hint={hints.distKm ? f.number(hints.distKm, 2) : "km"}
                  keyboard="decimal-pad"
                  commit={(text) => put(si, "distKm", text)}
                />
              ) : null}
              {level ? (
                <Field
                  c={c}
                  label={t(`level.${level}`)}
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
      {sum ? (
        <Text style={{ color: c.textDim, fontSize: 13, textAlign: "center" }}>{sum}</Text>
      ) : null}
      {heart ? <Strain model={model} en={en} ei={ei} c={c} /> : null}
      <View style={{ flexDirection: "row", justifyContent: "space-evenly" }}>
        <AddSet model={model} ei={ei} label={t("cd.section")} c={c} />
        {heart ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => open(draft.hiit ? { kind: "hiit" } : { kind: "hiitSetup", uid: en.uid })}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8 }}
          >
            <Icon name="timer" size={18} color={c.textDim} />
            <Text style={{ color: c.textDim, fontWeight: "600" }}>{t("cd.intervals")}</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

/** How hard the cardio was: the effort the heart plan counts, and the pulse with its zone. */
function Strain({ model, en, ei, c }: { model: Model; en: DraftEntry; ei: number; c: Palette }) {
  const max = maxHeartRate(model.settingsFields, new Date(useMinute()).getFullYear());
  const resting = model.restingRates.at(-1);
  const zone =
    max && en.hr
      ? zoneOf(
          en.hr,
          zoneBounds(max.bpm, resting ? restingAt(model.restingRates, resting.day) : null),
        )
      : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert(t("cd.effort"), t("cd.effortInfo"), [{ text: t("dialog.close") }])
          }
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}
        >
          <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>
            {t("cd.effort")}
          </Text>
          <Icon name="info" size={18} color={c.textDim} />
        </Pressable>
        {zone ? (
          <Text style={{ color: c.textDim, fontSize: 13 }}>{t("cd.zone", { n: zone })}</Text>
        ) : null}
        <View style={{ width: 110, flexDirection: "row" }}>
          <Field
            c={c}
            label={t("cd.pulseAria")}
            value={en.hr ? String(en.hr) : ""}
            hint={t("cd.pulse")}
            keyboard="number-pad"
            commit={(text) => {
              const live = workoutDraft.get();
              if (live) workoutDraft.set(setHeartRate(live, ei, Number.parseInt(text, 10) || null));
            }}
          />
        </View>
      </View>
      <Segments
        value={en.effort ?? ""}
        options={efforts.map((k) => [k, t(`effort.${k}`)] as const)}
        onChange={(k) => {
          const live = workoutDraft.get();
          if (live) workoutDraft.set(setEffort(live, ei, k));
        }}
      />
    </View>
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
          accessibilityLabel={t("wo.exerciseOptions")}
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
            {[
              kind === "kg" ? unit : `+${unit}`,
              ...(en.uni
                ? [t("wo.left"), t("wo.right")]
                : [t(kind === "sec" ? "wo.seconds" : "wo.reps")]),
              ...(model.settings.rpeColumn ? ["RPE"] : []),
            ].map((head) => (
              <Text
                key={head}
                style={{
                  flex: 1,
                  textAlign: "center",
                  color: c.textFaint,
                  fontSize: 11,
                  fontWeight: "700",
                }}
              >
                {head.toUpperCase()}
              </Text>
            ))}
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
          <AddSet model={model} ei={ei} label={t("wo.set")} c={c} />
        </>
      )}
    </View>
  );
}

/** The clocks tick on their own, so the workout and its sheets do not render every second. */
function Elapsed({ draft }: { draft: Draft }) {
  return formatClock(elapsedSeconds(draft, useNow()));
}

function Rest({ draft, c }: { draft: Draft; c: Palette }) {
  const left = restLeft(draft, useNow());
  if (left === null || !draft.rest) return null;
  const next = draft.rest.next;
  return (
    <Loose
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
    </Loose>
  );
}

/** The running workout: its exercises and sets, the rest, finishing. */
export function Workout({ draft }: { draft: Draft }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  useRestAlarm(draft, model);
  const f = formatter(language, model.settings.unit);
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
  const motion = useMotionFull(model.settings);
  const waves = motion && model.settings.finale === "wave" && done > 0 && !draft.editing;
  const askFinish = (event: GestureResponderEvent) => {
    const ask = model.settings.finishConfirm;
    if (!done || ask === "always" || (ask === "open" && done < sets.length))
      open({ kind: "finish", from: null });
    else if (waves) open({ kind: "finish", from: pressed(event) });
    else void finish(model);
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Loose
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
            <Elapsed draft={draft} />
            {`  ·  ${done}/${sets.length} ${t("wo.sets")}`}
          </Text>
        </View>
        <Loose inside>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("wo.more")}
            onPress={() => open(workoutMenu(model, draft, open))}
            style={{ minWidth: 40, minHeight: 40, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="dots" size={22} color={c.text} />
          </Pressable>
        </Loose>
        <Loose inside>
          <Pressable
            onPress={askFinish}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              ...c.btn,
              borderRadius: c.radius,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
          >
            <Icon name="check" size={18} color={c.btnFg} />
            <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("wo.done")}</Text>
          </Pressable>
        </Loose>
      </Loose>
      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 10, padding: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <Rest draft={draft} c={c} />
        {draft.entries.map((en, ei) => (
          <Loose
            key={en.uid}
            onLayout={(e) => {
              tops.current.set(en.uid, e.nativeEvent.layout.y);
            }}
          >
            {model.settings.collapse && ei !== openAt ? (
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
          </Loose>
        ))}
        {done && done === sets.length ? (
          <Loose>
            <Pressable
              accessibilityRole="button"
              onPress={askFinish}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                ...c.btn,
                borderRadius: c.radius,
                paddingVertical: 14,
              }}
            >
              <Icon name="check" size={18} color={c.btnFg} />
              <Text style={{ color: c.btnFg, fontWeight: "700" }}>
                {t(draft.editing ? "wo.saveChanges" : "wo.finish")}
              </Text>
            </Pressable>
          </Loose>
        ) : null}
        {(
          [
            ["plus", "wo.addExercise", () => open(addExercisesSheet(model))],
            ["heart", "wo.addCardio", () => router.push("/cardio-start")],
          ] as const
        ).map(([icon, label, add]) => (
          <Loose key={label}>
            <Pressable
              accessibilityRole="button"
              onPress={add}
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
              <Icon name={icon} size={18} color={c.text} />
              <Text style={{ color: c.text, fontWeight: "600" }}>{t(label)}</Text>
            </Pressable>
          </Loose>
        ))}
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
          single={sheet.single ?? false}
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
      {sheet?.kind === "details" ? (
        <WorkoutDetailsSheet unit={model.settings.unit} onClose={close} />
      ) : null}
      {sheet?.kind === "plates" ? (
        <PlateSheet model={model} kg={sheet.kg} at={sheet.at} onClose={close} />
      ) : null}
      {sheet?.kind === "finish" ? (
        <Finish model={model} draft={draft} from={sheet.from} waves={waves} onClose={close} />
      ) : null}
    </View>
  );
}
