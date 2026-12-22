import { exerciseName } from "@trainio/core/i18n";
import { scoreWeights, type Score } from "@trainio/core/analytics";
import { keyOf } from "@trainio/core/docs";
import type { Draft } from "@trainio/core/draft";
import type { Model } from "@trainio/core/model";
import { formatter } from "@trainio/core/format";
import { newId } from "@trainio/core/store";
import {
  draftTemplate,
  goalLabel,
  improvements,
  prLabel,
  workoutSummary,
} from "@trainio/core/summary";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { finished } from "../src/summary.ts";
import { store, useModel } from "../src/store.ts";
import { usePalette, type Palette } from "../src/theme.ts";

const ring = 2 * Math.PI * 52;

function keepAsTemplate(model: Model, draft: Draft, name: string) {
  const { id, fields } = draftTemplate(model, draft, name, Date.now());
  void store.put(fields, keyOf("templates", id ?? newId()));
  Alert.alert(t("wo.templateSaved", { name }));
}

function ScoreRing({ score, c }: { score: Score; c: Palette }) {
  const perfect = score.score >= 100;
  return (
    <View style={{ width: 132, height: 132, alignItems: "center", justifyContent: "center" }}>
      <Svg width={132} height={132} viewBox="0 0 120 120" style={{ position: "absolute" }}>
        {perfect ? (
          <Defs>
            <LinearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#ffe9a8" />
              <Stop offset=".45" stopColor="#f6bb2a" />
              <Stop offset="1" stopColor="#d38800" />
            </LinearGradient>
          </Defs>
        ) : null}
        <Circle cx={60} cy={60} r={52} fill="none" strokeWidth={10} stroke={c.surface3} />
        <Circle
          cx={60}
          cy={60}
          r={52}
          fill="none"
          strokeWidth={10}
          strokeLinecap="round"
          stroke={perfect ? "url(#gold)" : c.accent}
          strokeDasharray={`${(ring * score.score) / 100} ${ring}`}
          transform="rotate(-90 60 60)"
        />
      </Svg>
      <Text style={{ color: perfect ? "#f6bb2a" : c.text, fontSize: 38, fontWeight: "800" }}>
        {score.score}
      </Text>
    </View>
  );
}

function Breakdown({ score, c }: { score: Score; c: Palette }) {
  const item = (key: keyof Score["parts"], label: string, why: string) => {
    const part = score.parts[key];
    const weight = scoreWeights[key];
    return (
      <View key={key} style={{ flex: 1, minWidth: "45%", gap: 4 }}>
        <Text style={{ color: c.textDim, fontSize: 12 }}>{label}</Text>
        <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>
          {part === null ? "–" : `${Math.round(part * weight)} / ${weight}`}
        </Text>
        {part === null ? (
          <Text style={{ color: c.textFaint, fontSize: 11 }}>{why}</Text>
        ) : (
          <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surface3 }}>
            <View
              style={{
                width: `${Math.round(part * 100)}%`,
                height: 4,
                borderRadius: 2,
                backgroundColor: c.accent,
              }}
            />
          </View>
        )}
      </View>
    );
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {item("progress", t("sum.progress"), t("sum.noCompare"))}
        {item("done", t("sum.done"), "")}
        {item("effort", t("sum.effort"), t("sum.noRpe"))}
        <View style={{ flex: 1, minWidth: "45%", gap: 4 }}>
          <Text style={{ color: c.textDim, fontSize: 12 }}>{t("sum.bonus")}</Text>
          <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>
            {score.bonus ? `+${score.bonus}` : "0"}
          </Text>
          <Text style={{ color: c.textFaint, fontSize: 11 }}>
            {score.prs ? t("sum.prs", { count: score.prs }) : t("sum.noPr")}
          </Text>
        </View>
      </View>
      {score.scaled ? (
        <Text style={{ color: c.textFaint, fontSize: 11, textAlign: "center" }}>
          {t("sum.scaled")}
        </Text>
      ) : null}
    </View>
  );
}

