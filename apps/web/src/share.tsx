import { e1rm, workoutScore } from "@trainio/core/analytics";
import { app } from "@trainio/core/app";
import { formatClock } from "@trainio/core/dates";
import { cardioOf, kindOf } from "@trainio/core/exercises";
import { formatter, type Format } from "@trainio/core/format";
import type { Model } from "@trainio/core/model";
import { cardioTotals } from "@trainio/core/records";
import { feature } from "@trainio/core/settings";
import { toUnit } from "@trainio/core/units";
import {
  strengthReps,
  volumeReps,
  type Workout,
  type WorkoutEntry,
  type WorkoutSet,
} from "@trainio/core/workouts";
import { useEffect, useState } from "react";
import { nf } from "./charts.tsx";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon, iconPaths } from "./icons.tsx";
import { toast } from "./toast.tsx";
import { language, t } from "./ui.tsx";
import { cardioText } from "./workout-actions.tsx";
import { drawSky } from "./sky.tsx";

const repsText = (s: WorkoutSet) => (s.repsR !== undefined ? `${s.reps}/${s.repsR}` : `${s.reps}`);
const secText = (s: WorkoutSet) =>
  s.durationSecR !== undefined
    ? `${formatClock(s.durationSec ?? 0)}/${formatClock(s.durationSecR)}`
    : formatClock(s.durationSec ?? 0);
const doneSets = (en: WorkoutEntry) => en.sets.filter((s) => s.done && !s.warmup);
const entryName = (model: Model, en: WorkoutEntry) =>
  model.exerciseById.get(en.exerciseId)?.name || en.exerciseName || t("exercise.unknown");
const title = (workout: Workout) => workout.name || t("sum.untitled");
const longDate = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
const clockTime = (ms: number) =>
  t("hist.time", {
    time: new Date(ms).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }),
  });

/** The workout as plain text, for sharing without the image. */
export function workoutText(model: Model, workout: Workout, f: Format) {
  const lines = [
    `${title(workout)} – ${f.day(workout.date, { day: "2-digit", month: "2-digit", year: "2-digit" })}`,
    t("share.duration", { value: f.duration(workout.durationSec) }),
  ];
  let volume = 0;
  for (const en of workout.entries) {
    const done = doneSets(en);
    if (!done.length) continue;
    volume += done.reduce((sum, s) => sum + volumeReps(s) * s.weightKg, 0);
    const exercise = model.exerciseById.get(en.exerciseId);
    const kind = kindOf(exercise);
    if (kind === "cardio" && exercise) {
      lines.push(
        `• ${entryName(model, en)}: ${cardioText(f, cardioTotals(done), cardioOf(exercise))}`,
      );
      continue;
    }
    const text = done
      .map((s) =>
        kind === "sec"
          ? secText(s)
          : s.weightKg
            ? `${f.number(toUnit(s.weightKg, model.settings.unit))}×${repsText(s)}`
            : repsText(s),
      )
      .join(", ");
    lines.push(`• ${entryName(model, en)}${en.uni ? " (L/R)" : ""}: ${text}`);
  }
  if (volume) lines.splice(2, 0, t("share.volume", { value: f.volume(volume) }));
  lines.push("", t("share.tracked", { app: app.name }));
  return lines.join("\n");
}

async function shareText(model: Model, workout: Workout) {
  const text = workoutText(model, workout, formatter(language, model.settings.unit));
  try {
    if (typeof navigator.share === "function")
      return await navigator.share({ title: app.name, text });
    await navigator.clipboard.writeText(text);
    toast(t("share.copied"), "success", { cat: "always" });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError"))
      toast(t("share.impossible"), "error");
  }
}

