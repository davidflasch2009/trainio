import { useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from "react-native";
import { t } from "./i18n.ts";
import { usePalette } from "./theme.ts";
import { Loose } from "./wave.tsx";

export type PromptSpec = {
  title: string;
  label: string;
  value?: string;
  placeholder?: string;
  numeric?: boolean;
  okLabel?: string;
  ok: (value: string) => void;
};

/** What a dialog in the middle of the screen asks, `children` to answer it with, and its buttons. */
export function Question({
  title,
  text,
  okLabel = t("dialog.ok"),
  ok,
  cancel,
  children,
}: {
  title: string;
  text: string;
  okLabel?: string | undefined;
  ok: (event: GestureResponderEvent) => void;
  cancel: () => void;
  children?: ReactNode;
}) {
  const c = usePalette();
  return (
    <Loose
      style={{
        backgroundColor: c.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: c.border,
        padding: 20,
        gap: 12,
      }}
    >
      <Loose inside>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>{title}</Text>
      </Loose>
      <Loose inside>
        <Text style={{ color: c.textDim, fontSize: 13 }}>{text}</Text>
      </Loose>
      {children}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <Loose inside>
          <Pressable accessibilityRole="button" onPress={cancel} style={{ padding: 12 }}>
            <Text style={{ color: c.textDim, fontWeight: "600" }}>{t("dialog.cancel")}</Text>
          </Pressable>
        </Loose>
        <Loose inside>
          <Pressable
            accessibilityRole="button"
            onPress={ok}
            style={{ padding: 12, paddingHorizontal: 16, borderRadius: c.radius, ...c.btn }}
          >
            <Text style={{ color: c.btnFg, fontWeight: "700" }}>{okLabel}</Text>
          </Pressable>
        </Loose>
      </View>
    </Loose>
  );
}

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
        <Question
          title={spec.title}
          text={spec.label}
          okLabel={spec.okLabel}
          ok={ok}
          cancel={onClose}
        >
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
        </Question>
      </KeyboardAvoidingView>
    </Modal>
  );
}
