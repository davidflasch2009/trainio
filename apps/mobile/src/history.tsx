import type { Row } from "@trainio/core/analytics";
import { formatter, type Format } from "@trainio/core/format";
import { historyPage } from "@trainio/core/history";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, SectionList, Text, View } from "react-native";
import { useMinute } from "./draft.ts";
import { t, language } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { useModel } from "./store.ts";
import { radius, usePalette } from "./theme.ts";

const months = [
  "month.0",
  "month.1",
  "month.2",
  "month.3",
  "month.4",
  "month.5",
  "month.6",
  "month.7",
  "month.8",
  "month.9",
  "month.10",
  "month.11",
] as const;

export function WorkoutRow({ row: r, f }: { row: Row; f: Format }) {
  const c = usePalette();

  const [, month = 1, day = 1] = r.date.split("-").map(Number);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/workout/[id]", params: { id: r.id } })}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: radius,
        padding: 12,
      }}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: radius,
          backgroundColor: c.surface2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>{day}</Text>
        <Text style={{ color: c.textDim, fontSize: 10, fontWeight: "700" }}>
          {t(months[month - 1] ?? "month.0").toUpperCase()}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.text, fontWeight: "700", fontSize: 15 }}>
          {r.name}
        </Text>
        <Text style={{ color: c.textDim, fontSize: 13, marginTop: 2 }}>
          {`${f.duration(r.durationSec)}${r.sets || !r.cardioSec ? `  ·  ${f.volume(r.volume)}` : ""}${r.cardioSec ? `  ·  ${t("sum.cardio")} ${f.duration(r.cardioSec)}` : ""}`}
        </Text>
      </View>
      <Icon name="chevR" color={c.textFaint} size={16} />
    </Pressable>
  );
}

export function History() {
  const c = usePalette();
  const now = useMinute();
  const model = useModel();
  const f = formatter(language, model.settings.unit);
  const [monthsShown, setMonthsShown] = useState(1);
  const rows = model.index.rows;
  const { groups, previous } = historyPage(rows.toReversed(), monthsShown, new Date(now));
  return (
    <SectionList
      contentContainerStyle={{ padding: 16, gap: 8 }}
      stickySectionHeadersEnabled={false}
      sections={rows.length ? groups.map((g) => ({ key: g.month, data: g.items })) : []}
      keyExtractor={(row) => row.id}
      renderItem={({ item }) => <WorkoutRow row={item} f={f} />}
      renderSectionHeader={({ section }) => (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingVertical: 6,
          }}
        >
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>
            {f.day(section.key + "-01", { month: "long", year: "numeric" })}
          </Text>
          <Text style={{ color: c.textDim }}>
            {t("hist.count", { count: section.data.length })}
          </Text>
        </View>
      )}
      renderSectionFooter={({ section }) =>
        section.data.length ? null : (
          <Text style={{ color: c.textDim }}>{t("hist.emptyMonth")}</Text>
        )
      }
      ListFooterComponent={
        previous ? (
          <Pressable
            accessibilityRole="button"
            style={{ padding: 12, alignItems: "center" }}
            onPress={() => setMonthsShown((m) => m + 1)}
          >
            <Text style={{ color: c.accentText, fontWeight: "600" }}>
              {t("hist.more", { month: f.day(previous + "-01", { month: "long" }) })}
            </Text>
          </Pressable>
        ) : undefined
      }
      ListEmptyComponent={
        <View style={{ padding: 16, backgroundColor: c.surface, borderRadius: radius, gap: 6 }}>
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("hist.emptyTitle")}</Text>
          <Text style={{ color: c.textDim }}>{t("hist.emptyText")}</Text>
        </View>
      }
    />
  );
}
