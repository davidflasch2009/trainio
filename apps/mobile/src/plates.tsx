import { entryName } from "@trainio/core/i18n";
import { contextOf } from "@trainio/core/save";
import { plateWeight, setValue, type DraftEntry } from "@trainio/core/draft";
import { formatter } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { plateColor, platesFor } from "@trainio/core/plates";
import { newId } from "@trainio/core/store";
import { fromUnit, parseNumber, toUnit } from "@trainio/core/units";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useDraft, workoutDraft } from "./draft.ts";
import { language, t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { usePalette, type Palette } from "./theme.ts";

export type PlateAt = { entry: number; set: number };

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;
const sourceLabel = { last: "pl.fromLast", goal: "pl.fromGoal", prev: "pl.fromPrev" } as const;

function setLabel(en: DraftEntry, si: number, drop = true) {
  const s = en.sets[si];
  if (!s || s.warmup) return t("pl.warmup");
  const n = en.sets.slice(0, si + 1).filter((x) => !x.warmup).length;
  return t(drop && s.kind === "drop" ? "pl.setDrop" : "pl.set", { n });
}

/** The weight a set's field shows, in the user's unit, and where it comes from. */
function loaded(model: Model, at: PlateAt) {
  const draft = workoutDraft.get();
  if (!draft) return null;
  const w = plateWeight(draft, contextOf(model, Date.now(), newId), at.entry, at.set);
  return w.kg === null
    ? { total: null, from: w.from }
    : { total: round(toUnit(w.kg, model.settings.unit), 2), from: w.from };
}

function Step({
  icon,
  label,
  onPress,
  c,
}: {
  icon: "minus" | "plus" | "chevL" | "chevR";
  label: string;
  onPress: () => void;
  c: Palette;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.surface2,
      }}
    >
      <Icon name={icon} size={22} color={c.text} />
    </Pressable>
  );
}

