import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, Text, TextInput, View } from "react-native";
import { t } from "./i18n.ts";
import { usePalette } from "./theme.ts";

export type PromptSpec = {
  title: string;
  label: string;
  value?: string;
  placeholder?: string;
  numeric?: boolean;
  okLabel?: string;
  ok: (value: string) => void;
};

/** Asks for one line of text, as the web app's prompt dialog; Android has no `Alert.prompt`. */
export function Prompt({ spec, onClose }: { spec: PromptSpec; onClose: () => void }) {
  const c = usePalette();
  const [value, setValue] = useState(spec.value ?? "");
  const ok = () => {
    onClose();
    spec.ok(value);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior="padding"
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 24,
          backgroundColor: "rgba(0,0,0,0.45)",
        }}
      >
        <View style={{ backgroundColor: c.surface, borderRadius: 16, padding: 20, gap: 12 }}>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>{spec.title}</Text>
          <Text style={{ color: c.textDim, fontSize: 13 }}>{spec.label}</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            placeholder={spec.placeholder}
            placeholderTextColor={c.textFaint}
            keyboardType={spec.numeric ? "number-pad" : "default"}
            autoFocus
            selectTextOnFocus
            onSubmitEditing={ok}
            style={{
              color: c.text,
              backgroundColor: c.surface2,
              borderRadius: c.radius,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 16,
            }}
          />
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={onClose} style={{ padding: 12 }}>
              <Text style={{ color: c.textDim, fontWeight: "600" }}>{t("dialog.cancel")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={ok}
              style={{
                padding: 12,
                paddingHorizontal: 16,
                borderRadius: c.radius,
                backgroundColor: c.btnBg,
              }}
            >
              <Text style={{ color: c.btnFg, fontWeight: "700" }}>
                {spec.okLabel ?? t("dialog.ok")}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
