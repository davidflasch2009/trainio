import { dayNumber, dayOfNumber, isoDate } from "@trainio/core/dates";
import { exerciseChartOptions, exerciseSeries, exerciseTiles } from "@trainio/core/exercise-detail";
import { formatter, type Format } from "@trainio/core/format";
import { categoryLabel, equipmentLabel, muscleLabel } from "@trainio/core/i18n";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useMinute } from "../../src/draft.ts";
import { language, t } from "../../src/i18n.ts";
import { useModel } from "../../src/store.ts";
import { radius, usePalette } from "../../src/theme.ts";
import { Segments } from "../../src/ui.tsx";

function Chart({ series, f }: { series: ReturnType<typeof exerciseSeries>; f: Format }) {
  const c = usePalette();
  const first = series?.data[0],
    last = series?.data.at(-1);
  if (!series || !first || !last)
    return <Text style={{ color: c.textDim, padding: 16 }}>{t("chart.noData")}</Text>;
  const max = series.data.reduce((highest, p) => Math.max(highest, p.y), 0);
  const points = series.data.map((p) => ({
    x: last.x === first.x ? 150 : 4 + (292 * (p.x - first.x)) / (last.x - first.x),
    y: 116 - (112 * p.y) / max,
  }));
  const date = (day: number) =>
    f.day(dayOfNumber(day), { day: "numeric", month: "short", year: "2-digit" });
  return (
    <View
      accessible
      accessibilityLabel={`${series.label}. ${series.data.map((p) => `${date(p.x)}: ${series.show(p.y)}`).join(". ")}`}
    >
      <Text style={{ color: c.textDim }}>{series.show(max)}</Text>
      <Svg width="100%" height={120} viewBox="0 0 300 120" preserveAspectRatio="none">
        <Line x1="0" x2="300" y1="116" y2="116" stroke={c.border} />
        <Polyline
          points={points.map((p) => `${p.x},${p.y}`).join(" ")}
          stroke={c.accent}
          strokeWidth={2}
          fill="none"
        />
        {points.map((p, i) => (
          // Sessions can fall on the same day.
          // oxlint-disable-next-line react/no-array-index-key
          <Circle key={i} cx={p.x} cy={p.y} r={3} fill={c.accent} />
        ))}
      </Svg>
      <View
        style={{
          flexDirection: "row",
          justifyContent: first.x === last.x ? "center" : "space-between",
        }}
      >
        <Text style={{ color: c.textDim }}>{date(first.x)}</Text>
        {first.x !== last.x && <Text style={{ color: c.textDim }}>{date(last.x)}</Text>}
      </View>
    </View>
  );
}

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = usePalette(),
    model = useModel();
  const insets = useSafeAreaInsets();
  const today = dayNumber(isoDate(new Date(useMinute())));
  const [selected, setSelected] = useState("");
  const exercise = model.exerciseById.get(id);
  if (!exercise)
    return <Stack.Screen options={{ headerShown: true, title: t("exercise.unknown") }} />;
  const f = formatter(language, model.settings.unit);
  const options = exerciseChartOptions(exercise, t);
  const key = options.find(([k]) => k === selected)?.[0] ?? options[0]?.[0] ?? "";
  const tiles = exerciseTiles(model, exercise, today, f, t);
  const card = {
    backgroundColor: c.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: c.border,
    padding: 14,
    gap: 6,
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 16 + insets.bottom, gap: 12 }}>
      <Stack.Screen options={{ headerShown: true, title: exercise.name }} />
      <View style={card}>
        <Text style={{ color: c.text, fontWeight: "700" }}>
          {categoryLabel(t, exercise.category)} · {equipmentLabel(t, exercise.equipment)}
        </Text>
        <Text style={{ color: c.textDim }}>
          {exercise.muscleGroups.map((m) => muscleLabel(t, m)).join(", ") || t("detail.noMuscles")}
        </Text>
      </View>
      {exercise.myNote && (
        <View style={card}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("pin.mine")}</Text>
          <Text style={{ color: c.text }}>{exercise.myNote}</Text>
        </View>
      )}
      {exercise.notes ? (
        <View style={card}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("detail.tip")}</Text>
          <Text style={{ color: c.text }}>{exercise.notes}</Text>
        </View>
      ) : null}
      {tiles.length ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tiles.map((tile) => (
              <View key={tile.label} style={[card, { flexGrow: 1, flexBasis: "46%" }]}>
                <Text style={{ color: c.textDim, fontSize: 13 }}>{tile.label}</Text>
                <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{tile.value}</Text>
                {tile.hint ? (
                  <Text style={{ color: c.textDim, fontSize: 12 }}>{tile.hint}</Text>
                ) : null}
              </View>
            ))}
          </View>
          <View style={card}>
            {options.length > 1 && (
              <Segments value={key} options={options} onSelect={setSelected} />
            )}
            <Chart f={f} series={exerciseSeries(model, exercise, key, f, t)} />
          </View>
        </>
      ) : (
        <View style={card}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("detail.emptyTitle")}</Text>
          <Text style={{ color: c.textDim }}>{t("detail.emptyText")}</Text>
        </View>
      )}
    </ScrollView>
  );
}
