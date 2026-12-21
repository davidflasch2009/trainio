import { streak } from "@trainio/core/analytics";
import { dayNumber, dayOfNumber, isoDate, weekday, weekStartOf } from "@trainio/core/dates";
import { formatter } from "@trainio/core/format";
import { weekdayLabel } from "@trainio/core/i18n";
import { statsBetween, phasesOf, startPeriod, rangeOf } from "@trainio/core/progress";
import { feature } from "@trainio/core/settings";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMinute } from "../../src/draft.ts";
import { language, t } from "../../src/i18n.ts";
import { useModel } from "../../src/store.ts";
import { Delta } from "../../src/ui.tsx";
import { usePalette, type Palette } from "../../src/theme.ts";
import { Segments } from "../../src/choices.tsx";
import { Card, Big, type ProgressProps } from "../../src/progress-ui.tsx";
import { Highlights, MoreStats } from "../../src/progress-overview.tsx";
import { Strength } from "../../src/progress-strength.tsx";
import { Volume } from "../../src/progress-volume.tsx";
import { PeriodPicker } from "../../src/progress-period.tsx";
import { Body } from "../../src/progress-body.tsx";
import { Milestones } from "../../src/milestones.tsx";
import { Muscles } from "../../src/progress-muscles.tsx";
import { Cardio } from "../../src/progress-cardio.tsx";
import { HeartSection } from "../../src/progress-heart.tsx";

const tabs = ["overview", "strength", "volume", "muscles", "cardio", "body"] as const;

const mean = (list: readonly number[]) =>
  list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
const monthName = (d: Date) => d.toLocaleDateString(language, { month: "long" });
const monthKey = (d: Date) => isoDate(d).slice(0, 7);

type Row = [label: string, now: string, before: string, delta: ReactNode];

function Compare({ head, rows, c }: { head: [string, string]; rows: Row[]; c: Palette }) {
  const cell = { width: 84, textAlign: "right" } as const;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row" }}>
        <View style={{ flex: 1 }} />
        <Text style={{ ...cell, color: c.textDim, fontSize: 12, fontWeight: "600" }}>
          {head[0]}
        </Text>
        <Text style={{ ...cell, color: c.textDim, fontSize: 12, fontWeight: "600" }}>
          {head[1]}
        </Text>
        <View style={{ width: 64 }} />
      </View>
      {rows.map(([label, now, before, delta]) => (
        <View key={label} style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={{ flex: 1, color: c.text, fontSize: 14 }}>{label}</Text>
          <Text style={{ ...cell, color: c.text, fontSize: 14, fontWeight: "700" }}>{now}</Text>
          <Text style={{ ...cell, color: c.textDim, fontSize: 14 }}>{before}</Text>
          <View style={{ width: 64, alignItems: "flex-end" }}>{delta}</View>
        </View>
      ))}
    </View>
  );
}

