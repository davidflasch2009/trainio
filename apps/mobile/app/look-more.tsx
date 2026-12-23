import { Stack } from "expo-router";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../src/i18n.ts";
import { Row, Section, Seg, Toggle } from "../src/settings.tsx";
import { usePalette } from "../src/theme.ts";

/** Darstellung → Weitere Optionen: what is not needed every day, as on the web. */
export default function LookMore() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 18, padding: 16, paddingBottom: insets.bottom + 24 }}
    >
      <Stack.Screen options={{ headerShown: true, title: t("more.g.lookMore") }} />
      <Section head={t("look.fine")}>
        <Row title={t("look.radius")} stack>
          <Seg
            k="radius"
            opts={[
              ["auto", t("look.byDesign")],
              ["sharp", t("look.sharp")],
              ["medium", t("look.medium")],
              ["round", t("look.round")],
            ]}
          />
        </Row>
        <Row title={t("look.contrast")} sub={t("look.contrastSub")}>
          <Toggle k="contrast" />
        </Row>
      </Section>
      <Section head={t("look.nav")}>
        <Row title={t("look.navLabels")}>
          <Toggle k="navLabels" />
        </Row>
        <Row title={t("look.startTab")} sub={t("look.startTabSub")} stack>
          <Seg
            k="startTab"
            opts={[
              ["start", t("tab.start")],
              ["training", t("tab.training")],
              ["last", t("look.lastTab")],
            ]}
          />
        </Row>
      </Section>
      <Section head={t("look.motionHead")}>
        <Row title={t("look.haptics")} sub={t("look.hapticsSub")}>
          <Toggle k="haptics" />
        </Row>
      </Section>
      <Section head={t("look.home")}>
        <Row title={t("look.homeStats")}>
          <Toggle k="homeStats" />
        </Row>
      </Section>
    </ScrollView>
  );
}
