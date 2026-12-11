import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "./i18n.ts";
import { usePalette } from "./theme.ts";

/** A tab whose screen is not ported yet: its title and a line that says so. */
export function Soon({ title }: { title: string }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, padding: 16, paddingTop: insets.top + 16, backgroundColor: c.bg }}>
      <Text style={{ color: c.text, fontSize: 28, fontWeight: "700" }}>{title}</Text>
      <Text style={{ color: c.textDim, fontSize: 15, marginTop: 8 }}>{t("mobile.soon")}</Text>
    </View>
  );
}
