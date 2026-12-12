import { dayNumber, isoDate } from "@trainio/core/dates";
import { bpmOf, restingNow } from "@trainio/core/heart";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, Vibration, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { Segments } from "../src/choices.tsx";
import { saveHeart } from "../src/heart.ts";
import { t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { saveSettings, useModel } from "../src/store.ts";
import { usePalette, type Palette } from "../src/theme.ts";

const rhrTaps = 20;
const ring = 2 * Math.PI * 52;
type Stage = "run" | "counting" | "countInput" | "result" | "manual";

function Btn({
  label,
  onPress,
  primary = true,
  disabled = false,
  c,
}: {
  label: string;
  onPress: (at: number) => void;
  primary?: boolean;
  disabled?: boolean;
  c: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => onPress(Date.now())}
      style={{
        flex: 1,
        alignItems: "center",
        padding: 14,
        borderRadius: c.radius,
        backgroundColor: primary ? c.btnBg : "transparent",
        borderWidth: primary ? 0 : 1,
        borderColor: c.border,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ color: primary ? c.btnFg : c.text, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

/** Ruhepuls messen: tap along with the pulse, or count it for 30 s, or type it in. */
export default function HeartMeasure() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [mode, setMode] = useState<"tap" | "count">(
    model.settingsFields.rhrMode === "count" ? "count" : "tap",
  );
  const [stage, setStage] = useState<Stage>("run");
  const [taps, setTaps] = useState<number[]>([]);
  const [hint, setHint] = useState("");
  const [result, setResult] = useState<{ bpm: number; shaky: boolean; how: string } | null>(null);
  const [left, setLeft] = useState(30);
  const [count, setCount] = useState("");
  const [manual, setManual] = useState("");
  const [countFrom, setCountFrom] = useState<number | null>(null);
  useEffect(() => {
    if (stage !== "counting" || countFrom === null) return undefined;
    const timer = setInterval(() => {
      const rest = 30 - (Date.now() - countFrom) / 1000;
      setLeft(rest);
      if (rest > 0) return;
      clearInterval(timer);
      Vibration.vibrate([0, 200, 80, 200]);
      setStage("countInput");
    }, 100);
    return () => clearInterval(timer);
  }, [stage, countFrom]);
  const today = isoDate();
  const now = restingNow(model.restingRates, dayNumber(today));
  const pick = (m: "tap" | "count") => {
    setMode(m);
    setStage("run");
    setTaps([]);
    setHint("");
    setLeft(30);
  };
  const done = (bpm: number, how: string) => {
    void saveHeart(today, { rhr: Math.round(bpm), rhrM: how });
    if (how !== "manual" && how !== model.settingsFields.rhrMode)
      void saveSettings({ rhrMode: how });
    Alert.alert(t("hr.saved", { bpm }));
    router.back();
  };
  const show = (r: { bpm: number; shaky: boolean } | null, how: string) => {
    setResult(r ? { ...r, how } : { bpm: 0, shaky: false, how });
    setStage("result");
    Vibration.vibrate(r && r.bpm >= 30 && r.bpm <= 130 ? [0, 30, 60, 30] : 120);
  };
  const tap = (time: number) => {
    const prev = taps.at(-1);
    let next = [...taps, time];
    if (prev !== undefined && time - prev > 2500) {
      next = [time];
      setHint(t("hr.restarted"));
    }
    setTaps(next);
    Vibration.vibrate(6);
    if (next.length >= rhrTaps) show(bpmOf(next), "tap");
  };
  const countStart = (at: number) => {
    Vibration.vibrate(40);
    setCountFrom(at);
    setStage("counting");
  };
  const live = taps.length >= 5 ? bpmOf(taps) : null;
  const counted = Number.parseInt(count, 10) > 0 ? Number.parseInt(count, 10) * 2 : null;
  const ok = result !== null && result.bpm >= 30 && result.bpm <= 130;
  const big = (value: string | number) => (
    <View style={{ alignItems: "center" }}>
      <Text style={{ color: c.text, fontSize: 56, fontWeight: "800" }}>{value}</Text>
      <Text style={{ color: c.textDim }}>{t("hr.perMinute")}</Text>
    </View>
  );
  const input = {
    color: c.text,
    backgroundColor: c.surface2,
    borderRadius: c.radius,
    padding: 12,
    fontSize: 24,
    textAlign: "center",
  } as const;
  let body;
  if (stage === "manual")
    body = (
      <>
        <Text style={{ color: c.textDim }}>{t("hr.manualLabel")}</Text>
        <TextInput
          value={manual}
          onChangeText={setManual}
          keyboardType="number-pad"
          autoFocus
          placeholder={t("hr.manualPh")}
          placeholderTextColor={c.textFaint}
          style={input}
        />
        {
          <Btn
            label={t("phase.save")}
            onPress={() => {
              const v = Number.parseInt(manual, 10);
              if (!(v >= 30 && v <= 130)) return Alert.alert(t("hr.range"));
              return done(v, "manual");
            }}
            c={c}
          />
        }
      </>
    );
  else if (stage === "result" && result)
    body = (
      <>
        {big(ok ? result.bpm : "–")}
        {!ok ? (
          <Text style={{ color: c.danger, textAlign: "center" }}>{t("hr.bad")}</Text>
        ) : result.shaky ? (
          <Text style={{ color: c.gold, textAlign: "center" }}>{t("hr.shaky")}</Text>
        ) : null}
        {ok && now ? (
          <Text style={{ color: c.textDim, textAlign: "center" }}>
            {now.today
              ? t("hr.replaces", { bpm: now.last.bpm })
              : t("hr.avg7", { bpm: Math.round(now.base) })}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Btn label={t("hr.again")} onPress={() => pick(mode)} primary={false} c={c} />
          {ok ? (
            <Btn label={t("phase.save")} onPress={() => done(result.bpm, result.how)} c={c} />
          ) : null}
        </View>
      </>
    );
  else if (mode === "tap")
    body = (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("hr.tapAria")}
          onPressIn={(e) => tap(e.nativeEvent.timestamp)}
          style={{
            alignSelf: "center",
            width: 200,
            height: 200,
            borderRadius: 100,
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            backgroundColor: c.accentSoft,
            borderWidth: 2,
            borderColor: c.accent,
          }}
        >
          <Icon name="heart" size={48} color={c.accentText} />
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("hr.tap")}</Text>
        </Pressable>
        {big(live ? live.bpm : "–")}
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface3 }}>
          <View
            style={{
              height: 6,
              borderRadius: 3,
              backgroundColor: c.accent,
              width: `${Math.min(100, (Math.max(0, taps.length - 1) / (rhrTaps - 1)) * 100)}%`,
            }}
          />
        </View>
        <Text style={{ color: c.textDim, fontSize: 12, textAlign: "center" }}>
          {hint || t("hr.tapHint", { n: rhrTaps })}
        </Text>
      </>
    );
  else if (stage === "countInput")
    body = (
      <>
        <Text style={{ color: c.textDim }}>{t("hr.countLabel")}</Text>
        <TextInput
          value={count}
          onChangeText={setCount}
          keyboardType="number-pad"
          autoFocus
          placeholder={t("hr.countPh")}
          placeholderTextColor={c.textFaint}
          style={input}
        />
        {big(counted ?? "–")}
        <Btn
          label={t("phase.save")}
          onPress={() => (counted ? done(counted, "count") : undefined)}
          disabled={!(counted && counted >= 30 && counted <= 130)}
          c={c}
        />
      </>
    );
  else
    body = (
      <>
        <View
          style={{
            alignSelf: "center",
            width: 180,
            height: 180,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Svg width={180} height={180} viewBox="0 0 120 120" style={{ position: "absolute" }}>
            <Circle cx={60} cy={60} r={52} fill="none" strokeWidth={8} stroke={c.surface3} />
            <Circle
              cx={60}
              cy={60}
              r={52}
              fill="none"
              strokeWidth={8}
              stroke={c.accent}
              strokeDasharray={`${ring} ${ring}`}
              strokeDashoffset={ring * Math.min(1, Math.max(0, 1 - left / 30))}
              transform="rotate(-90 60 60)"
            />
          </Svg>
          <Text style={{ color: c.text, fontSize: 48, fontWeight: "800" }}>
            {Math.max(0, Math.ceil(left))}
          </Text>
        </View>
        {stage === "counting" ? (
          <>
            <Text style={{ color: c.text, fontWeight: "700", textAlign: "center" }}>
              {t("hr.counting")}
            </Text>
            <Btn label={t("dialog.cancel")} onPress={() => pick("count")} primary={false} c={c} />
          </>
        ) : (
          <>
            <Btn label={t("hiit.start")} onPress={(at) => countStart(at)} c={c} />
            <Text style={{ color: c.textDim, fontSize: 12, textAlign: "center" }}>
              {t("hr.countHint")}
            </Text>
          </>
        )}
      </>
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("dialog.close")}
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="x" size={22} color={c.text} />
        </Pressable>
        <Text
          style={{
            color: c.text,
            fontSize: 17,
            fontWeight: "700",
            flex: 1,
            textAlign: "center",
            marginRight: 44,
          }}
        >
          {t("hr.measure")}
        </Text>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
      >
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("hr.measureInfo")}</Text>
        <Segments
          options={[
            ["tap", t("hr.modeTap")],
            ["count", t("hr.modeCount")],
          ]}
          value={mode}
          onChange={pick}
        />
        {body}
        <Pressable
          accessibilityRole="button"
          onPress={() => setStage("manual")}
          style={{ alignSelf: "center", padding: 10 }}
        >
          <Text style={{ color: c.accentText, fontWeight: "600" }}>{t("hr.manual")}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
