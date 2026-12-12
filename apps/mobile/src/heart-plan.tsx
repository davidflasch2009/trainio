import { kindOf } from "@trainio/core/exercises";
import type { HeartPlan } from "@trainio/core/heart";
import { heartOf } from "@trainio/core/heart-view";
import type { Model } from "@trainio/core/model";
import { feature } from "@trainio/core/settings";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useDraft, workoutDraft } from "./draft.ts";
import { hiitRequest } from "./hiit.tsx";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import type { Palette } from "./theme.ts";

type Week = { sessions: number; hard: number; z2: number; plan: HeartPlan };

export const openHeartPlan = () => router.push("/heart-plan");

function Bar({
  label,
  cur,
  goal,
  unit = "",
  c,
}: {
  label: string;
  cur: number;
  goal: number;
  unit?: string;
  c: Palette;
}) {
  if (!goal) return null;
  const ok = cur >= goal;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ color: c.text, flex: 1 }}>{label}</Text>
        <Text style={{ color: c.text, fontWeight: "700" }}>{`${cur}${unit}`}</Text>
        <Text style={{ color: c.textDim }}>{`/ ${goal}${unit}`}</Text>
        {ok ? <Icon name="check" size={16} color={c.success} /> : null}
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface3 }}>
        <View
          style={{
            width: `${Math.min(100, (cur / goal) * 100)}%`,
            height: 6,
            borderRadius: 3,
            backgroundColor: ok ? c.success : c.accent,
          }}
        />
      </View>
    </View>
  );
}

/** This week against the heart plan: sessions, hard sessions, easy minutes. */
export function PlanBars({ week, c }: { week: Week; c: Palette }) {
  const { plan } = week;
  const all = week.sessions >= plan.sessions && week.hard >= plan.hard && week.z2 >= plan.z2;
  return (
    <View style={{ gap: 10 }}>
      <Bar label={t("hp.barSessions")} cur={week.sessions} goal={plan.sessions} c={c} />
      <Bar label={t("hp.barHard")} cur={week.hard} goal={plan.hard} c={c} />
      <Bar label={t("hp.barEasy")} cur={week.z2} goal={plan.z2} unit=" min" c={c} />
      {all ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="checkCircle" size={18} color={c.success} />
          <Text style={{ color: c.success, fontWeight: "700" }}>{t("hp.weekDone")}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The plan card: this week's bars with the pencil, else the way to set up a plan. */
export function PlanCard({ week, title, c }: { week: Week | null; title: string; c: Palette }) {
  return (
    <View style={{ ...c.card, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="heart" size={18} color={c.accentText} />
        <Text style={{ color: c.text, fontWeight: "700", flex: 1 }}>
          {week ? title : t("hp.title")}
        </Text>
        {week ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("hp.edit")}
            onPress={openHeartPlan}
            style={{ minWidth: 40, minHeight: 40, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="edit" size={18} color={c.textDim} />
          </Pressable>
        ) : null}
      </View>
      {week ? (
        <PlanBars week={week} c={c} />
      ) : (
        <>
          <Text style={{ color: c.textDim, fontSize: 13 }}>{t("hp.cardInfo")}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={openHeartPlan}
            style={{
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              alignSelf: "flex-start",
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: c.radius,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Icon name="plus" size={16} color={c.text} />
            <Text style={{ color: c.text, fontWeight: "600" }}>{t("hp.setUpButton")}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

/** Intervals from outside the workout: on the last cardio entry of the running workout, else a
 * cardio is started first. */
export function quickHiit(model: Model) {
  const draft = workoutDraft.get();
  const ei = draft
    ? draft.entries.findLastIndex((e) => kindOf(model.exerciseById.get(e.exerciseId)) === "cardio")
    : -1;
  const uid = draft?.entries[ei]?.uid;
  if (uid) {
    hiitRequest.set(uid);
    router.navigate("/training");
  } else router.push({ pathname: "/cardio-start", params: { hiit: "1" } });
}

/** Herz on Start: this week against the plan, measuring the pulse, intervals. */
export function HeartCard({ model, today, c }: { model: Model; today: number; c: Palette }) {
  const draft = useDraft();
  if (!feature(model.settingsFields, "f_heart") || !feature(model.settingsFields, "homeHeart"))
    return null;
  const h = heartOf(model, today, draft);
  if (!h.planWeek) return null;
  const button = (icon: "heart" | "timer", label: string, onPress: () => void) => (
    <Pressable
      key={icon}
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flex: 1,
        flexDirection: "row",
        gap: 6,
        alignItems: "center",
        justifyContent: "center",
        padding: 10,
        borderRadius: c.radius,
        borderWidth: 1,
        borderColor: c.border,
      }}
    >
      <Icon name={icon} size={16} color={c.text} />
      <Text style={{ color: c.text, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <PlanCard week={h.planWeek} title={t("hp.thisWeek")} c={c} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {h.now?.today
          ? null
          : button("heart", t("hr.measure"), () => router.push("/heart-measure"))}
        {button("timer", t("cd.intervals"), () => quickHiit(model))}
      </View>
    </View>
  );
}
