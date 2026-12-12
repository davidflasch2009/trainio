import type { Format } from "@trainio/core/format";
import { milestones, milestoneText, tierName } from "@trainio/core/milestones";
import type { Model } from "@trainio/core/model";
import { tierColors, tierOf } from "@trainio/core/progress";
import { Text, View } from "react-native";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { Card } from "./progress-ui.tsx";
import type { Palette } from "./theme.ts";

/** Meilensteine: 5 tiers per milestone with the way to the next one, and the special badges. */
export function Milestones({
  model,
  f,
  today,
  c,
}: {
  model: Model;
  f: Format;
  today: number;
  c: Palette;
}) {
  const { groups, special, got, total } = milestones(model, today);
  return (
    <>
      <Text style={{ color: c.text, fontSize: 22, fontWeight: "700", marginTop: 8 }}>
        {t("pg.milestones")}
      </Text>
      <Text style={{ color: c.textDim, fontSize: 13 }}>{t("ms.reached", { got, total })}</Text>
      {groups.map(([group, items]) => (
        <Card key={group} title={t(group)} c={c}>
          {items.map(({ icon, label, value, tiers, unit }) => {
            const { n: tier, next, share } = tierOf(value, tiers);
            const fmt = (x: number) => milestoneText(f, t, unit, x);
            const color = tier ? (tierColors[tier - 1] ?? c.accent) : c.surface3;
            return (
              <View key={label} style={{ flexDirection: "row", gap: 12, paddingVertical: 6 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: 2,
                    borderColor: color,
                  }}
                >
                  <Icon name={icon} size={18} color={tier ? color : c.textFaint} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ color: c.text, fontWeight: "700" }}>{t(label)}</Text>
                    {tier ? (
                      <Text style={{ color, fontWeight: "700", fontSize: 12 }}>
                        {tierName(t, tier - 1)}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    {tierColors.map((tc, i) => (
                      <View
                        key={tc}
                        accessibilityLabel={`${tierName(t, i)}: ${fmt(tiers[i] ?? 0)}`}
                        style={{
                          flex: 1,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: i < tier ? tc : c.surface3,
                        }}
                      />
                    ))}
                  </View>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surface2 }}>
                    <View
                      style={{
                        width: `${Math.round(share * 100)}%`,
                        height: 4,
                        borderRadius: 2,
                        backgroundColor: c.accent,
                      }}
                    />
                  </View>
                  <Text style={{ color: c.textDim, fontSize: 12 }}>
                    {`${fmt(value)} · ${next === null ? t("ms.top") : t("ms.toNext", { left: fmt(next - value), tier: tierName(t, tier), at: fmt(next) })}`}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>
      ))}
      <Card title={t("ms.special")} c={c}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {special.map(([icon, label, sub, ok]) => (
            <View
              key={label}
              style={{
                flexBasis: "47%",
                flexGrow: 1,
                alignItems: "center",
                gap: 4,
                padding: 10,
                borderRadius: c.radius,
                backgroundColor: ok ? c.accentSoft : c.surface2,
                opacity: ok ? 1 : 0.5,
              }}
            >
              <Icon name={icon} size={22} color={ok ? c.accentText : c.textFaint} />
              <Text style={{ color: c.text, fontWeight: "600", textAlign: "center" }}>
                {t(label)}
              </Text>
              {sub ? (
                <Text style={{ color: c.textDim, fontSize: 11, textAlign: "center" }}>
                  {t(sub)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}
