import {
  analyzeArrow,
  arrowCommitOf,
  arrowErrorText,
  arrowExample,
  arrowWarnings,
  brokenText,
  previousArrow,
  type ArrowAnalysis,
} from "@trainio/core/arrow";
import { muscles, norm } from "@trainio/core/exercises";
import { formatter } from "@trainio/core/format";
import { exerciseName, categoryLabel } from "@trainio/core/i18n";
import { newId } from "@trainio/core/store";
import { setStringAsync } from "expo-clipboard";
import { File } from "expo-file-system";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EditorHead } from "../src/editor-head.tsx";
import { language, t } from "../src/i18n.ts";
import { Icon } from "../src/icon.tsx";
import { applyChanges, store, useModel } from "../src/store.ts";
import { usePalette, type Palette } from "../src/theme.ts";

const longDay = { day: "2-digit", month: "2-digit", year: "numeric" } as const;
const tableDay = { day: "2-digit", month: "2-digit", year: "2-digit" } as const;

async function commit(a: ArrowAnalysis, replace: ReturnType<typeof previousArrow>) {
  const result = arrowCommitOf(a, store.docs(), replace, t("arrow.workout"), Date.now(), newId);
  const prs = await applyChanges(result.puts, result.removes);
  Alert.alert(
    t("arrow.title"),
    [
      `${result.replaced ? `${t("arrow.doneReplaced", { count: result.replaced })} · ` : ""}${t("arrow.done", { workouts: result.workouts, exercises: result.exercises, prs })}`,
      result.fallback ? t("arrow.fallback", { count: result.fallback }) : "",
      a.broken.length ? t("arrow.skipped", { count: a.broken.length }) : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
  router.navigate("/progress");
}

function Line({
  icon,
  text,
  color,
  c,
}: {
  icon: "checkCircle" | "calendar" | "dumbbell" | "swap" | "layers" | "chart" | "warn" | "xCircle";
  text: string;
  color?: string;
  c: Palette;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Icon name={icon} size={16} color={color ?? c.textDim} />
      <Text style={{ color: color ?? c.text, flex: 1, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

function Preview({
  a,
  prev,
  replace,
  c,
}: {
  a: ArrowAnalysis;
  prev: ReturnType<typeof previousArrow>;
  replace: boolean;
  c: Palette;
}) {
  const f = formatter(language, "kg");
  const ok = a.items.filter((w) => !w.duplicate).length;
  const first = a.items[0];
  const last = a.items.at(-1);
  const aliased = [...a.mapping].filter(([k, m]) => !m.fresh && norm(m.name) !== k);
  const head = a.items.slice(0, 5);
  const tail = a.items.length > 10 ? a.items.slice(-5) : a.items.slice(5);
  const line = (w: ArrowAnalysis["items"][number]) => (
    <View
      key={w.index}
      style={{ flexDirection: "row", gap: 8, paddingVertical: 3, opacity: w.duplicate ? 0.5 : 1 }}
    >
      <Text style={{ color: c.textDim, width: 70, fontSize: 13 }}>{f.day(w.date, tableDay)}</Text>
      <Text
        numberOfLines={1}
        style={{
          color: c.text,
          fontWeight: "600",
          flex: 1,
          fontSize: 13,
          textDecorationLine: w.duplicate ? "line-through" : "none",
        }}
      >
        {w.name || t("arrow.workout")}
      </Text>
      <Text style={{ color: c.textDim, fontSize: 12 }}>
        {t("arrow.line", {
          entries: w.entries.length,
          sets: w.entries.reduce((n, e) => n + e.sets.length, 0),
        })}
      </Text>
    </View>
  );
  const heading = { color: c.text, fontWeight: "700", marginTop: 12 } as const;
  return (
    <>
      <View style={{ ...c.card, padding: 14, gap: 6 }}>
        <Line icon="checkCircle" text={t("arrow.valid")} c={c} />
        {first && last ? (
          <Line
            icon="calendar"
            text={t("arrow.period", {
              from: f.day(first.date, longDay),
              to: f.day(last.date, longDay),
            })}
            c={c}
          />
        ) : null}
        <Line
          icon="dumbbell"
          text={
            a.items.length === ok
              ? t("arrow.found", { count: a.items.length })
              : t("arrow.foundSome", { count: a.items.length, ok })
          }
          c={c}
        />
        {prev && replace ? (
          <Line icon="swap" text={t("arrow.replaced", { count: prev.workouts.length })} c={c} />
        ) : null}
        <Line
          icon="layers"
          text={t("arrow.unique", { count: a.mapping.size, fresh: a.newExercises.length })}
          c={c}
        />
        <Line icon="chart" text={t("arrow.body", { count: a.progress.length })} c={c} />
        {arrowWarnings(a, f, t).map((w) => (
          <Line key={w} icon="warn" text={w} color={c.gold} c={c} />
        ))}
        {a.broken.length ? (
          <>
            <Line
              icon="xCircle"
              text={t("arrow.broken", { count: a.broken.length })}
              color={c.danger}
              c={c}
            />
            {a.broken.slice(0, 8).map((b) => (
              <Text key={b.index} style={{ color: c.danger, fontSize: 12 }}>
                {`• ${b.date ? t("arrow.workoutAt", { n: b.index + 1, date: b.date }) : t("arrow.workoutN", { n: b.index + 1 })}: ${b.reasons
                  .slice(0, 3)
                  .map((r) => brokenText(r, t))
                  .join("; ")}`}
              </Text>
            ))}
          </>
        ) : null}
        {a.progressSkipped.map((n) => (
          <Line
            key={n}
            icon="xCircle"
            text={t("arrow.bodySkipped", { n })}
            color={c.danger}
            c={c}
          />
        ))}
      </View>
      {head.length ? (
        <>
          <Text style={heading}>{t("arrow.first", { count: head.length })}</Text>
          {head.map(line)}
          {tail.length ? (
            <>
              <Text style={heading}>{t("arrow.last", { count: tail.length })}</Text>
              {tail.map(line)}
            </>
          ) : null}
        </>
      ) : null}
      {a.newExercises.length ? (
        <>
          <Text style={heading}>{t("arrow.newExercises")}</Text>
          <Text style={{ color: c.text, fontSize: 13 }}>
            {a.newExercises.map((e) => `${e.name} · ${categoryLabel(t, e.category)}`).join("\n")}
          </Text>
        </>
      ) : null}
      {aliased.length ? (
        <>
          <Text style={heading}>{t("arrow.mapped")}</Text>
          <Text style={{ color: c.textDim, fontSize: 13 }}>
            {aliased
              .map(([k, m]) => `${k} → ${exerciseName(t, { id: m.id ?? "", name: m.name })}`)
              .join(" · ")}
          </Text>
        </>
      ) : null}
    </>
  );
}

async function copyPrompt() {
  await setStringAsync(
    t("arrow.prompt", { muscles: muscles.filter((m) => m !== "Ausdauer").join(", ") }),
  );
  Alert.alert(t("arrow.promptCopied"));
}

/** Arrow-Import: JSON from a file or pasted, checked with a preview, then written in one go. */
export default function ArrowImport() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const [prev] = useState(() => previousArrow(store.docs()));
  const [text, setText] = useState("");
  const [checked, setChecked] = useState<string | null>(null);
  const [replace, setReplace] = useState(Boolean(prev));
  const [busy, setBusy] = useState(false);
  const analysis =
    checked === null
      ? null
      : analyzeArrow(checked, store.docs(), model.exercises, replace && prev ? prev.id : null);
  const ready = analysis?.error === null ? analysis : null;
  const count = ready
    ? ready.items.filter((w) => !w.duplicate).length +
      ready.progress.filter((p) => !p.duplicate).length
    : 0;
  const check = (value: string) => {
    setText(value);
    setChecked(value);
  };
  const pick = async () => {
    const picked = await File.pickFileAsync({ mimeTypes: ["application/json", "text/plain"] });
    if (!picked.canceled) check(await picked.result.text());
  };
  const button = (icon: "upload" | "copy" | "file", label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: c.radius,
        borderWidth: 1,
        borderColor: c.border,
      }}
    >
      <Icon name={icon} size={16} color={c.text} />
      <Text style={{ color: c.text, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <EditorHead
        title={t("arrow.title")}
        save={
          !ready
            ? t("arrow.commit")
            : !count
              ? t("arrow.nothing")
              : replace && prev
                ? t("arrow.commitReplace")
                : t("arrow.commit")
        }
        onSave={() => {
          if (!ready || !count || busy) return;
          setBusy(true);
          commit(ready, replace ? prev : null).catch((error: unknown) => {
            setBusy(false);
            Alert.alert(
              t("arrow.failed", {
                message: error instanceof Error ? error.message : String(error),
              }),
            );
          });
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      >
        <Text style={{ color: c.textDim }}>{t("arrow.intro")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {button(
            "upload",
            t("arrow.file"),
            () => void pick().catch(() => Alert.alert(t("share.impossible"))),
          )}
          {button("copy", t("arrow.copyPrompt"), () => void copyPrompt())}
          {button("file", t("arrow.example"), () => {
            setText(JSON.stringify(arrowExample, null, 2));
            setChecked(null);
          })}
        </View>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setChecked(null);
          }}
          multiline
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder='{ "source": "arrow", "version": 1, "workouts": [ … ] }'
          placeholderTextColor={c.textFaint}
          style={{
            minHeight: 180,
            maxHeight: 320,
            color: c.text,
            backgroundColor: c.surface2,
            borderRadius: c.radius,
            padding: 12,
            fontFamily: "monospace",
            fontSize: 12,
            textAlignVertical: "top",
          }}
        />
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => check(text)}
          style={{
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            justifyContent: "center",
            padding: 13,
            borderRadius: c.radius,
            backgroundColor: c.btnBg,
          }}
        >
          <Icon name="checkCircle" size={18} color={c.btnFg} />
          <Text style={{ color: c.btnFg, fontWeight: "700" }}>{t("arrow.validate")}</Text>
        </Pressable>
        {busy ? (
          <Text style={{ color: c.text, fontWeight: "700" }}>{t("arrow.starting")}</Text>
        ) : null}
        {prev && ready ? (
          <View
            style={{ ...c.card, flexDirection: "row", gap: 12, alignItems: "center", padding: 14 }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "700" }}>{t("arrow.replace")}</Text>
              <Text style={{ color: c.textDim, fontSize: 12 }}>
                {t("arrow.replaceSub", {
                  date: new Date(prev.importedAt).toLocaleDateString(language),
                  count: prev.workouts.length,
                })}
              </Text>
            </View>
            <Switch
              value={replace}
              onValueChange={setReplace}
              trackColor={{ true: c.accent, false: c.surface3 }}
              thumbColor={replace ? c.accentInk : c.surface}
            />
          </View>
        ) : null}
        {analysis?.error ? (
          <Text style={{ color: c.danger }}>{arrowErrorText(analysis.error, t)}</Text>
        ) : ready ? (
          <Preview a={ready} prev={prev} replace={replace} c={c} />
        ) : null}
      </ScrollView>
    </View>
  );
}
