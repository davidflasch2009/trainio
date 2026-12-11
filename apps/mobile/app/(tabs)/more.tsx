import { app } from "@trainio/core/app";
import { formatClock } from "@trainio/core/dates";
import { plannedDays } from "@trainio/core/templates";
import { fromUnit, toUnit } from "@trainio/core/units";
import { ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccountSection } from "../../src/account.tsx";
import { t } from "../../src/i18n.ts";
import { Choice, NumberSetting, Row, Section, Seg, Toggle } from "../../src/settings.tsx";
import { saveSettings, useModel } from "../../src/store.ts";
import { mobileDesigns, usePalette } from "../../src/theme.ts";

const restOptions = [45, 60, 90, 120, 150, 180, 240, 300];

/** Mehr: the settings people change most, in the web app's settings doc. */
export default function More() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const s = model.settings;
  const active = model.activePlan;
  const unit = s.unit;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 18, padding: 16, paddingTop: insets.top + 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={{ color: c.text, fontSize: 28, fontWeight: "700" }}>{t("tab.more")}</Text>
      <AccountSection />
      <Section head={t("more.planWeek")}>
        <Row title={t("more.activePlan")} sub={t("more.activePlanSub")}>
          <Choice
            k="activePlanId"
            opts={[["", t("more.noPlan")], ...model.plans.map((p) => [p.id, p.name] as const)]}
          />
        </Row>
        <Row
          title={t("more.weeklyGoal")}
          sub={
            active
              ? t("more.fromPlan", { n: plannedDays(active, model.templateById) })
              : t("more.weeklyGoalSub")
          }
        >
          <Choice
            k="weeklyGoal"
            opts={[1, 2, 3, 4, 5, 6, 7].map((n) => [n, t("more.perWeek", { n })] as const)}
          />
        </Row>
        <Row title={t("more.weekStart")} sub={t("more.weekStartSub")}>
          <Seg
            k="weekStart"
            opts={[
              ["monday", t("more.mon")],
              ["sunday", t("more.sun")],
            ]}
          />
        </Row>
      </Section>
      <Section head={t("more.weights")}>
        <Row title={t("more.unit")} sub={t("more.unitSub")}>
          <Seg
            k="unit"
            opts={[
              ["kg", "kg"],
              ["lb", "lb"],
            ]}
          />
        </Row>
        <Row title={t("more.step")} sub={t("more.stepSub")}>
          <Seg
            k="weightSteps"
            opts={[
              [1.25, "1,25"],
              [2.5, "2,5"],
              [5, "5"],
            ]}
          />
        </Row>
        <Row title={t("more.bar")} sub={t("more.barSub")}>
          <NumberSetting
            value={String(Math.round(toUnit(s.barKg, unit) * 100) / 100).replace(".", ",")}
            suffix={unit}
            commit={(v) =>
              void saveSettings({ barKg: Math.round(fromUnit(v, unit) * 1000) / 1000 })
            }
          />
        </Row>
      </Section>
      <Section head={t("more.input")}>
        {(["prefillText", "woPrev", "carryNext"] as const).map((k) => (
          <Row key={k} title={t(`more.t.${k}`)} sub={t(`more.t.${k}.sub`)}>
            <Toggle k={k} />
          </Row>
        ))}
      </Section>
      <Section head={t("more.g.rest")}>
        <Row title={t("more.defRest")} sub={t("more.defRestSub")}>
          <Choice
            k="defaultRestSec"
            opts={restOptions.map((n) => [n, `${formatClock(n)} min`] as const)}
          />
        </Row>
        <Row title={t("more.t.autoRest")} sub={t("more.t.autoRest.sub")}>
          <Toggle k="autoRest" />
        </Row>
      </Section>
      <Section head={t("more.g.look")}>
        <Row title={t("look.design")}>
          <Choice k="design" opts={mobileDesigns.map((d) => [d, t(`design.${d}`)] as const)} />
        </Row>
        <Row title={t("look.mode")} sub={t("look.modeSub")} stack>
          <Seg
            k="theme"
            opts={[
              ["light", t("look.light")],
              ["dark", t("look.dark")],
              ["system", t("look.system")],
              ["time", t("look.time")],
            ]}
          />
        </Row>
      </Section>
      <Text style={{ color: c.textFaint, textAlign: "center", marginBottom: 12 }}>
        {`${app.name} · ${t("more.version", { v: app.version })}`}
      </Text>
    </ScrollView>
  );
}
