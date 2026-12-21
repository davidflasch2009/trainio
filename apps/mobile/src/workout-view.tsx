import { entryName } from "@trainio/core/i18n";
import {
  cardioTotals,
  draftRepsText,
  draftSecText,
  focusOn,
  goalReps,
  goalWeight,
  openEntry,
  workSets,
  type Draft,
  type DraftEntry,
} from "@trainio/core/draft";
import { cardioOf, kindOf } from "@trainio/core/exercises";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { cardioText } from "@trainio/core/summary";
import { toUnit, parseNumber } from "@trainio/core/units";
import { Pressable, Text, View } from "react-native";
import { workoutDraft } from "./draft.ts";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import type { Palette } from "./theme.ts";

const change = (edit: (draft: Draft) => Draft) => {
  const live = workoutDraft.get();
  if (live) workoutDraft.set(edit(live));
};

/** An exercise that is not the current one, folded to a line: what was done, else the goal. */
export function Collapsed({
  model,
  en,
  ei,
  f,
  c,
}: {
  model: Model;
  en: DraftEntry;
  ei: number;
  f: Format;
  c: Palette;
}) {
  const exercise = model.exerciseById.get(en.exerciseId);
  const kind = kindOf(exercise);
  const ws = workSets(en);
  const done = ws.filter((s) => s.done);
  const complete = en.sets.length > 0 && en.sets.every((s) => s.done);
  const weight = goalWeight(en);
  const minutes = parseNumber(en.target.reps);
  const sub =
    kind === "cardio"
      ? done.length && exercise
        ? cardioText(f, cardioTotals(done), cardioOf(exercise), t)
        : minutes
          ? t("cd.goal", { n: f.number(minutes, 0) })
          : ""
      : done.length
        ? done
            .map((s) =>
              kind === "sec"
                ? draftSecText(s)
                : s.weightKg
                  ? `${f.number(toUnit(s.weightKg, model.settings.unit))}×${draftRepsText(s)}`
                  : draftRepsText(s),
            )
            .join(" · ")
        : `${ws.length} × ${goalReps(en, kind)}${kind === "sec" ? " s" : ""}${en.uni ? t("wo.perSide") : ""}${weight ? ` · ${f.weight(weight)}` : ""}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("wo.openExercise", { name: entryName(t, en) })}
      onPress={() => change((d) => openEntry(d, ei))}
      style={{
        ...c.card,
        padding: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        opacity: complete ? 0.7 : 1,
      }}
    >
      <Icon
        name={complete ? "checkCircle" : "chevD"}
        size={18}
        color={complete ? c.accentText : c.textDim}
      />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.text, fontWeight: "700" }}>
          {entryName(t, en)}
        </Text>
        {sub ? (
          <Text numberOfLines={1} style={{ color: c.textDim, fontSize: 12 }}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Text style={{ color: complete ? c.accentText : c.textDim, fontWeight: "700" }}>
        {`${en.sets.filter((s) => s.done).length}/${en.sets.length}`}
      </Text>
    </Pressable>
  );
}

/** The focus view's way between exercises: previous, "Exercise n of m", next. */
export function FocusBar({ draft, ei, c }: { draft: Draft; ei: number; c: Palette }) {
  const previous = draft.entries[ei - 1];
  const next = draft.entries[ei + 1];
  const button = (d: -1 | 1, name: string | undefined) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(d < 0 ? "fc.prev" : "fc.next")}
      disabled={!name}
      onPress={() => change((x) => focusOn(x, ei + d))}
      style={{
        flex: 1,
        flexDirection: d < 0 ? "row" : "row-reverse",
        alignItems: "center",
        gap: 4,
        padding: 10,
        borderRadius: c.radius,
        borderWidth: 1,
        borderColor: c.border,
        opacity: name ? 1 : 0.4,
      }}
    >
      <Icon name={d < 0 ? "chevL" : "chevR"} size={18} color={c.text} />
      <Text numberOfLines={1} style={{ color: c.text, flexShrink: 1, fontSize: 13 }}>
        {name ?? t(d < 0 ? "fc.start" : "fc.end")}
      </Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textDim, fontSize: 12, textAlign: "center" }}>
        {t("fc.of", { n: ei + 1, total: draft.entries.length })}
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {button(-1, previous && entryName(t, previous))}
        {button(1, next && entryName(t, next))}
      </View>
    </View>
  );
}
