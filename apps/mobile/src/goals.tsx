import { exerciseName } from "@trainio/core/i18n";
import { isoDate } from "@trainio/core/dates";
import type { Format } from "@trainio/core/format";
import { goalState, goalsOf, goalsWithout, type Goal } from "@trainio/core/goals";
import type { Model } from "@trainio/core/model";
import { goalLabel } from "@trainio/core/summary";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { ActionMenu } from "./menu.tsx";
import { saveSettings } from "./store.ts";
import type { Palette } from "./theme.ts";

const openGoal = (id: string) => router.push({ pathname: "/goal/[id]", params: { id } });

/** Ziele on Start: each strength goal with its progress; tap for its menu. */
export function Goals({ model, f, c }: { model: Model; f: Format; c: Palette }) {
  const [menu, setMenu] = useState<Goal | null>(null);
  const goals = goalsOf(model.settingsFields);
  const name = (g: Goal) =>
    exerciseName(t, model.exerciseById.get(g.exerciseId)) || t("exercise.unknown");
  const w = (kg: number) => f.weight(kg, 1);
  /** Balance lists the goals like Schlicht: flush, fine lines, thin bars. */
  const flat = c.design === "balance";
  const bar = flat ? 3 : 6;
  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 6,
        }}
      >
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{t("goals.title")}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => openGoal("new")}
          style={{ minHeight: 40, justifyContent: "center" }}
        >
          <Text style={{ color: c.accentText, fontWeight: "600" }}>{`+ ${t("goals.add")}`}</Text>
        </Pressable>
      </View>
      {goals.length ? (
        <View
          style={
            flat ? { paddingVertical: 4 } : { ...c.card, paddingHorizontal: 14, paddingVertical: 4 }
          }
        >
          {goals.map((g, i) => {
            const { current, best, progress, reached } = goalState(g, model.index, model.workouts);
            const wr = g.type === "wr";
            const bestText = best
              ? t("goals.bestSet", { set: `${w(best.weight)} × ${best.reps}` })
              : "";
            const right = wr
              ? `${current ? w(current) : "–"} / ${w(g.kg)} · ${t("goals.reps", { reps: g.reps })}`
              : `${current ? w(current) : "–"} / ${w(g.kg)} 1RM`;
            const sub = reached
              ? [
                  t("goals.reached") +
                    (g.reachedAt
                      ? ` ${t("goals.on", { date: f.day(isoDate(new Date(g.reachedAt)), { day: "2-digit", month: "2-digit", year: "2-digit" }) })}`
                      : ""),
                  bestText,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : current
                ? `${t("goals.left", { weight: w(g.kg - current) })}${wr ? ` ${t("goals.atReps", { reps: g.reps })}` : ""} · ${bestText} · ${f.number(progress * 100, 0)} %`
                : wr && (model.index.sessions.get(g.exerciseId) ?? []).length
                  ? t("goals.noSet", { reps: g.reps })
                  : t("goals.noSets");
            return (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                onPress={() => setMenu(g)}
                style={{
                  paddingVertical: 10,
                  gap: 6,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.border,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <View
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}
                  >
                    {reached ? <Icon name="trophy" size={14} color={c.accentText} /> : null}
                    <Text
                      numberOfLines={1}
                      style={{ color: c.text, fontWeight: "700", flexShrink: 1 }}
                    >
                      {name(g)}
                    </Text>
                  </View>
                  <Text style={{ color: c.textDim, fontSize: 12 }}>{right}</Text>
                </View>
                <View style={{ height: bar, borderRadius: bar / 2, backgroundColor: c.surface2 }}>
                  <View
                    style={{
                      width: `${Math.round(progress * 100)}%`,
                      height: bar,
                      borderRadius: bar / 2,
                      backgroundColor: c.accent,
                    }}
                  />
                </View>
                <Text style={{ color: c.textDim, fontSize: 12 }}>{sub}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => openGoal("new")}
          style={{
            ...(flat ? { borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.border } : c.card),
            padding: flat ? 0 : 16,
            paddingVertical: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Icon name="target" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("goals.set")}</Text>
        </Pressable>
      )}
      {menu ? (
        <ActionMenu
          title={`${name(menu)} · ${goalLabel(f, menu)}`}
          items={[
            { key: "edit", label: t("goals.editTitle"), icon: "edit" },
            { key: "info", label: t("goals.history"), icon: "chart" },
            { key: "del", label: t("goals.delete"), icon: "trash", danger: true },
          ]}
          onClose={() => setMenu(null)}
          onPick={(key) => {
            if (key === "edit") openGoal(menu.id);
            else if (key === "info")
              router.push({ pathname: "/exercise/[id]", params: { id: menu.exerciseId } });
            else if (key === "del")
              void saveSettings({ goals: goalsWithout(model.settingsFields.goals, menu.id) });
          }}
        />
      ) : null}
    </>
  );
}