/** The plate calculator; with `at` it works on that set of the running workout. */
export function PlateSheet({
  model,
  kg,
  at: start,
  onClose,
}: {
  model: Model;
  kg: number | null;
  at: PlateAt | null;
  onClose: () => void;
}) {
  const c = usePalette();
  const { settings } = model;
  const unit = settings.unit;
  const f = formatter(language, unit);
  const draft = useDraft();
  const [at, setAt] = useState(start);
  const [state, setState] = useState(() => {
    const first = at ? loaded(model, at) : null;
    const total = first?.total ?? (kg ? round(toUnit(kg, unit), 2) : unit === "lb" ? 135 : 60);
    return {
      total,
      bar: round(toUnit(settings.barKg, unit), 1),
      from: first?.from ?? null,
      fromTotal: first?.total ?? null,
    };
  });
  const [typing, setTyping] = useState<string | null>(null);
  const { total, bar } = state;
  const plates = [...(unit === "lb" ? settings.platesLb : settings.platesKg)].sort((a, b) => b - a);
  const { out, rest } = platesFor(total, bar, plates);
  const biggest = Math.max(...plates, 1);
  const counts = new Map<number, number>();
  for (const p of out) counts.set(p, (counts.get(p) ?? 0) + 1);
  const en = at ? draft?.entries[at.entry] : undefined;
  const set = at && en ? en.sets[at.set] : undefined;
  const bars = [...new Set([...(unit === "lb" ? [45, 35, 25] : [20, 15, 10]), bar])]
    .filter((v) => v > 0)
    .toSorted((a, b) => b - a);
  const goTo = (d: 1 | -1) => {
    if (!at || !en) return;
    const next = { entry: at.entry, set: Math.min(en.sets.length - 1, Math.max(0, at.set + d)) };
    const w = loaded(model, next);
    setAt(next);
    setState((s) => ({
      ...s,
      total: w?.total ?? s.total,
      from: w?.from ?? null,
      fromTotal: w?.total ?? null,
    }));
  };
  const step = (d: number) =>
    setState((s) => ({
      ...s,
      total: Math.max(0, round(s.total + d * settings.weightSteps * 2, 2)),
    }));
  const apply = () => {
    const live = workoutDraft.get();
    if (!live || !at) return;
    workoutDraft.set(setValue(live, at.entry, at.set, "weightKg", round(fromUnit(total, unit), 3)));
    setState((s) => ({ ...s, from: null }));
  };
  const from =
    state.from &&
    state.from !== "set" &&
    state.fromTotal !== null &&
    Math.abs(total - state.fromTotal) < 1e-6
      ? state.from
      : null;
  const label = en && at ? setLabel(en, at.set, false) : "";
  const chip = (on: boolean) =>
    ({
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: on ? c.accent : c.border,
      backgroundColor: on ? c.accent : "transparent",
    }) as const;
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
        contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{t("pl.title")}</Text>
        {en && at && set ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {at.set > 0 ? (
              <Step icon="chevL" label={t("pl.prevSet")} onPress={() => goTo(-1)} c={c} />
            ) : (
              <View style={{ width: 48 }} />
            )}
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text numberOfLines={1} style={{ color: c.text, fontWeight: "700" }}>
                {entryName(t, en)}
              </Text>
              <Text style={{ color: c.textDim, fontSize: 12 }}>
                {`${t("pl.of", { label: setLabel(en, at.set), count: en.sets.length })}${set.done ? ` · ${t("pl.doneTag")}` : ""}${from ? ` · ${t(sourceLabel[from])}` : ""}`}
              </Text>
            </View>
            {at.set < en.sets.length - 1 ? (
              <Step icon="chevR" label={t("pl.nextSet")} onPress={() => goTo(1)} c={c} />
            ) : (
              <View style={{ width: 48 }} />
            )}
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Step icon="minus" label={t("pl.less")} onPress={() => step(-1)} c={c} />
          <View style={{ flex: 1, alignItems: "center" }}>
            <TextInput
              value={typing ?? f.number(total, 2)}
              keyboardType="decimal-pad"
              accessibilityLabel={t("pl.target")}
              onFocus={() => setTyping(f.number(total, 2))}
              onChangeText={setTyping}
              onEndEditing={(e) => {
                const v = parseNumber(e.nativeEvent.text) ?? 0;
                setState((s) => ({ ...s, total: Math.max(0, v) }));
                setTyping(null);
              }}
              style={{
                color: c.text,
                fontSize: 34,
                fontWeight: "800",
                textAlign: "center",
                minWidth: 120,
              }}
            />
            <Text style={{ color: c.textDim, fontSize: 12 }}>{t("pl.total", { unit })}</Text>
          </View>
          <Step icon="plus" label={t("pl.more")} onPress={() => step(1)} c={c} />
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            height: 140,
          }}
        >
          <View style={{ width: 10, height: 26, backgroundColor: c.textFaint, borderRadius: 2 }} />
          <View style={{ width: 22, height: 12, backgroundColor: c.textFaint }} />
          {out.map((p, i) => (
            <View
              // Plates repeat; their position is their identity.
              // oxlint-disable-next-line react/no-array-index-key
              key={i}
              style={{
                height: 46 + (p / biggest) * 84,
                width: p >= 10 ? 18 : 13,
                marginHorizontal: 1,
                borderRadius: 3,
                backgroundColor: plateColor(p),
              }}
            />
          ))}
          <View style={{ width: 26, height: 12, backgroundColor: c.textFaint, opacity: 0.6 }} />
        </View>
        <View style={{ alignItems: "center", gap: 8 }}>
          {total < bar ? (
            <Text style={{ color: c.danger }}>{t("pl.lighter")}</Text>
          ) : out.length ? (
            <>
              <Text style={{ color: c.textDim, fontSize: 13 }}>{t("pl.perSide")}</Text>
              <View
                style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}
              >
                {[...counts].map(([p, n]) => (
                  <View key={p} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        backgroundColor: plateColor(p),
                      }}
                    />
                    <Text style={{ color: c.text }}>
                      <Text style={{ fontWeight: "700" }}>{`${n}×`}</Text>
                      {` ${f.number(p, 2)}`}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Text style={{ color: c.textDim }}>{t("pl.barOnly")}</Text>
          )}
          {rest > 0.001 ? (
            <Text style={{ color: c.danger, fontSize: 13 }}>
              {`${t("pl.inexact")} `}
              <Text
                style={{ fontWeight: "700" }}
              >{`${f.number(round(total - rest, 2), 2)} ${unit}`}</Text>
            </Text>
          ) : null}
        </View>
        {set ? (
          set.weightKg !== null && Math.abs(toUnit(set.weightKg, unit) - total) < 1e-6 ? (
            <Text style={{ color: c.textDim, fontSize: 12, textAlign: "center" }}>
              {t("pl.entered", { label, weight: f.number(total, 2), unit })}
            </Text>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={apply}
              style={{
                alignItems: "center",
                padding: 14,
                borderRadius: c.radius,
                ...c.btn,
              }}
            >
              <Text style={{ color: c.btnFg, fontWeight: "700" }}>
                {t("pl.apply", { weight: f.number(total, 2), unit, label })}
              </Text>
            </Pressable>
          )
        ) : null}
        <Text style={{ color: c.text, fontWeight: "700" }}>{t("pl.bar")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {[...bars, 0].map((v) => (
            <Pressable
              key={v}
              accessibilityRole="button"
              accessibilityState={{ selected: bar === v }}
              onPress={() => setState((s) => ({ ...s, bar: v }))}
              style={chip(bar === v)}
            >
              <Text style={{ color: bar === v ? c.accentInk : c.text }}>
                {v ? `${f.number(v, 1)} ${unit}` : t("pl.none")}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </Modal>
  );
}
