import type { Model } from "@trainio/core/model";
import { analyzePlan, planCheckKeys, planOk, planValue, type PlanCheck } from "@trainio/core/plans";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import type { Palette } from "./theme.ts";

export const analysisOf = (model: Model, schedule: readonly (string | null)[]) =>
  analyzePlan(schedule, model.templateById, model.meta, model.settings.defaultRestSec);
export type Analysis = ReturnType<typeof analysisOf>;

export const checkLabel = (k: PlanCheck) => t(`pa.${k}`);
export const perWeek = (a: Analysis, number: (v: number, digits: number) => string) =>
  t("pa.perWeek", { sets: a.sets, hours: number(a.minutes / 60, 1) });

/** ✓, ⚠ or – for a check. */
export function Mark({ ok, c }: { ok: boolean | null; c: Palette }) {
  if (ok === null) return <Text style={{ color: c.textFaint, fontWeight: "700" }}>–</Text>;
  return <Icon name={ok ? "check" : "warn"} size={16} color={ok ? c.success : c.danger} />;
}

export const openPlanAnalysis = (name: string, schedule: readonly (string | null)[]) =>
  router.push({ pathname: "/plan-analysis", params: { name, schedule: JSON.stringify(schedule) } });

/** The checks of a plan in short, under the plan editor, with the way to the full analysis. */
export function PlanSummary({
  model,
  schedule,
  name,
  number,
  c,
}: {
  model: Model;
  schedule: readonly (string | null)[];
  name: string;
  number: (v: number, digits: number) => string;
  c: Palette;
}) {
  const a = analysisOf(model, schedule);
  if (!a.days.length)
    return (
      <View style={{ ...c.card, padding: 14 }}>
        <Text style={{ color: c.textDim }}>{t("pa.assign")}</Text>
      </View>
    );
  return (
    <View style={{ ...c.card, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ color: c.text, fontWeight: "700" }}>{t("pa.title")}</Text>
        <Text style={{ color: c.textDim, fontSize: 12 }}>{perWeek(a, number)}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {planCheckKeys.map((k) => {
          const ok = planOk(a, k);
          const value = planValue(a, k);
          return (
            <View
              key={k}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderWidth: 1,
                borderColor: ok === null ? c.border : ok ? c.success : c.danger,
              }}
            >
              <Mark ok={ok} c={c} />
              <Text style={{ color: c.text, fontSize: 12 }}>
                {checkLabel(k)}
                {value === null ? "" : " "}
                {value === null ? null : (
                  <Text style={{ fontWeight: "700" }}>{number(value, 2)}</Text>
                )}
              </Text>
            </View>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => openPlanAnalysis(name, schedule)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          borderRadius: c.radius,
          borderWidth: 1,
          borderColor: c.border,
          paddingVertical: 10,
        }}
      >
        <Icon name="chart" size={16} color={c.text} />
        <Text style={{ color: c.text, fontWeight: "600" }}>{t("pa.full")}</Text>
        <Icon name="chevR" size={16} color={c.text} />
      </Pressable>
    </View>
  );
}
