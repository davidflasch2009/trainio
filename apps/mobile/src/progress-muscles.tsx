import { bodyMap } from "@trainio/core/body-map";
import { isoWeek } from "@trainio/core/dates";
import { muscles, type Muscle } from "@trainio/core/exercises";
import { mix } from "@trainio/core/look";
import type { Model } from "@trainio/core/model";
import { muscleProgress, regionDetail, trainedMuscles } from "@trainio/core/muscle-progress";
import { groupOf, regionKeys, volumeBand, type Region } from "@trainio/core/muscles";
import { router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import Svg, { ClipPath, Defs, G, Path, Rect, Text as Label } from "react-native-svg";
import { BarChart, LineChart, RankedBars } from "./charts.tsx";
import { Picker } from "./choices.tsx";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { Big, Card, type ProgressProps } from "./progress-ui.tsx";
import type { Palette } from "./theme.ts";

type Colors = { fig: string; line: string; off: string; hi: string; accent: string };
const isRegion = (k: string): k is Region => regionKeys.some((r) => r === k);
const bands = [
  { value: 4, label: t("mu.band.effective") },
  { value: 10, label: t("mu.band.high") },
  { value: 20, label: t("mu.band.veryHigh") },
];

/** The figure's colours as the PWA mixes them from the palette. */
const colorsOf = (c: Palette): Colors =>
  c.scheme === "dark"
    ? {
        fig: mix(c.surface, c.text, 0.09),
        line: mix(c.bg, "#000000", 0.55),
        off: mix(c.surface, c.text, 0.17),
        hi: "#ffffff",
        accent: c.accent,
      }
    : {
        fig: mix(c.surface, c.text, 0.13),
        line: mix(c.surface, c.text, 0.55),
        off: mix(c.surface, c.text, 0.06),
        hi: "#000000",
        accent: c.accent,
      };

/** Grey at 0, a soft accent below 4, up to the full accent at 10, glowing from 10 to 20. */
const regionColor = (pw: number, k: Colors) => {
  if (!(pw > 0)) return k.off;
  if (pw < 10)
    return mix(
      k.off,
      k.accent,
      Math.round(pw < 4 ? 20 + (30 * pw) / 4 : 50 + (50 * (pw - 4)) / 6) / 100,
    );
  return mix(k.accent, k.hi, Math.round(Math.min(1, Math.max(0, (pw - 10) / 10)) * 65) / 100);
};

/** Sub-regions inside the atlas outlines (left half), as on the web. */
const sections: Record<
  "front" | "back",
  Partial<Record<Region, Partial<Record<Region, string>>>>
> = {
  front: {
    brust_m: {
      brust_o: "M230 290H380V348Q310 334 248 371Z",
      brust_u: "M240 412Q299 426 371 398V451H240Z",
    },
    delt_v: { delt_s: "M180 294H242Q213 335 211 403H180Z" },
  },
  back: {
    trap_m: {
      trap_o: "M980 275H1090V348Q1040 324 980 324Z",
      trap_u: "M975 357Q1020 375 1090 400V487H975Z",
    },
    rotatoren: { rhomboiden: "M1004 304H1050V416H1032Q1021 362 1004 343Z" },
  },
};

function BodySvg({
  view,
  value,
  selected,
  onTap,
  k,
  c,
}: {
  view: "front" | "back";
  value: (r: Region) => number;
  selected: Region | null;
  onTap: (r: Region) => void;
  k: Colors;
  c: Palette;
}) {
  const v = bodyMap[view];
  const front = view === "front";
  const axis = front ? 364 : 1084;
  const muscle = (r: Region, d: string, key: string, clip?: string) => (
    <Path
      key={key}
      d={d}
      fill={regionColor(value(r), k)}
      stroke={selected === r ? c.text : k.line}
      strokeWidth={selected === r ? 2 : 1.1}
      strokeLinejoin="round"
      {...(clip ? { clipPath: clip } : {})}
      onPress={() => onTap(r)}
    />
  );
  const half = (side: string) =>
    Object.entries<readonly string[]>(v.paired).flatMap(([r, paths]) =>
      paths.map((d, i) => {
        const key = `${side}-${r}-${i}`;
        if (r === "neutral" || !isRegion(r)) return <Path key={key} d={d} fill={k.fig} />;
        const parts = Object.keys(sections[view][r] ?? {}).flatMap((part) =>
          isRegion(part) ? [muscle(part, d, `${key}-${part}`, `url(#${view}-cut-${part})`)] : [],
        );
        return [muscle(r, d, key), ...parts];
      }),
    );
  const cuts = Object.values(sections[view]).flatMap((parts) =>
    Object.entries(parts).map(([part, mask]) => (
      <ClipPath key={part} id={`${view}-cut-${part}`}>
        <Path d={mask} />
      </ClipPath>
    )),
  );
  return (
    <Svg
      viewBox={`${axis - 340} 75 680 1340`}
      style={{ flex: 1, aspectRatio: 680 / 1340, maxWidth: 260 }}
      accessibilityLabel={t(front ? "mu.mapFront" : "mu.mapBack")}
    >
      <Defs>{cuts}</Defs>
      <Path d={v.outline} fill={k.fig} stroke={k.line} strokeWidth={1.4} strokeLinejoin="round" />
      {v.common.map((d) => (
        <Path key={d} d={d} fill={k.fig} />
      ))}
      {half("l")}
      <G transform={`translate(${2 * axis} 0) scale(-1 1)`}>{half("r")}</G>
      <Label
        x={axis}
        y={1400}
        fill={c.textFaint}
        fontSize={36}
        fontWeight="700"
        textAnchor="middle"
      >
        {t(front ? "mu.front" : "mu.back")}
      </Label>
    </Svg>
  );
}

function RegionSheet({
  region,
  model,
  rows,
  f,
  c,
  onClose,
}: Pick<ProgressProps, "model" | "f" | "c"> & {
  region: Region;
  rows: Parameters<typeof regionDetail>[1];
  onClose: () => void;
}) {
  const { sets, done, main, library } = regionDetail(model, rows, region);
  const group = muscles.find((m) => m === groupOf.get(region));
  const open = (id: string) => {
    onClose();
    router.push({ pathname: "/exercise/[id]", params: { id } });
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
          maxHeight: "70%",
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
        }}
        contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 10 }}
      >
        <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>
          {t(`region.${region}`)}
        </Text>
        <Text style={{ color: c.textDim }}>
          {`${t("mu.group")} `}
          <Text style={{ fontWeight: "700" }}>{group ? t(`muscle.${group}`) : ""}</Text>
        </Text>
        <Big value={f.number(sets, 1)} small={t("mu.setsThisWeek")} c={c} />
        <Text style={{ color: c.text, fontWeight: "700", marginTop: 6 }}>
          {t("mu.exercisesThisWeek")}
        </Text>
        {done.length ? (
          done.map(([id, n]) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              onPress={() => open(id)}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: "600" }}>
                  {model.exerciseById.get(id)?.name ?? ""}
                </Text>
                <Text style={{ color: c.textDim, fontSize: 12 }}>
                  {t(main(id) ? "mu.main" : "mu.helper")}
                </Text>
              </View>
              <Text style={{ color: c.textDim }}>{t("mu.nSets", { n: f.number(n, 1) })}</Text>
              <Icon name="chevR" size={18} color={c.textFaint} />
            </Pressable>
          ))
        ) : (
          <Text style={{ color: c.textDim }}>{t("mu.noneInRange")}</Text>
        )}
        {library.length ? (
          <>
            <Text style={{ color: c.text, fontWeight: "700", marginTop: 6 }}>
              {t("mu.forThisMuscle")}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {library.map((e) => (
                <Pressable
                  key={e.id}
                  accessibilityRole="button"
                  onPress={() => open(e.id)}
                  style={{
                    backgroundColor: c.surface2,
                    borderRadius: 999,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  <Text style={{ color: c.text }}>{e.name}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </Modal>
  );
}

/** Direct sets per week as a full bar, assisting sets as a faint one behind it. */
function GroupBars({
  p,
  f,
  c,
}: {
  p: ReturnType<typeof muscleProgress>;
  f: ProgressProps["f"];
  c: Palette;
}) {
  const limit = Math.max(24, ...trainedMuscles.map((m) => p.pwD(m) + p.pwH(m)));
  return (
    <View style={{ gap: 8 }}>
      {trainedMuscles.map((m) => {
        const color = p.perWeek(m) < 4 ? c.textFaint : c.accent;
        return (
          <View key={m} style={{ gap: 3 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ color: c.text, flexShrink: 1 }}>{t(`muscle.${m}`)}</Text>
              <Text style={{ color: c.textDim, fontSize: 12 }}>
                {t("mu.countsAs", {
                  n: f.number(p.perWeek(m), 1),
                  band: t(`mu.band.${volumeBand(p.perWeek(m))}`),
                })}
              </Text>
            </View>
            <Svg width="100%" height={6}>
              <Rect width={`${(100 * p.pwD(m)) / limit}%`} height={6} fill={color} />
              <Rect
                x={`${(100 * p.pwD(m)) / limit}%`}
                width={`${(100 * p.pwH(m)) / limit}%`}
                height={6}
                fill={color}
                opacity={0.3}
              />
              {bands.map((b) => (
                <Rect
                  key={b.value}
                  x={`${(100 * b.value) / limit}%`}
                  width={1}
                  height={6}
                  fill={c.textDim}
                />
              ))}
            </Svg>
          </View>
        );
      })}
    </View>
  );
}

function Ratio({
  title,
  info,
  value,
  small,
  lo,
  hi,
  weekly,
  label,
  weeks,
  f,
  c,
}: {
  title: string;
  info: string;
  value: number | null;
  small: string;
  lo: number;
  hi: number;
  weekly: readonly (number | null)[];
  label: string;
  weeks: readonly number[];
  f: ProgressProps["f"];
  c: Palette;
}) {
  const points = weekly.flatMap((y, i) => (y === null ? [] : [{ x: weeks[i] ?? 0, y }]));
  const off = value !== null && (value < lo || value > hi);
  return (
    <Card title={title} info={info} c={c}>
      <Big value={value === null ? "–" : f.number(value, 2)} small={small} c={c} />
      {value === null ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name={off ? "warn" : "check"} size={16} color={off ? c.danger : c.accentText} />
          <Text style={{ color: off ? c.danger : c.accentText, fontWeight: "600" }}>
            {t(off ? "mu.imbalance" : "mu.balanced")}
          </Text>
        </View>
      )}
      {points.length ? (
        <LineChart
          series={[{ label, points, dots: true }]}
          guides={[{ value: lo }, { value: hi }]}
        />
      ) : null}
    </Card>
  );
}

/** Muskeln: this week's body map, sets per muscle, balance, neglected muscles and variety. */
export function Muscles({ model, f, today, range, c }: ProgressProps & { model: Model }) {
  const [selected, setSelected] = useState<Region | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [sel, setSel] = useState<Muscle>("Brust");
  const p = muscleProgress(model, range, today);
  const k = colorsOf(c);
  const labels = p.weeks.map((w) => t("pg.cw", { n: isoWeek(w).week }));
  const total = p.top7.reduce((s, x) => s + x[1], 0) + p.rest;
  const share = (n: number) => (total ? (n / total) * 100 : 0);
  const shares = [
    ...p.top7.map(([m, n]) => ({ id: m, label: t(`muscle.${m}`), value: share(n) })),
    ...(p.rest ? [{ id: "other", label: t("pg.other"), value: share(p.rest) }] : []),
  ];
  const d = p.primaryWeekly(sel);
  const h = p.secondaryWeekly(sel);
  return (
    <>
      <Card title={t("mu.heatmap")} info={t("mu.heatmapInfo")} c={c}>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          {(["front", "back"] as const).map((view) => (
            <BodySvg
              key={view}
              view={view}
              value={p.regionSets}
              selected={selected}
              onTap={setSelected}
              k={k}
              c={c}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: listOpen }}
          onPress={() => setListOpen(!listOpen)}
          style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}
        >
          <Text style={{ color: c.text, fontWeight: "600", flex: 1 }}>{t("mu.allMuscles")}</Text>
          <Icon name={listOpen ? "chevU" : "chevD"} size={18} color={c.textDim} />
        </Pressable>
        {listOpen
          ? p.regionList.map((r) => (
              <Pressable
                key={r}
                accessibilityRole="button"
                onPress={() => setSelected(r)}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 }}
              >
                <View
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    backgroundColor: regionColor(p.regionSets(r), k),
                  }}
                />
                <Text style={{ color: c.text, flex: 1 }}>{t(`region.${r}`)}</Text>
                <Text style={{ color: c.text, fontWeight: "700" }}>
                  {f.number(p.regionSets(r), 1)}
                </Text>
              </Pressable>
            ))
          : null}
      </Card>
      {selected ? (
        <RegionSheet
          region={selected}
          model={model}
          rows={p.weekRows}
          f={f}
          c={c}
          onClose={() => setSelected(null)}
        />
      ) : null}
      <Card title={t("mu.perGroup")} info={t("mu.perGroupInfo")} c={c}>
        <GroupBars p={p} f={f} c={c} />
      </Card>
      <Card title={t("mu.distribution")} info={t("mu.distributionInfo")} c={c}>
        <RankedBars items={shares} format={(v) => `${f.number(v, 0)} %`} />
      </Card>
      <Ratio
        title={t("mu.pushPull")}
        info={t("mu.pushPullInfo")}
        value={p.pushPull}
        small={t("mu.pushPullSmall", { pull: p.pull, push: p.push })}
        lo={0.8}
        hi={1.2}
        weekly={p.pushPullWeekly}
        label={t("mu.pullPush")}
        weeks={p.weeks}
        f={f}
        c={c}
      />
      <Ratio
        title={t("mu.legsUpper")}
        info={t("mu.legsUpperInfo")}
        value={p.legsUpper}
        small={t("mu.legsUpperSmall", { legs: p.legs, upper: p.push + p.pull })}
        lo={0.4}
        hi={0.8}
        weekly={p.legsUpperWeekly}
        label={t("mu.legsPerUpper")}
        weeks={p.weeks}
        f={f}
        c={c}
      />
      <Card title={t("mu.neglected")} info={t("mu.neglectedInfo")} c={c}>
        {p.neglected.length ? (
          p.neglected.map((m) => (
            <View key={m} style={{ flexDirection: "row", gap: 10, paddingVertical: 4 }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  marginTop: 5,
                  backgroundColor: c.danger,
                }}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.text }}>
                  <Text style={{ fontWeight: "700" }}>{t(`muscle.${m}`)}</Text>
                  <Text style={{ color: c.textDim }}>
                    {` ${f.number(p.perWeek(m), 1)}/W${p.helped(m) ? ` (${t("mu.directN", { n: f.number(p.pwD(m), 1) })})` : ""}`}
                  </Text>
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  {p.suggest(m).map((e) => (
                    <Pressable
                      key={e.id}
                      accessibilityRole="link"
                      onPress={() =>
                        router.push({ pathname: "/exercise/[id]", params: { id: e.id } })
                      }
                      style={{ minHeight: 32, justifyContent: "center" }}
                    >
                      <Text style={{ color: c.accentText, fontSize: 13 }}>{e.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
          ))
        ) : (
          <Text style={{ color: c.textDim }}>{t("mu.noneNeglected")}</Text>
        )}
      </Card>
      <Card title={t("mu.progress")} info={t("mu.progressInfo")} c={c}>
        <Picker
          value={sel}
          options={trainedMuscles.map((m) => [m, t(`muscle.${m}`)] as const)}
          onChange={setSel}
          title={t("st.muscle")}
        />
        {d.some(Boolean) || h.some(Boolean) ? (
          <BarChart
            labels={labels}
            running={p.running}
            guides={bands}
            bars={[
              { label: t("vo.direct"), values: d },
              { label: t("vo.assisting"), values: h },
            ]}
          />
        ) : null}
      </Card>
      {p.topMuscles.length ? (
        <Card title={t("mu.overTime")} info={t("mu.overTimeInfo")} c={c}>
          <BarChart
            labels={labels}
            running={p.running}
            bars={[
              ...p.topMuscles.map((m) => ({ label: t(`muscle.${m}`), values: p.primaryWeekly(m) })),
              ...(trainedMuscles.length > p.topMuscles.length
                ? [{ label: t("pg.other"), values: p.otherWeekly }]
                : []),
            ]}
          />
        </Card>
      ) : null}
      <Card title={t("mu.variety")} info={t("mu.varietyInfo")} c={c}>
        <Big value={p.exercisesUsed} small={t("mu.varietySmall")} c={c} />
        <RankedBars
          items={p.variety
            .filter((x) => x[1] > 0)
            .toSorted((a, b) => b[1] - a[1])
            .map(([m, n]) => ({ id: m, label: t(`muscle.${m}`), value: n }))}
          format={(v) => t("mu.nExercises", { n: v })}
        />
      </Card>
    </>
  );
}
