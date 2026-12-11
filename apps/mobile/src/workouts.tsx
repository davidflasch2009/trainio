import { dayNumber, isoDate } from "@trainio/core/dates";
import { kindOf } from "@trainio/core/exercises";
import { startDraft } from "@trainio/core/draft";
import { recentBodyWeight, type Model } from "@trainio/core/model";
import { contextOf } from "@trainio/core/save";
import { newId } from "@trainio/core/store";
import { templateMinutes, templateSets, type Template } from "@trainio/core/templates";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { workoutDraft } from "./draft.ts";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { useModel } from "./store.ts";
import { radius, usePalette } from "./theme.ts";

/** Starts a workout from a template, as the web app does. */
export function startWorkout(model: Model, template: Template) {
  const ctx = contextOf(model, Date.now(), newId);
  workoutDraft.set(
    startDraft(
      { template, planId: model.settings.activePlanId || null },
      ctx,
      recentBodyWeight(model, dayNumber(isoDate())),
    ),
  );
}

/** Training without a running workout: the user's workouts, one tap starts one. */
export function Workouts() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const isCardio = (id: string) => kindOf(model.exerciseById.get(id)) === "cardio";
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 10, padding: 16, paddingTop: insets.top + 16 }}
      data={model.templates}
      keyExtractor={(x) => x.id}
      ListHeaderComponent={
        <Text style={{ color: c.text, fontSize: 28, fontWeight: "700", marginBottom: 6 }}>
          {t("tpl.mine")}
        </Text>
      }
      ListEmptyComponent={
        <View style={{ backgroundColor: c.surface, borderRadius: radius, padding: 24 }}>
          <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>
            {t("tpl.noneTitle")}
          </Text>
          <Text style={{ color: c.textDim, marginTop: 6 }}>{t("tpl.noneText")}</Text>
        </View>
      }
      renderItem={({ item: x }) => (
        <View
          style={{
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: 1,
            borderRadius: radius,
            padding: 16,
            gap: 12,
          }}
        >
          <View>
            <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>{x.name}</Text>
            <Text style={{ color: c.textDim, fontSize: 13, marginTop: 4 }}>
              {t("tpl.summary", {
                exercises: x.exercises.length,
                sets: templateSets(x, isCardio),
                minutes: templateMinutes(x, isCardio, model.settings.defaultRestSec),
              })}
            </Text>
          </View>
          <Pressable
            onPress={() => startWorkout(model, x)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              backgroundColor: c.accent,
              borderRadius: radius,
              paddingVertical: 12,
            }}
          >
            <Icon name="play" size={18} color={c.accentInk} />
            <Text style={{ color: c.accentInk, fontWeight: "700", fontSize: 15 }}>
              {t("start.workout")}
            </Text>
          </Pressable>
        </View>
      )}
    />
  );
}
