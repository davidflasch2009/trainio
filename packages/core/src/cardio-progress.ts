import { kmhValid, type CardioSession } from "./analytics.ts";
import { weekStartOf } from "./dates.ts";
import type { Model } from "./model.ts";
import { previousRange, rowsIn, type Range } from "./progress.ts";
import { weeksOf } from "./volume.ts";

const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0);
const bestOf = (ss: readonly CardioSession[], of: (x: CardioSession) => number) =>
  ss.reduce<CardioSession | null>((b, x) => (of(x) > (b ? of(b) : 0) ? x : b), null);

/** Everything the cardio part of the Herz & Cardio tab shows for a range; `picked` is the
 * exercise chosen for the speed chart. */
export function cardioProgress(model: Model, range: Range, today: number, picked: string) {
  const { index } = model;
  const sessionsOf = (id: string) =>
    (index.sessions.get(id) ?? []).filter((s): s is CardioSession => s.kind === "cardio");
  const ids = [...index.sessions.keys()].filter(
    (id) => index.sessions.get(id)?.[0]?.kind === "cardio",
  );
  const prev = previousRange(range);
  const rows = rowsIn(index.rows, range);
  const rowsPrev = prev ? rowsIn(index.rows, prev) : null;
  const start = model.settings.weekStart;
  const weeks = weeksOf(range, start);
  const perWeek = (of: (r: (typeof rows)[number]) => number) =>
    weeks.map((w) => sum(rows.filter((x) => x.day >= w && x.day < w + 7).map(of)));
  const speedIds = ids
    .filter((id) => sessionsOf(id).some((x) => kmhValid(x.km, x.seconds)))
    .sort((a, b) => sessionsOf(b).length - sessionsOf(a).length);
  const speedId = speedIds.includes(picked) ? picked : (speedIds[0] ?? "");
  const byExercise = new Map<string, number>();
  for (const x of rows)
    for (const [id, v] of Object.entries(x.cardioBy))
      byExercise.set(id, (byExercise.get(id) ?? 0) + v.seconds / 60);
  const split = [...byExercise].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return {
    ids,
    weeks,
    running: weeks.indexOf(weekStartOf(today, start)),
    minutesWeekly: perWeek((r) => r.cardioSec).map((v) => Math.round(v / 60)),
    kmWeekly: perWeek((r) => r.cardioKm).map((v) => Math.round(v * 100) / 100),
    minutes: sum(rows.map((r) => r.cardioSec)) / 60,
    minutesBefore: rowsPrev ? sum(rowsPrev.map((r) => r.cardioSec)) / 60 : null,
    km: sum(rows.map((r) => r.cardioKm)),
    kmBefore: rowsPrev ? sum(rowsPrev.map((r) => r.cardioKm)) : null,
    speedIds,
    speedId,
    speed: speedId
      ? sessionsOf(speedId).filter(
          (x) => x.day >= range.from && x.day <= range.to && kmhValid(x.km, x.seconds),
        )
      : [],
    top6: split.slice(0, 6),
    rest: sum(split.slice(6).map((x) => x[1])),
    bests: ids
      .map((id) => {
        const ss = sessionsOf(id);
        return {
          id,
          n: ss.length,
          dur: bestOf(ss, (x) => x.seconds),
          far: bestOf(ss, (x) => x.km),
          fast: bestOf(
            ss.filter((x) => kmhValid(x.km, x.seconds)),
            (x) => x.kmh,
          ),
        };
      })
      .sort((a, b) => b.n - a.n),
  };
}