/** The best effort of an entry for the image: "80 kg × 8", "1:30", "30:00 min · 5,2 km". */
function shareBest(model: Model, en: WorkoutEntry, f: Format) {
  const exercise = model.exerciseById.get(en.exerciseId);
  const kind = kindOf(exercise);
  const done = doneSets(en);
  const [first] = done;
  if (!first) return null;
  const top = (score: (s: WorkoutSet) => number) =>
    done.reduce((a, b) => (score(b) > score(a) ? b : a), first);
  const sub = t("sets.count", { count: done.length });
  if (kind === "cardio" && exercise)
    return { best: cardioText(f, cardioTotals(done), cardioOf(exercise)), sub: t("sum.cardio") };
  if (kind === "sec") return { best: secText(top((s) => s.durationSec ?? 0)), sub };
  if (kind === "reps") {
    const b = top(strengthReps);
    return {
      best: `${t("share.reps", { reps: repsText(b) })}${b.weightKg ? ` · +${f.weight(b.weightKg)}` : ""}`,
      sub,
    };
  }
  const b = top((s) => e1rm(s.weightKg, strengthReps(s), model.settings.e1rmFormula) || s.weightKg);
  return {
    best: b.weightKg
      ? `${f.number(toUnit(b.weightKg, model.settings.unit))} ${model.settings.unit} × ${repsText(b)}`
      : t("share.reps", { reps: repsText(b) }),
    sub,
  };
}