export default function Progress() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const model = useModel();
  const minute = useMinute();
  const { settings } = model;
  const f = formatter(language, settings.unit);
  const now = new Date(minute);
  const today = dayNumber(isoDate(now));
  const on = (k: string) => feature(model.settingsFields, k);
  const available = tabs.filter(
    (tab) => tab === "overview" || on(`f_${tab}`) || (tab === "cardio" && on("f_heart")),
  );
  const tabName = (tab: (typeof tabs)[number]) =>
    tab === "cardio" && on("f_heart")
      ? t(on("f_cardio") ? "pg.heartCardio" : "pg.heart")
      : t(`pg.${tab}`);
  const picked = useLocalSearchParams<{ tab?: string }>().tab;
  const tab = available.find((k) => k === picked) ?? "overview";
  const phases = phasesOf(model.settingsFields);
  const [choice, choose] = useState("");
  const period = choice || startPeriod(model.settingsFields, phases);
  const [custom, setCustom] = useState({ from: dayOfNumber(today - 60), to: dayOfNumber(today) });
  const range = rangeOf(period, custom, phases, model.index.rows, today);
  const props = { model, today, range, f, c };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 12, padding: 16, paddingTop: insets.top + 16 }}
    >
      <Text style={{ color: c.text, fontSize: 28, fontWeight: "700" }}>{t("pg.title")}</Text>
      <Segments
        options={available.map((v) => [v, tabName(v)] as const)}
        value={tab}
        onChange={(next) => router.setParams({ tab: next })}
      />
      <PeriodPicker
        {...{ phases, period, custom, today }}
        onChange={choose}
        onCustom={(bounds) => {
          setCustom(bounds);
          choose("custom");
        }}
      />
      {tab === "overview" ? (
        <Overview {...props} now={now} />
      ) : (
        <>
          {tab === "body" ? (
            <Body {...props} />
          ) : tab === "cardio" ? (
            <>
              {on("f_heart") ? <HeartSection {...props} /> : null}
              {on("f_heart") && on("f_cardio") ? (
                <Text style={{ color: c.text, fontSize: 20, fontWeight: "700", marginTop: 8 }}>
                  {t("pg.cardio")}
                </Text>
              ) : null}
              {on("f_cardio") ? <Cardio {...props} /> : null}
            </>
          ) : !model.index.rows.length ? (
            <Card title={t("pg.emptyTitle")} c={c}>
              <Text style={{ color: c.textDim }}>{t("pg.emptyText")}</Text>
            </Card>
          ) : tab === "strength" ? (
            <Strength {...props} />
          ) : tab === "volume" ? (
            <Volume {...props} />
          ) : (
            <Muscles {...props} />
          )}
        </>
      )}
    </ScrollView>
  );
}

