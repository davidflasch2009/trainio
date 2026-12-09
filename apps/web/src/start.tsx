import { streak, weekVolume, workoutScore } from "@trainio/core/analytics";
import { weekStartOf } from "@trainio/core/dates";
import type { Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { nextPlanDay } from "@trainio/core/templates";
import { Icon, icons, ScoreRing, t } from "./ui.tsx";

const weekdayKeys = [
  "weekday.0",
  "weekday.1",
  "weekday.2",
  "weekday.3",
  "weekday.4",
  "weekday.5",
  "weekday.6",
] as const;

export function Start({
  model,
  today,
  todayIso,
  f,
}: {
  model: Model;
  today: number;
  todayIso: string;
  f: Format;
}) {
  const { index, settings } = model;
  const week = weekStartOf(today, settings.weekStart);
  const run = streak(index.rows, today, settings.weekStart);
  const { volume, before } = weekVolume(index.rows, today, settings.weekStart);
  const trainedToday = index.rows.some((r) => r.day === today);
  const next = model.activePlan
    ? nextPlanDay(model.activePlan, model.templateById, today, trainedToday)
    : null;
  const recent = index.rows.slice(-3).reverse();
  const nextWhen = next
    ? next.inDays === 0
      ? t("start.today")
      : next.inDays === 1
        ? t("start.tomorrow")
        : t(weekdayKeys[next.dow] ?? "weekday.0")
    : t("start.next");

  return (
    <div className="mx-auto max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-32">
      <p className="text-dim">
        {f.day(todayIso, { weekday: "long", day: "numeric", month: "long" })}
      </p>
      <h1 className="mt-1 font-display text-hero font-semibold tracking-[-0.01em]">
        {settings.displayName ? t("start.hello", { name: settings.displayName }) : t("app.name")}
      </h1>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-(--radius-card) bg-surface p-4">
          <h2 className="text-caption text-dim">{t("start.streak")}</h2>
          <p className="mt-1 font-display text-number font-semibold">
            {t("start.weeks", { count: run.current })}
          </p>
          <div
            className="mt-2 flex gap-1.5"
            aria-label={t("start.thisWeek", { count: run.thisWeek })}
          >
            {Array.from({ length: 7 }, (_, i) => (
              <span
                key={i}
                className={`size-2.5 rounded-full ${run.days.has(week + i) ? "bg-accent" : "bg-raised"} ${week + i === today ? "outline-1 outline-offset-1 outline-dim" : ""}`}
              />
            ))}
          </div>
        </div>
        <div className="rounded-(--radius-card) bg-surface p-4">
          <h2 className="text-caption text-dim">{t("start.volume")}</h2>
          <p className="mt-1 font-display text-number font-semibold">{f.volume(volume)}</p>
          <p className="text-caption text-dim">
            {t("start.lastWeekSoFar", { volume: f.volume(before) })}
          </p>
        </div>
        <div className="rounded-(--radius-card) bg-surface p-4">
          <h2 className="text-caption text-dim">{t("start.workouts")}</h2>
          <p className="mt-1 font-display text-number font-semibold">
            {f.number(index.rows.length, 0)}
          </p>
        </div>
        <div className="rounded-(--radius-card) bg-surface p-4">
          <h2 className="flex items-center gap-1 text-caption text-dim">
            <Icon d={icons.calendar} size={14} />
            {nextWhen}
          </h2>
          <p className="mt-1 truncate font-display text-title font-semibold">
            {next ? next.template.name : "–"}
          </p>
          {!next && (
            <p className="text-caption text-dim">
              {model.activePlan ? t("start.noDays") : t("start.noPlan")}
            </p>
          )}
        </div>
      </div>

      <h2 className="mt-10 mb-3 font-display text-title font-semibold">{t("start.recent")}</h2>
      {recent.length ? (
        <ul className="flex flex-col gap-2">
          {recent.map((row) => {
            const score = workoutScore(index, row.id);
            return (
              <li
                key={row.id}
                className="flex items-center gap-4 rounded-(--radius-card) bg-surface p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{row.name || t("workout.untitled")}</p>
                  <p className="text-caption text-dim">
                    {[
                      f.day(row.date, { weekday: "short", day: "numeric", month: "short" }),
                      row.durationSec ? f.duration(row.durationSec) : null,
                      row.cardioOnly ? f.duration(row.cardioSec) : f.volume(row.volume),
                      row.cardioOnly ? null : t("sets.count", { count: row.sets }),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
                {score && <ScoreRing score={score.score} />}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-(--radius-card) bg-surface p-6 text-dim">{t("start.empty")}</p>
      )}
    </div>
  );
}
