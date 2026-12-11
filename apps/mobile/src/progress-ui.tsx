import type { ReactNode } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import type { Model } from "@trainio/core/model";
import type { Format } from "@trainio/core/format";
import type { Range } from "@trainio/core/progress";
import { Icon } from "./icon.tsx";
import { t } from "./i18n.ts";
import { radius, type Palette } from "./theme.ts";

export type ProgressProps = { model: Model; f: Format; today: number; range: Range; c: Palette };
const scopes = ["total", "exercise", "muscle"] as const;
export type Scope = (typeof scopes)[number];
export const scopeOptions = scopes.map((scope) => [scope, t(`st.scope.${scope}`)] as const);
export function Card({
  title,
  info,
  c,
  children,
}: {
  title: string;
  info?: string;
  c: Palette;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: radius,
        padding: 14,
        gap: 8,
      }}
    >
      {info ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => Alert.alert(title, info, [{ text: t("dialog.close") }])}
          style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 }}
        >
          <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600", flex: 1 }}>
            {title}
          </Text>
          <Icon name="info" size={18} color={c.textDim} />
        </Pressable>
      ) : (
        <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>{title}</Text>
      )}
      {children}
    </View>
  );
}

export function Big({ value, small, c }: { value: string | number; small: string; c: Palette }) {
  return (
    <Text style={{ color: c.text, fontSize: 30, fontWeight: "700" }}>
      {`${value} `}
      <Text style={{ color: c.textDim, fontSize: 13, fontWeight: "600" }}>{small}</Text>
    </Text>
  );
}
