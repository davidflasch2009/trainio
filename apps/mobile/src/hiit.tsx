import { entryName } from "@trainio/core/i18n";
import { parseDuration } from "@trainio/core/dates";
import {
  finishHiit,
  minutesText,
  skipHiitPhase,
  startHiit,
  toggleHiitPause,
  type Draft,
} from "@trainio/core/draft";
import { formatter } from "@trainio/core/format";
import {
  hiitKeys,
  hiitPhases,
  hiitPresets,
  hiitState,
  hiitTotal,
  intervalLength,
  type HiitConfig,
  type HiitRun,
} from "@trainio/core/heart";
import type { Model } from "@trainio/core/model";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { useNow, workoutDraft } from "./draft.ts";
import { language, t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { saveSettings } from "./store.ts";
import { usePalette, type Palette } from "./theme.ts";
import { signedPad } from "./ui.tsx";
import { vibrate } from "./haptics.ts";

const mmss = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const phaseName = (key: "warm" | "work" | "rest" | "cool") => t(`hiit.${key}`);
const change = (next: (d: Draft, at: number) => Draft) => {
  const live = workoutDraft.get();
  if (live) workoutDraft.set(next(live, Date.now()));
};

type Form = Record<(typeof hiitKeys)[number], string>;
const formOf = (cfg: HiitConfig): Form => ({
  warm: minutesText(cfg.warm),
  work: minutesText(cfg.work),
  rest: minutesText(cfg.rest),
  rounds: String(cfg.rounds),
  cool: minutesText(cfg.cool),
});
const configOf = (form: Form): HiitConfig => ({
  warm: parseDuration(form.warm) ?? 0,
  work: parseDuration(form.work) ?? 0,
  rest: parseDuration(form.rest) ?? 0,
  rounds: Math.min(50, Math.max(0, Number.parseInt(form.rounds, 10) || 0)),
  cool: parseDuration(form.cool) ?? 0,
});

function Button({
  icon,
  label,
  onPress,
  c,
  primary = false,
}: {
  icon?: "play" | "pause" | "skip";
  label: string;
  onPress: () => void;
  c: Palette;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flex: 1,
        flexDirection: "row",
        gap: 6,
        alignItems: "center",
        justifyContent: "center",
        padding: 14,
        borderRadius: c.radius,
        ...(primary
          ? c.btn
          : { backgroundColor: "transparent", borderWidth: 1, borderColor: c.border }),
      }}
    >
      {icon ? <Icon name={icon} size={18} color={primary ? c.btnFg : c.text} /> : null}
      <Text style={{ color: primary ? c.btnFg : c.text, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

/** Starts the intervals on the cardio entry; false when it is gone. */
function startTimer(uid: string, cfg: HiitConfig) {
  void saveSettings({ hiit: cfg });
  const draft = workoutDraft.get();
  if (!draft?.entries.some((e) => e.uid === uid)) return false;
  workoutDraft.set(startHiit(draft, uid, cfg, Date.now()));
  vibrate(40);
  return true;
}

/** Intervalle einrichten: presets, warm-up, work, rest, rounds, cool-down; starts on a cardio entry. */
export function HiitSetup({
  model,
  uid,
  onStart,
  onClose,
}: {
  model: Model;
  uid: string;
  onStart: () => void;
  onClose: () => void;
}) {
  const c = usePalette();
  const f = formatter(language, model.settings.unit);
  const [form, setForm] = useState(() => formOf(model.settings.hiit));
  const cfg = configOf(form);
  const go = () => {
    if (!cfg.work || !cfg.rounds) return Alert.alert(t("hiit.need"));
    return startTimer(uid, cfg) ? onStart() : onClose();
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("dialog.close")}
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}
        onPress={onClose}
      />
      <ScrollView
        style={{
          backgroundColor: c.surface,
          flexGrow: 0,
          maxHeight: "85%",
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
        }}
        contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{t("hiit.title")}</Text>
        <Text style={{ color: c.textDim, fontSize: 13 }}>{t("hiit.info")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {hiitPresets.map((p) => {
            const on = hiitKeys.every((k) => p[k] === cfg[k]);
            return (
              <Pressable
                key={p.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setForm(formOf(p))}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: on ? c.accent : c.border,
                  backgroundColor: on ? c.accent : "transparent",
                }}
              >
                <Text
                  style={{ color: on ? c.accentInk : c.text }}
                >{`${p.rounds} × ${intervalLength(p.work)}`}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {hiitKeys.map((key) => (
            <View key={key} style={{ flexBasis: "30%", flexGrow: 1, gap: 4 }}>
              <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>
                {t(`hiit.${key}`)}
              </Text>
              <TextInput
                value={form[key]}
                onChangeText={(v) => setForm({ ...form, [key]: v })}
                keyboardType={key === "rounds" ? "number-pad" : signedPad}
                style={{
                  color: c.text,
                  backgroundColor: c.surface2,
                  borderRadius: c.radius,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 16,
                }}
              />
            </View>
          ))}
        </View>
        <Text style={{ color: c.text }}>
          {`${t("hiit.total")} `}
          <Text style={{ fontWeight: "700" }}>
            {cfg.work && cfg.rounds
              ? t("hiit.totalValue", {
                  duration: f.duration(hiitTotal(cfg)),
                  rounds: cfg.rounds,
                  length: intervalLength(cfg.work),
                })
              : "–"}
          </Text>
        </Text>
        <View style={{ flexDirection: "row" }}>
          <Button icon="play" label={t("hiit.start")} onPress={go} c={c} primary />
        </View>
      </ScrollView>
    </Modal>
  );
}

type Result = { complete: boolean; seconds: number; rounds: number; work: number; name: string };

const R = 120;
const L = 2 * Math.PI * R;

/** The running timer, big: phase, round, ring, what comes next, the whole line, pause, skip, stop. */
export function HiitRunning({ model, onClose }: { model: Model; onClose: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const f = formatter(language, model.settings.unit);
  const now = useNow();
  const [result, setResult] = useState<Result | null>(null);
  const run = workoutDraft.get()?.hiit ?? null;
  const st = run ? hiitState(run, now) : null;
  const phase = useRef<number | null>(null);
  const finish = (complete: boolean) => {
    const draft = workoutDraft.get();
    const live = draft?.hiit;
    const done = draft && finishHiit(draft, Date.now(), complete);
    if (!live || !done) return;
    workoutDraft.set(done.draft);
    if (complete) vibrate([0, 200, 100, 200, 100, 400]);
    setResult({
      complete,
      seconds: done.seconds,
      rounds: done.rounds,
      work: live.cfg.work,
      name: done.entry ? entryName(t, done.entry) : "",
    });
  };
  const done = st?.done ?? false;
  const at = st?.i ?? -1;
  const key = st && !st.done ? st.cur.key : null;
  const paused = Boolean(run?.pausedAt);
  useEffect(() => {
    if (done) {
      finish(true);
      return;
    }
    if (phase.current !== null && phase.current !== at && !paused)
      vibrate(key === "work" ? [0, 250, 100, 250] : 300);
    phase.current = at;
    // oxlint-disable-next-line react/exhaustive-deps -- vibrates on a phase change only
  }, [done, at]);
  const stop = () => {
    const live = workoutDraft.get()?.hiit;
    if (!live) return;
    const { elapsed } = hiitState(live, Date.now());
    Alert.alert(
      t("hiit.stopTitle"),
      elapsed >= 60
        ? t("hiit.stopLogged", { duration: f.duration(elapsed) })
        : t("hiit.stopNothing"),
      [
        { text: t("dialog.cancel"), style: "cancel" },
        { text: t("hiit.stop"), style: "destructive", onPress: () => finish(false) },
      ],
    );
  };
  let body = null;
  if (result)
    body = (
      <View style={{ alignItems: "center", gap: 12 }}>
        <Icon name={result.complete ? "trophy" : "checkCircle"} size={64} color={c.accentText} />
        <Text style={{ color: c.text, fontSize: 22, fontWeight: "700" }}>
          {t(result.complete ? "hiit.doneTitle" : "hiit.stopped")}
        </Text>
        <Text style={{ color: c.textDim, textAlign: "center" }}>
          {t("hiit.summary", {
            rounds: result.rounds,
            length: intervalLength(result.work),
            duration: f.duration(result.seconds),
          })}
          {result.name ? `\n${t("hiit.loggedAt", { name: result.name })}` : ""}
        </Text>
        <View style={{ flexDirection: "row", alignSelf: "stretch" }}>
          <Button label={t("hiit.ok")} onPress={onClose} c={c} primary />
        </View>
      </View>
    );
  else if (run && st && !st.done) {
    const phases = hiitPhases(run.cfg);
    const cur = st.cur;
    const following = phases[st.i + 1];
    const color = cur.key === "work" ? c.danger : cur.key === "rest" ? c.success : c.accent;
    body = (
      <View style={{ alignItems: "center", gap: 10 }}>
        <Text style={{ color, fontSize: 28, fontWeight: "800" }}>
          {run.pausedAt ? t("hiit.pause") : phaseName(cur.key)}
        </Text>
        <Text style={{ color: c.textDim }}>
          {cur.round
            ? t("hiit.round", { n: cur.round, total: run.cfg.rounds })
            : cur.key === "warm"
              ? t("hiit.after", { rounds: run.cfg.rounds, length: intervalLength(run.cfg.work) })
              : t("hiit.almost")}
        </Text>
        <View style={{ width: 260, height: 260, alignItems: "center", justifyContent: "center" }}>
          <Svg width={260} height={260} viewBox="0 0 280 280" style={{ position: "absolute" }}>
            <Circle cx={140} cy={140} r={R} fill="none" strokeWidth={14} stroke={c.surface3} />
            <Circle
              cx={140}
              cy={140}
              r={R}
              fill="none"
              strokeWidth={14}
              stroke={color}
              strokeLinecap="round"
              strokeDasharray={`${L} ${L}`}
              strokeDashoffset={L * (1 - st.left / cur.len)}
              transform="rotate(-90 140 140)"
            />
          </Svg>
          <Text style={{ color: c.text, fontSize: 56, fontWeight: "800" }}>{mmss(st.left)}</Text>
          <Text style={{ color: c.textDim, fontSize: 13 }}>
            {following
              ? t("hiit.next", {
                  length: intervalLength(following.len),
                  phase: phaseName(following.key).toLowerCase(),
                })
              : t("hiit.last")}
          </Text>
        </View>
        <View style={{ flexDirection: "row", height: 8, gap: 2, alignSelf: "stretch" }}>
          {phases.map((p, k) => (
            <View
              key={`${p.key}${p.round ?? ""}`}
              style={{
                flexGrow: p.len,
                height: 8,
                borderRadius: 2,
                backgroundColor: k < st.i ? c.accent : k === st.i ? color : c.surface3,
                opacity: k <= st.i ? 1 : 0.6,
              }}
            />
          ))}
        </View>
        <Text style={{ color: c.textDim }}>
          {t("hiit.leftPre") ? `${t("hiit.leftPre")} ` : ""}
          <Text style={{ color: c.text, fontWeight: "700" }}>{mmss(st.total - st.elapsed)}</Text>
          {` ${t("hiit.leftOf", { total: f.duration(st.total) })}`}
        </Text>
        <View style={{ flexDirection: "row", gap: 8, alignSelf: "stretch" }}>
          <Button
            icon={run.pausedAt ? "play" : "pause"}
            label={t(run.pausedAt ? "hiit.resume" : "hiit.pause")}
            onPress={() => change(toggleHiitPause)}
            c={c}
          />
          <Button icon="skip" label={t("hiit.skip")} onPress={() => change(skipHiitPhase)} c={c} />
        </View>
        <View style={{ flexDirection: "row", alignSelf: "stretch" }}>
          <Button label={t("hiit.stop")} onPress={stop} c={c} />
        </View>
      </View>
    );
  }
  return (
    <Modal
      visible
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: c.bg,
          paddingTop: insets.top + 8,
          paddingHorizontal: 20,
          gap: 16,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("dialog.close")}
            onPress={onClose}
            style={{ minWidth: 44, minHeight: 44, justifyContent: "center" }}
          >
            <Icon name="chevD" size={24} color={c.text} />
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
            {t("hiit.running")}
          </Text>
        </View>
        {body}
      </View>
    </Modal>
  );
}

const pillText = (run: HiitRun, at: number) => {
  const st = hiitState(run, at);
  if (st.done) return t("hiit.pillDone");
  return `${phaseName(st.cur.key)} · ${mmss(st.left)}${st.cur.round ? t("hiit.pillRound", { n: st.cur.round, total: run.cfg.rounds }) : ""}${run.pausedAt ? t("hiit.pillPaused") : ""}`;
};

/** The running timer on its cardio card; opens it big. */
export function HiitPill({ run, onPress, c }: { run: HiitRun; onPress: () => void; c: Palette }) {
  const now = useNow();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        padding: 10,
        borderRadius: c.radius,
        backgroundColor: c.accentSoft,
      }}
    >
      <Icon name="timer" size={18} color={c.accentText} />
      <Text style={{ color: c.text, fontWeight: "600", flex: 1 }}>{pillText(run, now)}</Text>
      <Icon name="chevR" size={18} color={c.textDim} />
    </Pressable>
  );
}

/* A request from outside the workout (heart section, Start) to set up intervals on an entry. */
let asked: string | null = null;
const askedListeners = new Set<() => void>();
export const hiitRequest = {
  get: () => asked,
  set: (uid: string | null) => {
    asked = uid;
    for (const listener of askedListeners) listener();
  },
  subscribe: (listener: () => void) => {
    askedListeners.add(listener);
    return () => void askedListeners.delete(listener);
  },
};
