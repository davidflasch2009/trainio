import { app } from "@trainio/core/app";
import { formatClock } from "@trainio/core/dates";
import { maxHeartRate } from "@trainio/core/heart";
import { accents, contrast, validHex } from "@trainio/core/look";
import { phasesOf } from "@trainio/core/progress";
import {
  birthYearInput,
  feature,
  featureList,
  finales,
  hrMaxInput,
  repsInput,
} from "@trainio/core/settings";
import { restSounds } from "@trainio/core/sounds";
import { plannedDays } from "@trainio/core/templates";
import { weightInput, decimalText, fromUnit } from "@trainio/core/units";
import type { Box } from "@trainio/core/wave";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccountSection } from "../../src/account.tsx";
import { Icon } from "../../src/icon.tsx";
import { language, t } from "../../src/i18n.ts";
import { Picker } from "../../src/choices.tsx";
import { useMinute } from "../../src/draft.ts";
import {
  Choice,
  NumberSetting,
  Row,
  Section,
  Seg,
  TextSetting,
  Toggle,
} from "../../src/settings.tsx";
import { playSound } from "../../src/sound.ts";
import { TileChooser } from "../../src/tile-chooser.tsx";
import { refreshRecords, saveSettings, useModel } from "../../src/store.ts";
import { mobileDesigns, usePalette } from "../../src/theme.ts";
import { Loose, pressed, useMotionFull, Wave } from "../../src/wave.tsx";

const restOptions = [45, 60, 90, 120, 150, 180, 240, 300];

/** A new 1RM formula and the records it gives. */
async function recalc(formula: string) {
  await saveSettings({ e1rmFormula: formula });
  await refreshRecords();
  Alert.alert(t("more.recalced"));
}