/** The colour with an alpha, from "#rrggbb", "#rgb" or "rgb(…)". */
function withAlpha(color: string, alpha: number) {
  const rgb = /^rgba?\(([^)]+)\)/.exec(color);
  if (rgb?.[1]) {
    const [r, g, b] = rgb[1].split(",").map((n) => Number.parseFloat(n));
    return `rgba(${r},${g},${b},${alpha})`;
  }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return color;
  const full = hex.length === 3 ? hex.replaceAll(/./g, "$&$&") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${alpha})`;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Draws the 1080×1920 story image in the current theme's colours and fonts. */
/** Liquid Glass's lights in the share image: x, y, radius, colour, alpha. */
const glassDark = [
  [80, 120, 900, "#3a60ff", 0.38],
  [1040, 260, 760, "#a840c8", 0.26],
  [960, 1780, 900, "#10a0aa", 0.26],
  [40, 1860, 900, "#6440f0", 0.28],
] as const;
const glassLight = [
  [80, 120, 900, "#76b0ff", 0.55],
  [1040, 260, 760, "#ffa0cd", 0.5],
  [960, 1780, 900, "#96e8d0", 0.5],
  [40, 1860, 900, "#c4acff", 0.55],
] as const;

async function shareImage(model: Model, workout: Workout): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const P = 80;
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const dark = root.dataset.theme === "dark";
  const C = {
    bg: v("--bg"),
    surf: v("--surface"),
    surf3: v("--surface-3"),
    border: v("--border"),
    text: v("--text"),
    dim: v("--text-dim"),
    faint: v("--text-faint"),
    accent: v("--accent"),
    acc: v("--accent-text"),
    gold: v("--gold-text") || "#f6bb2a",
  };
  const body = v("--font") || "system-ui, sans-serif";
  const display = v("--font-display") || body;
  const numbers = v("--font-num") || body;
  const bold = v("--fw-x") || "700";
  const upper = v("--title-transform") === "uppercase";
  const design = root.dataset.design;
  const plainBlack = design === "fokus" || design === "schlicht";
  const plakat = design === "plakat";
  /** Plakat and Schlicht draw rules instead of cards: Plakat in bold black, Schlicht in the border colour. */
  const ruled = plakat || design === "schlicht";
  const radiusScale = Number.parseFloat(v("--rs"));
  const rs = Number.isFinite(radiusScale) ? radiusScale : 1;
  await Promise.race([
    Promise.all(
      ["400", "600", bold].flatMap((w) =>
        [body, display, numbers].map((fam) =>
          document.fonts.load(`${w} 60px ${fam}`).catch(() => []),
        ),
      ),
    ),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  const logo = await new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => resolve(null));
    image.src = "icons/1/icon-192.png";
  });
  const f = formatter(language, model.settings.unit);
  const row = model.index.rows.find((r) => r.id === workout.id);
  const score = feature(model.settingsFields, "f_score")
    ? workoutScore(model.index, workout.id)
    : null;
  const prIds = new Set(
    model.index.prEvents.filter((p) => p.workoutId === workout.id).map((p) => p.exerciseId),
  );
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const x = canvas.getContext("2d");
  if (!x) throw new Error("no canvas");
  const glow = (cx: number, cy: number, r: number, color: string, a: number) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, withAlpha(color, a));
    g.addColorStop(1, withAlpha(color, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
  };
  const rounded = (X: number, Y: number, w: number, h: number, r: number) => {
    x.beginPath();
    x.roundRect(X, Y, w, h, r);
  };
  const font = (w: string, px: number, family: string) => (x.font = `${w} ${px}px ${family}`);
  const fit = (text: string, max: number) => {
    if (x.measureText(text).width <= max) return text;
    let s = text;
    while (s.length > 1 && x.measureText(`${s}…`).width > max) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  };
  const shrink = (text: string, w: string, px: number, family: string, max: number) => {
    for (let size = px; size > 26; size -= 2) {
      font(w, size, family);
      if (x.measureText(text).width <= max) return;
    }
  };
  const trophy = (X: number, Y: number, size: number, color: string) => {
    x.save();
    x.translate(X, Y);
    x.scale(size / 24, size / 24);
    x.strokeStyle = color;
    x.lineWidth = 2.2;
    x.lineCap = "round";
    x.lineJoin = "round";
    for (const d of iconPaths.trophy.match(/d="([^"]+)"/g) ?? [])
      x.stroke(new Path2D(d.slice(3, -1)));
    x.restore();
  };

  /** A card; Plakat and Schlicht draw a rule on top instead, Pure and Glass leave the border out. */
  const card = (X: number, Y: number, w: number, h: number, r: number) => {
    if (ruled) {
      x.fillStyle = plakat ? C.text : C.border;
      x.fillRect(X, Y, w, 5);
      return;
    }
    rounded(X, Y, w, h, r);
    x.fillStyle = C.surf;
    x.fill();
    if (design === "pure" || design === "glass") return;
    x.lineWidth = 2;
    x.strokeStyle = C.border;
    x.stroke();
  };

  x.fillStyle = C.bg;
  x.fillRect(0, 0, W, H);
  if (design === "sky") drawSky(x, W, H);
  else if (design === "glass")
    for (const [cx, cy, r, color, a] of dark ? glassDark : glassLight) glow(cx, cy, r, color, a);
  else if (plakat) {
    // a red band on top, like a sports poster
    x.fillStyle = C.accent;
    x.fillRect(0, 0, W, 28);
  } else if (!plainBlack) {
    glow(W * 0.12, H * 0.06, 980, C.accent, dark ? 0.2 : 0.1);
    glow(W * 0.95, H * 0.92, 1100, C.accent, dark ? 0.13 : 0.07);
  }

  x.textBaseline = "alphabetic";
  if (logo) {
    x.save();
    rounded(P, 84, 76, 76, 18);
    x.clip();
    x.drawImage(logo, P, 84, 76, 76);
    x.restore();
  }
  font(bold, 40, display);
  x.fillStyle = C.text;
  x.textAlign = "left";
  x.fillText(upper ? app.name.toUpperCase() : app.name, P + 96, 136);
  font("600", 32, body);
  x.fillStyle = C.dim;
  x.textAlign = "right";
  x.fillText(
    f.day(workout.date, { day: "2-digit", month: "2-digit", year: "numeric" }),
    W - P,
    134,
  );

  let y = 290;
  const name = title(workout);
  font(bold, 92, display);
  x.fillStyle = C.text;
  x.textAlign = "left";
  const lines: string[] = [];
  for (const word of (upper ? name.toUpperCase() : name).split(/\s+/)) {
    const last = lines.at(-1);
    const joined = last ? `${last} ${word}` : word;
    if (last !== undefined && x.measureText(joined).width <= W - 2 * P)
      lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  if (lines.length > 2) lines.splice(1, lines.length, lines.slice(1).join(" "));
  for (const [i, line] of lines.entries()) x.fillText(fit(line, W - 2 * P), P, y + i * 100);
  y += (lines.length - 1) * 100 + 62;
  font("500", 36, body);
  x.fillStyle = C.dim;
  x.fillText(
    `${longDate(workout.date)}${workout.startedAt ? ` · ${clockTime(workout.startedAt)}` : ""}`,
    P,
    y,
  );
  y += 40;

  const items = workout.entries.flatMap((en) => {
    const best = shareBest(model, en, f);
    return best ? [{ en, best }] : [];
  });
  const dense = items.length > 5;
  const gap = 20;
  const th = dense ? 140 : 164;
  const tr = Math.round(26 * rs);
  const foot = H - 150;
  const rowH = dense ? 84 : 90;
  const pad = 34;
  const headH = 62;
  const rTop = dense ? 40 : 60;
  const rBot = dense ? 50 : 70;
  const want = items.length ? pad * 2 + headH + Math.min(8, items.length) * rowH : 0;
  const R = clamp(Math.floor((foot - 30 - y - th - 40 - want - rTop - rBot) / 2), 110, 170);
  const listY0 = y + (score ? rTop + 2 * R + rBot : 40) + th + 40;
  const fitRows = Math.max(
    1,
    Math.min(8, Math.floor((foot - 30 - listY0 - pad * 2 - headH) / rowH)),
  );
  const shown = items.length > fitRows ? items.slice(0, fitRows - 1) : items;
  const more = items.length - shown.length;
  const listH = items.length ? pad * 2 + headH + (shown.length + (more ? 1 : 0)) * rowH : 0;
  const extra = Math.max(0, Math.min(110, (foot - 30 - listY0 - listH) / 4));
  y += extra;

  if (score) {
    const cx = W / 2;
    const cy = y + rTop + R;
    const perfect = score.score >= 100;
    const k = R / 170;
    x.lineCap = plakat ? "butt" : "round";
    x.lineWidth = Math.round(32 * Math.max(0.8, k));
    x.strokeStyle = C.surf3;
    x.beginPath();
    x.arc(cx, cy, R, 0, Math.PI * 2);
    x.stroke();
    let arc: string | CanvasGradient = C.accent;
    if (perfect) {
      const g = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      g.addColorStop(0, "#ffe9a8");
      g.addColorStop(0.45, "#f6bb2a");
      g.addColorStop(1, "#d38800");
      arc = g;
    }
    x.save();
    if (!plainBlack && !plakat) {
      x.shadowColor = withAlpha(perfect ? "#f6bb2a" : C.accent, 0.55);
      x.shadowBlur = 34;
    }
    x.strokeStyle = arc;
    x.beginPath();
    x.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.005, score.score / 100));
    x.stroke();
    x.restore();
    x.textAlign = "center";
    x.fillStyle = perfect ? C.gold : C.text;
    font(bold, Math.round(150 * k), numbers);
    x.fillText(String(score.score), cx, cy + 54 * k);
    y = cy + R + rBot;
  } else y += 40;
  y += extra;

  const tiles: [string, string][] = row?.cardioOnly
    ? [
        ...(workout.durationSec
          ? [[t("sum.duration"), f.duration(workout.durationSec)] as [string, string]]
          : []),
        ...(row.cardioSec
          ? [[t("sum.cardio"), f.duration(row.cardioSec)] as [string, string]]
          : []),
        ...(row.cardioKm
          ? [
              [t("sum.distance"), `${nf(row.cardioKm, row.cardioKm < 100 ? 2 : 1)} km`] as [
                string,
                string,
              ],
            ]
          : []),
        [t("ov.exercises"), String(workout.entries.length)],
      ]
    : [
        [t("sum.duration"), f.duration(workout.durationSec)],
        [t("sum.volume"), f.volume(row?.volume ?? 0)],
        [t("sum.sets"), String(row?.sets ?? 0)],
        ...(feature(model.settingsFields, "f_prs")
          ? [[t("share.prs"), String(prIds.size)] as [string, string]]
          : row?.avgRpe
            ? [[t("sum.rpe"), nf(row.avgRpe, 1)] as [string, string]]
            : []),
      ];
  const tw = (W - 2 * P - gap * (tiles.length - 1)) / tiles.length;
  for (const [i, [label, value]] of tiles.entries()) {
    const tx = P + i * (tw + gap);
    const tpad = ruled ? 0 : 24;
    card(tx, y, tw, th, tr);
    x.textAlign = "left";
    font(plakat ? "700" : "600", 27, body);
    x.fillStyle = C.dim;
    x.fillText(upper || plakat ? label.toUpperCase() : label, tx + tpad, y + th * 0.32);
    x.fillStyle = label === t("share.prs") && Number(value) > 0 ? C.acc : C.text;
    shrink(value, bold, plakat ? 58 : 50, numbers, tw - 2 * tpad - (tpad ? 0 : 8));
    x.fillText(value, tx + tpad, y + th * 0.76);
  }
  y += th + 40 + extra;

  if (items.length) {
    const li = ruled ? 0 : 36;
    card(P, y, W - 2 * P, listH, Math.round(32 * rs));
    let ry = y + pad;
    x.textAlign = "left";
    font("700", 27, body);
    x.letterSpacing = "4px";
    x.fillStyle = C.faint;
    x.fillText(t("share.exercisesHead"), P + li, ry + 34);
    x.letterSpacing = "0px";
    x.textAlign = "right";
    font("600", 27, body);
    x.fillText(t("share.exercises", { count: items.length }), W - P - li, ry + 34);
    ry += headH;
    for (const [i, { en, best }] of shown.entries()) {
      if (i) {
        x.fillStyle = C.border;
        x.fillRect(P + li, ry, W - 2 * P - 2 * li, 2);
      }
      const pr = prIds.has(en.exerciseId);
      x.textAlign = "right";
      font(bold, 38, numbers);
      const bw = Math.min(x.measureText(best.best).width, 420);
      x.fillStyle = pr ? C.acc : C.text;
      x.fillText(fit(best.best, 420), W - P - li, ry + rowH * 0.62);
      if (pr) trophy(W - P - li - bw - 50, ry + rowH * 0.62 - 32, 36, C.acc);
      x.textAlign = "left";
      font("600", 38, body);
      x.fillStyle = C.text;
      x.fillText(
        fit(entryName(model, en), W - 2 * P - 2 * li - bw - (pr ? 72 : 30)),
        P + li,
        ry + rowH * 0.49,
      );
      font("500", 27, body);
      x.fillStyle = C.dim;
      x.fillText(best.sub, P + li, ry + rowH * 0.87);
      ry += rowH;
    }
    if (more) {
      x.fillStyle = C.border;
      x.fillRect(P + li, ry, W - 2 * P - 2 * li, 2);
      x.textAlign = "left";
      font("600", 32, body);
      x.fillStyle = C.dim;
      x.fillText(t("share.more", { count: more }), P + li, ry + rowH * 0.62);
    }
  }

  x.textAlign = "center";
  font("600", 30, body);
  // Tag & Nacht: over the hills
  x.fillStyle = design === "sky" ? C.dim : C.faint;
  x.fillText(t("share.trackedImage", { app: app.name }), W / 2, H - 82);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))), "image/png"),
  );
}

const canShareFiles = (file: File) => {
  try {
    return "canShare" in navigator && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
};

function ShareSheet({
  dialog,
  model,
  workout,
}: {
  dialog: Dialog<null>;
  model: Model;
  workout: Workout;
}) {
  const [image, setImage] = useState<{ file: File; url: string } | "failed" | null>(null);
  useEffect(() => {
    let url = "";
    let gone = false;
    shareImage(model, workout).then(
      (blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        setImage({
          file: new File([blob], `trainio-${workout.date}.png`, { type: "image/png" }),
          url,
        });
      },
      () => !gone && setImage("failed"),
    );
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [model, workout]);
  const ready = image && image !== "failed" ? image : null;
  const files = ready ? canShareFiles(ready.file) : true;
  const shareFile = async () => {
    if (!ready) return;
    try {
      if (files)
        return await navigator.share({
          files: [ready.file],
          title: `${title(workout)} · ${app.name}`,
        });
      const a = document.createElement("a");
      a.href = ready.url;
      a.download = ready.file.name;
      document.body.append(a);
      a.click();
      a.remove();
      toast(t("share.saved"), "success", { cat: "always" });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        toast(t("share.impossible"), "error");
    }
  };
  return (
    <Modal
      dialog={dialog.id}
      title={t("share.title")}
      size="sm"
      cls="share-modal"
      foot={
        <>
          <button
            className="btn btn-secondary"
            data-x="text"
            onClick={() => void shareText(model, workout)}
          >
            <Icon name="copy" />
            {` ${t("share.text")}`}
          </button>
          <button
            className="btn btn-primary"
            data-x="img"
            disabled={!ready}
            onClick={() => void shareFile()}
          >
            <Icon name={files ? "share" : "download"} />
            {` ${t(files ? "share.image" : "share.save")}`}
          </button>
        </>
      }
    >
      <div className="share-prev">
        {ready ? (
          <img src={ready.url} alt={t("share.preview")} />
        ) : image === "failed" ? (
          <p className="small dim center" style={{ padding: 16 }}>
            {t("share.failed")}
          </p>
        ) : (
          <span className="share-load" aria-label={t("share.loading")} />
        )}
      </div>
    </Modal>
  );
}

export const shareWorkout = (model: Model, workout: Workout) =>
  void openDialog<null>((dialog) => <ShareSheet dialog={dialog} model={model} workout={workout} />);