/** After a workout: its score, the numbers, new records and goals; share it or keep it as a workout. */
export default function Summary() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const done = finished.get();
  const workout = done ? model.workouts.find((w) => w.id === done.id) : undefined;
  if (!done || !workout) return null;
  const f = formatter(language, model.settings.unit);
  const s = workoutSummary(model, workout, done.results);
  const tiles: (readonly [string, string])[] = [
    [t("sum.duration"), f.duration(workout.durationSec)],
    ...(s.sets || !s.cardio.count
      ? [
          [t("sum.volume"), f.volume(s.volume)] as const,
          [t("sum.sets"), String(s.sets)] as const,
          ...(s.rpe ? [[t("sum.rpe"), f.number(s.rpe, 1)] as const] : []),
        ]
      : []),
    ...(s.cardio.count
      ? [
          [t("sum.cardio"), f.duration(s.cardio.seconds)] as const,
          ...(s.cardio.km
            ? [
                [
                  t("sum.distance"),
                  `${f.number(s.cardio.km, s.cardio.km < 100 ? 2 : 1)} km`,
                ] as const,
              ]
            : []),
          ...(s.cardio.kmh ? [[t("sum.speed"), `${f.number(s.cardio.kmh, 1)} km/h`] as const] : []),
        ]
      : []),
  ];
  const keep = () => {
    const value = name?.trim();
    if (!value) return;
    keepAsTemplate(model, done.draft, value);
    setName(null);
  };
  const heading = { color: c.text, fontWeight: "700", fontSize: 16, marginTop: 8 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ marginTop: insets.top }}
        contentContainerStyle={{ padding: 16, paddingTop: 24, gap: 12 }}
      >
        <View style={{ alignItems: "center", gap: 6 }}>
          {s.score ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={t("sum.scoreAria", { score: s.score.score })}
              onPress={() => setOpen(!open)}
            >
              <ScoreRing score={s.score} c={c} />
            </Pressable>
          ) : (
            <Icon name={s.real.length ? "trophy" : "checkCircle"} size={64} color={c.accentText} />
          )}
          <Text style={{ color: c.text, fontSize: 22, fontWeight: "700" }}>
            {workout.name || t("sum.untitled")}
          </Text>
          <Text style={{ color: c.textDim }}>
            {f.day(workout.date, { weekday: "long", day: "numeric", month: "long" })}
          </Text>
        </View>
        {s.score && open ? <Breakdown score={s.score} c={c} /> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tiles.map(([label, value]) => (
            <View
              key={label}
              style={{
                flexGrow: 1,
                flexBasis: tiles.length === 3 ? "30%" : "45%",
                backgroundColor: c.surface2,
                borderRadius: c.radius,
                padding: 12,
                gap: 4,
              }}
            >
              <Text style={{ color: c.textDim, fontSize: 12 }}>{label}</Text>
              <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{value}</Text>
            </View>
          ))}
        </View>
        {s.real.length ? (
          <>
            <Text style={heading}>{t("sum.newPrs")}</Text>
            {s.real.map((r) => (
              <View
                key={r.exerciseId}
                style={{ flexDirection: "row", gap: 12, alignItems: "center" }}
              >
                <Icon name="trophy" size={22} color={c.accentText} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "600" }}>
                    {prLabel(f, model, r, t)}
                  </Text>
                  <Text style={{ color: c.textDim, fontSize: 12 }}>
                    {improvements(r, t).join(" · ")}
                  </Text>
                </View>
              </View>
            ))}
          </>
        ) : null}
        {done.reached.length ? (
          <>
            <Text style={heading}>{t("sum.goals")}</Text>
            {done.reached.map(({ goal, best }) => (
              <View key={goal.id} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                <Icon name="target" size={22} color={c.accentText} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontWeight: "600" }}>
                    {`${exerciseName(t, model.exerciseById.get(goal.exerciseId))} ${goalLabel(f, goal)}`}
                  </Text>
                  <Text style={{ color: c.textDim, fontSize: 12 }}>
                    {goal.type === "wr"
                      ? t("sum.goalWr", { weight: f.weight(best), reps: goal.reps })
                      : t("sum.goalE1rm", { weight: f.weight(best, 1) })}
                  </Text>
                </View>
              </View>
            ))}
          </>
        ) : null}
        {s.fixes.length ? (
          <Text style={{ color: c.textDim, fontSize: 13 }}>
            {t("sum.fixes", {
              list: s.fixes
                .map((r) => exerciseName(t, { id: r.exerciseId, name: r.name }))
                .join(", "),
            })}
          </Text>
        ) : null}
        {s.firsts.length ? (
          <Text style={{ color: c.textDim, fontSize: 13 }}>
            {t("sum.firsts", {
              list: s.firsts
                .map((r) => exerciseName(t, { id: r.exerciseId, name: r.name }))
                .join(", "),
            })}
          </Text>
        ) : null}
        {name === null ? null : (
          <View style={{ gap: 8, ...c.card, padding: 12 }}>
            <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>
              {t("wo.name")}
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              autoFocus
              onSubmitEditing={keep}
              style={{
                color: c.text,
                backgroundColor: c.surface2,
                borderRadius: c.radius,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 16,
              }}
            />
            <Pressable
              accessibilityRole="button"
              onPress={keep}
              style={{
                alignItems: "center",
                padding: 12,
                ...c.btn,
                borderRadius: c.radius,
              }}
            >
              <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("wo.save")}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          padding: 16,
          paddingBottom: insets.bottom + 16,
          borderTopWidth: 1,
          borderColor: c.border,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("sum.share")}
          onPress={() => router.push({ pathname: "/share/[id]", params: { id: workout.id } })}
          style={{
            minWidth: 48,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: c.radius,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <Icon name="share" size={20} color={c.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setName(done.draft.name || t("wo.templateDefault"))}
          style={{
            flex: 1,
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: c.radius,
            borderWidth: 1,
            borderColor: c.border,
            paddingVertical: 12,
          }}
        >
          <Icon name="copy" size={18} color={c.text} />
          <Text style={{ color: c.text, fontWeight: "600" }}>{t("sum.asTemplate")}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            finished.set(null);
            router.back();
          }}
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: c.radius,
            ...c.btn,
          }}
        >
          <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("wo.done")}</Text>
        </Pressable>
      </View>
    </View>
  );
}
