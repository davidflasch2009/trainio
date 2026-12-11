import { dayNumber, isoDate } from "@trainio/core/dates";
import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { History } from "../../src/history.tsx";
import { t } from "../../src/i18n.ts";
import { usePalette } from "../../src/theme.ts";
import { Segments } from "../../src/choices.tsx";
import { useDraft, useMinute } from "../../src/draft.ts";
import { Workout } from "../../src/workout.tsx";
import { Workouts } from "../../src/workouts.tsx";

/** Training: the running workout, else the user's workouts. */
export default function Training() {
  const draft = useDraft();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState("plans");
  const today = dayNumber(isoDate(new Date(useMinute())));
  if (draft) return <Workout draft={draft} />;
  return (
    <View style={{ flex: 1, paddingTop: insets.top + 12, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 16 }}>
        <Segments
          options={[
            ["plans", t("train.plans")],
            ["history", t("train.history")],
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === "plans" ? <Workouts today={today} /> : <History />}
    </View>
  );
}