function Overview({ now, ...props }: ProgressProps & { now: Date }) {
  const { model, c, today, f } = props;
  const { index, settings } = model;
  const on = (k: string) => feature(model.settingsFields, k);
  const run = streak(index.rows, today, settings.weekStart);
  const week = weekStartOf(today, settings.weekStart);
  const end = index.rows.some((r) => r.day === today) ? today : today - 1;
  const wkNow = statsBetween(index, week, end);
  const wkPrev = statsBetween(index, week - 7, week - 7 + (end - week));
  const ms = dayNumber(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const pms = dayNumber(isoDate(pm));
  const moNow = statsBetween(index, ms, end);
  const moPrev = statsBetween(index, pms, Math.min(ms - 1, pms + (end - ms)));
  const bwAvg = (a: number, b: number) => {
    const v = model.bodyWeights.filter((p) => p.day >= a && p.day <= b);
    return v.length ? mean(v.map((p) => p.kg)) : null;
  };
  const bwNow = bwAvg(ms, today);
  const bwPrev = bwAvg(pms, ms - 1);
  const plus = (d: number) => `${d > 0 ? "+" : ""}${f.number(d, 0)}`;
  const compare = (a: typeof wkNow, b: typeof wkNow): Row[] => [
    [
      t("pg.workouts"),
      f.number(a.workouts, 0),
      f.number(b.workouts, 0),
      <Delta key="d" current={a.workouts} previous={b.workouts} f={f} c={c} text={plus} />,
    ],
    [
      t("pg.sets"),
      f.number(a.sets, 0),
      f.number(b.sets, 0),
      <Delta key="d" current={a.sets} previous={b.sets} f={f} c={c} />,
    ],
    [
      t("pg.volume"),
      f.volume(a.volume),
      f.volume(b.volume),
      <Delta key="d" current={a.volume} previous={b.volume} f={f} c={c} />,
    ],
    [
      t("pg.prs"),
      f.number(a.prs, 0),
      f.number(b.prs, 0),
      <Delta key="d" current={a.prs} previous={b.prs} f={f} c={c} text={plus} />,
    ],
  ];
  const weeks12 = Array.from({ length: 12 }, (_, i) => week - (11 - i) * 7);
  const counts = weeks12.map((w) => index.rows.filter((r) => r.day >= w && r.day < w + 7).length);
  const maxW = Math.max(1, ...counts);
  const trainingDays = (key: string) =>
    new Set(index.rows.filter((r) => r.date.startsWith(key) && !r.cardioOnly).map((r) => r.date))
      .size;
  const curMonth = trainingDays(monthKey(now));
  const avg6 = mean(
    Array.from({ length: 6 }, (_, i) =>
      trainingDays(monthKey(new Date(now.getFullYear(), now.getMonth() - 1 - i, 1))),
    ),
  );
  const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthFrac = Math.max(0, end - ms + 1) / monthDays;
  const expected = avg6 * monthFrac;
  const wkFull = statsBetween(index, week - 7, week - 1);
  const moFull = statsBetween(index, pms, ms - 1);
  return (
    <>
      {index.rows.length ? (
        <>
          <Card title={t("pg.streak")} info={t("pg.streakInfo")} c={c}>
            <Big value={run.current} small={t("pg.weeksInRow", { count: run.current })} c={c} />
            <Text style={{ color: c.textDim, fontSize: 13 }}>
              {t("pg.longest", { count: run.best })}
            </Text>
          </Card>
          <Card title={t("pg.workoutsTotal")} info={t("pg.workoutsInfo")} c={c}>
            <Big
              value={index.rows.length}
              small={t("pg.perWeek", { n: f.number(mean(counts.slice(0, 11)), 1) })}
              c={c}
            />
            <View
              accessibilityLabel={t("pg.minibarsAria")}
              style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, height: 44 }}
            >
              {counts.map((n, i) => (
                <View
                  key={weeks12[i]}
                  style={{
                    flex: 1,
                    height: `${Math.max(4, (n / maxW) * 100)}%`,
                    borderRadius: 3,
                    backgroundColor: n ? c.accent : c.surface3,
                    opacity: i === 11 ? 0.55 : 1,
                  }}
                />
              ))}
            </View>
          </Card>
          <Card
            title={t("pg.weekCompare")}
            info={t("pg.weekInfo", {
              day: end < week ? "" : ` (${weekdayLabel(t, weekday(end))})`,
              workouts: t("pg.nWorkouts", { count: wkFull.workouts }),
              volume: f.volume(wkFull.volume),
            })}
            c={c}
          >
            <Compare
              head={[t("pg.thisWeek"), t("pg.lastWeek")]}
              rows={compare(wkNow, wkPrev)}
              c={c}
            />
          </Card>
          <Card
            title={t("pg.daysIn", { month: monthName(now) })}
            info={t("pg.daysInfo", {
              expected: f.number(expected, 1),
              projection: f.number(monthFrac ? curMonth / monthFrac : 0, 0),
            })}
            c={c}
          >
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Big value={curMonth} small={t("pg.perMonth", { n: f.number(avg6, 1) })} c={c} />
              {now.getDate() >= 3 ? (
                <Delta current={curMonth} previous={expected} f={f} c={c} />
              ) : null}
            </View>
          </Card>
          <Card
            title={t("pg.monthReview")}
            info={t("pg.monthInfo", {
              month: monthName(pm),
              workouts: t("pg.nWorkouts", { count: moFull.workouts }),
              volume: f.volume(moFull.volume),
            })}
            c={c}
          >
            <Compare
              head={[monthName(now), monthName(pm)]}
              c={c}
              rows={[
                ...compare(moNow, moPrev),
                ...(bwNow || bwPrev
                  ? [
                      [
                        t("pg.avgWeight"),
                        bwNow ? f.weight(bwNow) : "–",
                        bwPrev ? f.weight(bwPrev) : "–",
                        bwNow && bwPrev ? (
                          <Delta
                            key="d"
                            current={bwNow}
                            previous={bwPrev}
                            f={f}
                            c={c}
                            text={(d) => `${d > 0 ? "+" : ""}${f.weight(d)}`}
                            neutral
                          />
                        ) : (
                          ""
                        ),
                      ] satisfies Row,
                    ]
                  : []),
              ]}
            />
          </Card>
          <Highlights {...props} />
          {on("f_moreStats") ? <MoreStats {...props} /> : null}
        </>
      ) : (
        <Card title={t("pg.emptyTitle")} c={c}>
          <Text style={{ color: c.textDim }}>{t("pg.emptyText")}</Text>
        </Card>
      )}
      {on("f_badges") ? <Milestones model={model} f={f} today={today} c={c} /> : null}
    </>
  );
}