/** Mehr: the settings, in the web app's settings doc. */
export default function More() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const s = model.settings;
  const active = model.activePlan;
  const unit = s.unit;
  const f = model.settingsFields;
  const text = (k: string) => {
    const v = f[k];
    return typeof v === "string" ? v : "";
  };
  const whole = (k: string) => (typeof f[k] === "number" ? String(f[k]) : "");
  const year = new Date(useMinute()).getFullYear();
  const max = maxHeartRate(f, year);
  const phases = phasesOf(f);
  const motion = useMotionFull(s);
  const [struck, strike] = useState<Box | null>(null);
  return (
    <ScrollView
      style={{ flex: 1, marginTop: insets.top, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 18, padding: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={{ color: c.text, fontSize: 28, fontWeight: "700" }}>{t("tab.more")}</Text>
      <AccountSection />
      <Section head="">
        <Pressable accessibilityRole="button" onPress={() => router.navigate("/exercises")}>
          <Row title={t("more.library")}>
            <Icon name="chevR" size={18} color={c.textFaint} />
          </Row>
        </Pressable>
      </Section>
      <Section head={t("more.profile")}>
        <Row title={t("more.name")} sub={t("more.nameSub")}>
          <TextSetting
            value={text("displayName")}
            placeholder={t("more.namePh")}
            commit={(v) => void saveSettings({ displayName: v.trim() })}
          />
        </Row>
        <Row title={t("more.sex")} sub={t("more.sexSub")}>
          <Seg
            fit
            k="sex"
            opts={[
              ["m", t("more.man")],
              ["f", t("more.woman")],
            ]}
          />
        </Row>
        <Row title={t("hr.birthYear")} sub={t("more.birthSub")}>
          <TextSetting
            value={whole("birthYear")}
            placeholder={t("hr.birthYearPh")}
            numeric
            width={90}
            commit={(v) => void saveSettings({ birthYear: birthYearInput(v, year) })}
          />
        </Row>
        <Row title={t("hr.maxTitle")} sub={t("more.maxSub")}>
          <TextSetting
            value={whole("hrMax")}
            placeholder={max?.estimated ? t("more.about", { bpm: max.bpm }) : t("hr.maxPh")}
            numeric
            width={90}
            commit={(v) => void saveSettings({ hrMax: hrMaxInput(v) })}
          />
        </Row>
      </Section>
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
            fit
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
            fit
            k="unit"
            opts={[
              ["kg", "kg"],
              ["lb", "lb"],
            ]}
          />
        </Row>
        <Row title={t("more.step")} sub={t("more.stepSub")}>
          <Seg
            fit
            k="weightSteps"
            opts={[
              [1.25, decimalText(1.25, language)],
              [2.5, decimalText(2.5, language)],
              [5, "5"],
            ]}
          />
        </Row>
        <Row title={t("more.bar")} sub={t("more.barSub")}>
          <NumberSetting
            value={weightInput(s.barKg, unit, language)}
            suffix={unit}
            commit={(v) =>
              void saveSettings({ barKg: Math.round(fromUnit(v, unit) * 1000) / 1000 })
            }
          />
        </Row>
        {(
          [
            [
              "/plates-config",
              t("more.plates"),
              `${(unit === "lb" ? s.platesLb : s.platesKg).join(" · ")} ${unit}`,
            ],
            [
              "/warmup-config",
              t("more.warmups"),
              [
                ...s.warmupSteps.map(([p, r]) => `${p} %×${r}`),
                ...(s.warmupBar ? [t("more.emptyBar")] : []),
              ].join(" · "),
            ],
          ] as const
        ).map(([path, title, sub]) => (
          <Pressable key={path} accessibilityRole="button" onPress={() => router.push(path)}>
            <Row title={title} sub={sub}>
              <Icon name="chevR" size={18} color={c.textFaint} />
            </Row>
          </Pressable>
        ))}
      </Section>
      <Section head={t("more.analysis")}>
        <Row title={t("more.formula")} sub={t("more.formulaSub")}>
          <Picker
            value={s.e1rmFormula}
            options={[
              ["epley", "Epley"],
              ["brzycki", "Brzycki"],
              ["avg", t("st.formula.avg")],
            ]}
            onChange={(v) => void recalc(v)}
          />
        </Row>
        <Row title={t("more.period")} sub={t("more.periodSub")}>
          <Choice
            k="progPeriod"
            opts={[
              ["last", t("more.lastChosen")],
              ["4w", t("period.4w")],
              ["3m", t("period.3m")],
              ["6m", t("period.6m")],
              ["1y", t("period.1y")],
              ["all", t("period.all")],
              ...phases.map((p) => [`ph:${p.id}`, t("more.phase", { name: p.name })] as const),
            ]}
          />
        </Row>
      </Section>
      <Section head={t("more.input")}>
        {(["prefillText", "woPrev", "carryNext", "wakeLock"] as const).map((k) => (
          <Row key={k} title={t(`more.t.${k}`)} sub={t(`more.t.${k}.sub`)}>
            <Toggle k={k} />
          </Row>
        ))}
      </Section>
      <Section head={t("more.view")}>
        {(["woCollapse", "autoScroll", "simpleRPE"] as const).map((k) => (
          <Row key={k} title={t(`more.t.${k}`)} sub={t(`more.t.${k}.sub`)}>
            <Toggle k={k} />
          </Row>
        ))}
      </Section>
      <Section head={t("more.newExercises")}>
        <Row title={t("more.defSets")} sub={t("more.defSetsSub")}>
          <Choice
            k="defSets"
            opts={[1, 2, 3, 4, 5, 6, 8, 10].map((n) => [n, t("more.sets", { count: n })] as const)}
          />
        </Row>
        <Row title={t("more.defReps")} sub={t("more.defRepsSub")}>
          <TextSetting
            value={s.defReps}
            width={90}
            commit={(v) => {
              const reps = repsInput(v);
              if (reps) void saveSettings({ defReps: reps });
              else Alert.alert(t("more.defRepsBad"));
            }}
          />
        </Row>
      </Section>
      <Section head={t("more.finish")}>
        <Row title={t("more.finishConfirm")} sub={t("more.finishConfirmSub")}>
          <Choice
            k="finishConfirm"
            opts={[
              ["always", t("more.always")],
              ["open", t("more.whenOpen")],
              ["never", t("more.never")],
            ]}
          />
        </Row>
        <Row
          title={t("more.finale")}
          sub={
            s.finale === "fight"
              ? t("more.finaleWeb")
              : s.finale === "wave" && !motion
                ? t("more.finaleStill")
                : ""
          }
          stack
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ flex: 1 }}>
              <Seg k="finale" opts={finales.map((v) => [v, t(`more.finale.${v}`)] as const)} />
            </View>
            {s.finale === "wave" && motion ? (
              <Loose inside>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("more.finaleWatch")}
                  hitSlop={8}
                  onPress={(event) => strike(pressed(event))}
                >
                  <Icon name="play" size={20} color={c.text} />
                </Pressable>
              </Loose>
            ) : null}
          </View>
          {struck ? (
            <Modal visible transparent statusBarTranslucent navigationBarTranslucent>
              <Wave from={struck} onCalm={() => strike(null)} />
            </Modal>
          ) : null}
        </Row>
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
        {(["notifyRestDone", "sound"] as const).map((k) => (
          <Row key={k} title={t(`more.t.${k}`)} sub={t(`more.t.${k}.sub`)}>
            <Toggle k={k} />
          </Row>
        ))}
        <Row title={t("more.restSound")} sub={t("more.restSoundSub")}>
          <Choice k="restSound" opts={restSounds.map((k) => [k, t(`more.sound.${k}`)] as const)} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("more.listen")}
            hitSlop={8}
            onPress={() => playSound(s.restSound)}
          >
            <Icon name="play" size={20} color={c.text} />
          </Pressable>
        </Row>
        <Row title={t("more.warn")} sub={t("more.warnSub")}>
          <Choice
            k="restWarnSec"
            opts={[
              [0, t("more.off")],
              ...[5, 10, 15].map((n) => [n, t("more.secBefore", { n })] as const),
            ]}
          />
        </Row>
      </Section>
      <Section head={t("more.special")}>
        <Row title={t("more.afterWarm")} sub={t("more.afterWarmSub")}>
          <Choice
            k="restWarmSec"
            opts={[
              [15, "0:15 min"],
              [30, "0:30 min"],
              [45, "0:45 min"],
              [60, "1:00 min"],
              [90, "1:30 min"],
              ["same", t("more.asNormal")],
            ]}
          />
        </Row>
        <Row title={t("more.beforeDrop")} sub={t("more.beforeDropSub")}>
          <Choice
            k="restDropSec"
            opts={[
              ["normal", t("more.asNormal")],
              [0, t("more.noRest")],
              [10, "0:10 min"],
              [15, "0:15 min"],
              [30, "0:30 min"],
            ]}
          />
        </Row>
      </Section>
      <Section head={t("more.g.look")}>
        <Row title={t("look.design")}>
          <Picker
            value={s.design}
            options={mobileDesigns.map((d) => [d, t(`design.${d}`)] as const)}
            onChange={(design) => void saveSettings({ design })}
          />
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
        <Row title={t("look.accent")} sub={t("look.accentSub")} stack>
          <Swatches />
        </Row>
        {s.homeStats ? (
          <Row title={t("look.tiles")} sub={t("look.tilesSub")} stack>
            <TileChooser />
          </Row>
        ) : null}
        <Row title={t("look.recent")} sub={t("look.recentSub")} stack>
          <Seg
            k="homeRecent"
            opts={[
              [0, t("more.off")],
              [3, "3"],
              [5, "5"],
              [8, "8"],
            ]}
          />
        </Row>
        <Pressable accessibilityRole="button" onPress={() => router.push("/look-more")}>
          <Row title={t("more.g.lookMore")}>
            <Icon name="chevR" size={18} color={c.textFaint} />
          </Row>
        </Pressable>
      </Section>
      {feature(f, "f_tools") ? (
        <Section head={t("more.g.tools")}>
          <Pressable accessibilityRole="button" onPress={() => router.push("/one-rm")}>
            <Row title={t("more.oneRm")} sub={t("more.oneRmSub")}>
              <Icon name="chevR" size={18} color={c.textFaint} />
            </Row>
          </Pressable>
        </Section>
      ) : null}
      <Section head="">
        {(
          [
            ["/data", t("more.g.data")],
            ["/errlog", t("err.title")],
          ] as const
        ).map(([path, title]) => (
          <Pressable key={path} accessibilityRole="button" onPress={() => router.push(path)}>
            <Row title={title}>
              <Icon name="chevR" size={18} color={c.textFaint} />
            </Row>
          </Pressable>
        ))}
      </Section>
      <Text style={{ color: c.textDim, marginHorizontal: 4 }}>{t("more.featuresIntro")}</Text>
      {featureList.map(([g, keys]) => (
        <Section key={g} head={`${t("more.g.features")} · ${t(`more.fg.${g}`)}`}>
          {keys.map((k) => (
            <Row key={k} title={t(`more.t.${k}`)} sub={t(`more.t.${k}.sub`)}>
              <Toggle k={k} />
            </Row>
          ))}
        </Section>
      ))}
      <Text style={{ color: c.textFaint, textAlign: "center", marginBottom: 12 }}>
        {`${app.name} · ${t("more.version", { v: app.version })}`}
      </Text>
    </ScrollView>
  );
}

/** The design's own accent, the preset colours and an own one chosen on the web. */
function Swatches() {
  const c = usePalette();
  const { settingsFields } = useModel();
  const accent = validHex(settingsFields.accent) ? settingsFields.accent.toLowerCase() : "";
  const own = accent && !accents.some(([h]) => h === accent) ? [[accent, ""] as const] : [];
  const swatch = (color: string, label: string, onColor: string) => (
    <Pressable
      key={color || "default"}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: accent === color }}
      onPress={() => void saveSettings({ accent: color })}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: color || c.surface2,
        borderWidth: color ? 0 : 1,
        borderColor: c.borderStrong,
      }}
    >
      {accent === color ? <Icon name="check" size={18} color={onColor} /> : null}
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {swatch("", t("look.accentDefault"), c.text)}
      {[...accents, ...own].map(([h, name]) =>
        swatch(
          h,
          name ? t(`accent.${name}`) : t("look.accentOwn"),
          contrast("#ffffff", h) > 2.2 ? "#ffffff" : "#111111",
        ),
      )}
    </View>
  );
}
