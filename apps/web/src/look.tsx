import { exerciseName } from "@trainio/core/i18n";
import { accents, accentVars, contrast, designSurfaces, validHex } from "@trainio/core/look";
import type { JsonObject } from "@trainio/core/json";
import type { Model } from "@trainio/core/model";
import { designs, feature, settingDefaults } from "@trainio/core/settings";
import { movedTile, tilesOf, toggledTile, type TileKey } from "@trainio/core/tiles";
import type { ReactNode } from "react";
import { Icon } from "./icons.tsx";
import { pickExercises } from "./picker.tsx";
import { Dropdown, t } from "./ui.tsx";
import { saveSettings } from "./store.ts";
import { toast } from "./toast.tsx";
import { mi, mRow, settingText, st, type Section } from "./settings-rows.tsx";

type DesignId = (typeof designs)[number];
/** The settings "Darstellung zurücksetzen" puts back. */
const lookKeys = [
  "design",
  "theme",
  "accent",
  "radius",
  "font",
  "textSize",
  "density",
  "contrast",
  "navStyle",
  "navLabels",
  "startTab",
  "motion",
  "haptics",
  "confetti",
  "homeStats",
  "homeRecent",
  "homeHeart",
] as const;

/** Changes the look in one step, without colour transitions caught half way. */
function setLook(patch: JsonObject) {
  const root = document.documentElement;
  root.classList.add("look-swap");
  void saveSettings(patch);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("look-swap")));
}

/** A row that scrolls sideways shows its active tile in the middle when it appears. */
function centerActive(row: HTMLDivElement | null) {
  const a = row?.querySelector<HTMLElement>(".active");
  if (row && a) row.scrollLeft = a.offsetLeft - (row.clientWidth - a.offsetWidth) / 2;
}

/** Live preview while the colour picker is open; saving waits for the picker's change. */
function colorInput(input: HTMLInputElement | null) {
  if (!input) return undefined;
  const root = document.documentElement;
  const preview = () => {
    const design = root.getAttribute("data-design") ?? "balance";
    const mode = root.dataset.theme === "light" ? "light" : "dark";
    const surface = (designSurfaces[design] ?? designSurfaces.balance)?.[mode] ?? "#161618";
    root.style.cssText = Object.entries(accentVars(input.value.toLowerCase(), mode, surface))
      .map(([k, v]) => `${k}:${v};`)
      .join("");
  };
  const commit = () => setLook({ accent: input.value.toLowerCase() });
  input.addEventListener("input", preview);
  input.addEventListener("change", commit);
  return () => {
    input.removeEventListener("input", preview);
    input.removeEventListener("change", commit);
  };
}

function DesignPreview({ id, mode }: { id: DesignId; mode: "light" | "dark" }) {
  return (
    <div className="tp" data-design={id} data-theme={mode} aria-hidden="true">
      <div className="tp-title">Trainio</div>
      <div className="tp-card">
        <div className="tp-line" />
        <div className="tp-line s" />
        <div className="tp-row">
          <span className="tp-dot on" />
          <span className="tp-dot" />
          <span className="tp-btn" />
        </div>
      </div>
      <span className="tp-mode">{mode === "dark" ? "☾" : "☀"}</span>
    </div>
  );
}

function DesignPair({ id }: { id: DesignId }) {
  return (
    <div className="dt-pair">
      <DesignPreview id={id} mode="light" />
      <DesignPreview id={id} mode="dark" />
    </div>
  );
}

function LookSeg({
  model,
  k,
  opts,
}: {
  model: Model;
  k: string;
  opts: readonly (readonly [string | number, string])[];
}) {
  const cur = settingText(model.settingsFields, k);
  return (
    <div className="seg sm">
      {opts.map(([v, l]) => (
        <button
          key={v}
          className={cur === String(v) ? "active" : ""}
          data-act="lookSet"
          data-k={k}
          data-v={v}
          onClick={() => setLook({ [k]: v })}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function LookToggle({ model, k, label }: { model: Model; k: string; label: string }) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        ref={(el) => el?.setAttribute("switch", "")}
        data-ch="lookToggle"
        data-k={k}
        checked={feature(model.settingsFields, k)}
        aria-label={label}
        onChange={(e) => setLook({ [k]: e.target.checked })}
      />
      <span />
    </label>
  );
}

const fonts = ["auto", "system", "rounded", "serif", "mono", "condensed"] as const;

function Swatches({ model }: { model: Model }) {
  const raw = model.settingsFields.accent;
  const accent = validHex(raw) ? raw.toLowerCase() : "";
  const own = accent !== "" && !accents.some(([h]) => h === accent);
  return (
    <div className="swatches">
      <button
        className={`swatch def ${accent ? "" : "active"}`}
        data-act="lookSet"
        data-k="accent"
        data-v=""
        aria-label={t("look.accentDefault")}
        title={t("look.accentDefault")}
        onClick={() => setLook({ accent: "" })}
      >
        {accent ? null : <Icon name="check" />}
      </button>
      {accents.map(([h, name]) => (
        <button
          key={h}
          className={`swatch ${accent === h ? "active" : ""}`}
          style={{ background: h, color: contrast("#fff", h) > 2.2 ? "#fff" : "#111" }}
          data-act="lookSet"
          data-k="accent"
          data-v={h}
          aria-label={t(`accent.${name}`)}
          title={t(`accent.${name}`)}
          onClick={() => setLook({ accent: h })}
        >
          {accent === h ? <Icon name="check" /> : null}
        </button>
      ))}
      <label
        className={`swatch custom ${own ? "active" : ""}`}
        title={t("look.accentOwn")}
        {...(own ? { style: { background: accent, color: "#fff" } } : {})}
      >
        <Icon name="plus" />
        <input
          type="color"
          ref={colorInput}
          data-in="lookColor"
          defaultValue={accent || "#39ff88"}
          aria-label={t("look.accentOwn")}
        />
      </label>
    </div>
  );
}

const pickLift = async () =>
  (await pickExercises({ multi: false, title: t("look.tileLiftTitle") }))?.[0] ?? null;

function TileChooser({ model }: { model: Model }) {
  const fields = model.settingsFields;
  const { all, on, off } = tilesOf(model.settings.homeTiles, fields);
  const lift = model.exerciseById.get(model.settings.homeLiftEx);
  const toggle = async (k: TileKey) => {
    if (on.includes(k)) return setLook({ homeTiles: toggledTile(all, k) });
    if (k === "lift" && !lift) {
      const id = await pickLift();
      if (id) setLook({ homeLiftEx: id, homeTiles: toggledTile(all, k) });
      return;
    }
    setLook({ homeTiles: toggledTile(all, k) });
  };
  /** Swaps two visible tiles; hidden ones (feature off) keep their place. */
  const move = (k: TileKey, d: number) => {
    const moved = movedTile(all, on, k, d);
    if (moved) setLook({ homeTiles: moved });
  };
  const row = (k: TileKey) => {
    const active = on.includes(k);
    const i = on.indexOf(k);
    const name = t(`look.tile.${k}`);
    return (
      <div key={k} className={`tile-row ${active ? "on" : ""}`}>
        <button
          className="tile-tog"
          data-act="tileToggle"
          data-k={k}
          aria-pressed={active}
          onClick={() => void toggle(k)}
        >
          <Icon name={active ? "checkCircle" : "plus"} />
          <span>
            {name}
            {k === "lift" && lift ? <small>{exerciseName(t, lift)}</small> : null}
          </span>
        </button>
        {k === "lift" && active ? (
          <button
            className="btn btn-secondary btn-sm"
            data-act="tileLiftEx"
            onClick={async () => {
              const id = await pickLift();
              if (id) setLook({ homeLiftEx: id });
            }}
          >
            {t("look.tileExercise")}
          </button>
        ) : null}
        {active ? (
          <>
            <button
              className="btn-icon"
              data-act="tileMove"
              data-k={k}
              data-d="-1"
              disabled={i === 0}
              aria-label={t("look.tileUp", { name })}
              onClick={() => move(k, -1)}
            >
              <Icon name="chevU" />
            </button>
            <button
              className="btn-icon"
              data-act="tileMove"
              data-k={k}
              data-d="1"
              disabled={i === on.length - 1}
              aria-label={t("look.tileDown", { name })}
              onClick={() => move(k, 1)}
            >
              <Icon name="chevD" />
            </button>
          </>
        ) : null}
      </div>
    );
  };
  return (
    <div className="tile-list">
      {on.map(row)}
      {off.length ? (
        <>
          <div className="tile-sep">{t("look.tilesMore")}</div>
          {off.map(row)}
        </>
      ) : null}
    </div>
  );
}

function resetLook(model: Model) {
  const fields = model.settingsFields;
  const patch = Object.fromEntries(lookKeys.map((k) => [k, settingDefaults[k] ?? null]));
  const prev = Object.fromEntries(
    lookKeys.map((k) => [k, fields[k] ?? settingDefaults[k] ?? null]),
  );
  setLook(patch);
  toast(t("look.resetDone"), "info", {
    duration: 6000,
    action: {
      label: t("undo"),
      fn: () => {
        setLook(prev);
        toast(t("undo.restored"), "success");
      },
    },
  });
}

const previewCard: ReactNode = (
  <div className="card look-preview">
    <div className="stat-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
      <div className="stat">
        <div className="stat-label">
          <Icon name="flame" />
          {` ${t("tile.streak")}`}
        </div>
        <div className="stat-value">
          12<small>{t("look.previewWeeks")}</small>
        </div>
        <div className="week-dots">
          <i className="on" />
          <i className="on" />
          <i />
          <i className="on today" />
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="stat">
        <div className="stat-label">
          <Icon name="bolt" />
          {` ${t("tile.volume")}`}
        </div>
        <div className="stat-value">{t("look.previewVolume")}</div>
        <div className="stat-sub">
          <span className="delta up">
            <Icon name="arrowUp" />
            +12 %
          </span>
        </div>
      </div>
    </div>
    <div className="row mt-12">
      <span className="btn btn-primary grow">
        <Icon name="play" />
        {` ${t("look.previewStart")}`}
      </span>
      <span className="btn btn-secondary">
        <Icon name="layers" />
      </span>
    </div>
    <div className="chips mt-12">
      <span className="chip active">Push</span>
      <span className="chip">Pull</span>
      <span className="chip">Legs</span>
      <span className="badge accent">
        <Icon name="trophy" />
        {" PR"}
      </span>
    </div>
  </div>
);

/** The page "Darstellung" of the More tab: a preview, design, mode, accent and the Start page; the
 *  rest in its subpage "Weitere Optionen". */
export function lookPages(model: Model, open: (id: "look" | "lookMore") => void) {
  const fields = model.settingsFields;
  const raw = fields.design;
  const design = designs.find((id) => id === raw) ?? "balance";
  const toggle = (k: string, title: string, sub = "", kw = "") =>
    mi(title, sub, <LookToggle model={model} k={k} label={title} />, kw);
  const sections: Section[] = [
    {
      head: t("look.design"),
      items: [
        mRow(
          <button
            key="design"
            className="list-item"
            data-act="moreSub"
            data-v="look"
            onClick={() => open("look")}
          >
            <span className="li-icon">
              <Icon name="sun" />
            </span>
            <span className="li-main">
              <span className="li-title">{t("look.design")}</span>
              <div className="li-sub">{t(`design.${design}`)}</div>
            </span>
            <Icon name="chevR" className="li-chev" />
          </button>,
          t("look.design"),
          t(`design.${design}`),
          `theme ${designs.map((id) => `${t(`design.${id}`)} ${t(`design.${id}.desc`)}`).join(" ")}`,
          "search",
        ),
      ],
      pre: (
        <div className="design-grid hscroll" data-row="design" ref={centerActive}>
          {designs.map((id) => (
            <button
              key={id}
              className={`design-tile ${id === design ? "active" : ""}`}
              data-act="lookSet"
              data-k="design"
              data-v={id}
              aria-pressed={id === design}
              onClick={() => setLook({ design: id })}
            >
              <DesignPair id={id} />
              <span className="dt-name">
                {t(`design.${id}`)}
                {id === design ? <Icon name="checkCircle" /> : null}
              </span>
            </button>
          ))}
        </div>
      ),
    },
    {
      head: t("look.colors"),
      items: [
        st(
          t("look.mode"),
          t("look.modeSub"),
          <LookSeg
            model={model}
            k="theme"
            opts={[
              ["light", t("look.light")],
              ["dark", t("look.dark")],
              ["system", t("look.system")],
              ["time", t("look.time")],
            ]}
          />,
          "hell dunkel dark light nachtmodus",
        ),
        st(t("look.accent"), t("look.accentSub"), <Swatches model={model} />, "farbe eigene farbe"),
      ],
    },
    {
      head: t("look.home"),
      items: [
        ...(feature(fields, "homeStats")
          ? [
              st(
                t("look.tiles"),
                t("look.tilesSub"),
                <TileChooser model={model} />,
                "kacheln reihenfolge streak volumen score sätze trainingszeit monat letztes workout konsistenz prs kraft 1rm körpergewicht cardio ruhepuls vo2max herz startseite",
              ),
            ]
          : []),
        st(
          t("look.recent"),
          t("look.recentSub"),
          <LookSeg
            model={model}
            k="homeRecent"
            opts={[
              [0, t("more.off")],
              [3, "3"],
              [5, "5"],
              [8, "8"],
            ]}
          />,
          "start",
        ),
      ],
    },
    {
      head: "",
      items: [
        mRow(
          <button
            key="lookMore"
            className="list-item"
            data-act="moreSub"
            data-v="lookMore"
            onClick={() => open("lookMore")}
          >
            <span className="li-icon">
              <Icon name="sliders" />
            </span>
            <span className="li-main">
              <span className="li-title">{t("more.g.lookMore")}</span>
            </span>
            <Icon name="chevR" className="li-chev" />
          </button>,
          t("more.g.lookMore"),
        ),
      ],
    },
  ];
  const more: Section[] = [
    {
      head: t("look.fine"),
      items: [
        st(
          t("look.radius"),
          "",
          <LookSeg
            model={model}
            k="radius"
            opts={[
              ["auto", t("look.byDesign")],
              ["sharp", t("look.sharp")],
              ["medium", t("look.medium")],
              ["round", t("look.round")],
            ]}
          />,
          "rund eckig radius",
        ),
        mi(
          t("look.font"),
          "",
          <Dropdown
            className="select"
            value={fonts.find((f) => f === settingText(fields, "font")) ?? "auto"}
            options={fonts}
            label={(f) => t(`look.font.${f}`)}
            onChange={(font) => setLook({ font })}
          />,
          "schriftart font",
        ),
        st(
          t("look.textSize"),
          "",
          <LookSeg
            model={model}
            k="textSize"
            opts={[
              ["s", "S"],
              ["m", "M"],
              ["l", "L"],
              ["xl", "XL"],
            ]}
          />,
          "schriftgröße",
        ),
        st(
          t("look.density"),
          t("look.densitySub"),
          <LookSeg
            model={model}
            k="density"
            opts={[
              ["compact", t("look.compact")],
              ["normal", t("look.normal")],
              ["comfy", t("look.comfy")],
            ]}
          />,
          "kompakt luftig abstand",
        ),
        toggle("contrast", t("look.contrast"), t("look.contrastSub")),
      ],
    },
    {
      head: t("look.nav"),
      items: [
        st(
          t("look.navStyle"),
          t("look.navStyleSub"),
          <LookSeg
            model={model}
            k="navStyle"
            opts={[
              ["auto", t("look.byDesign")],
              ["classic", t("look.classic")],
              ["floating", t("look.floating")],
            ]}
          />,
          "leiste unten schwebend",
        ),
        toggle("navLabels", t("look.navLabels"), "", "tab leiste text"),
        st(
          t("look.startTab"),
          t("look.startTabSub"),
          <LookSeg
            model={model}
            k="startTab"
            opts={[
              ["start", t("tab.start")],
              ["training", t("tab.training")],
              ["last", t("look.lastTab")],
            ]}
          />,
          "start tab",
        ),
      ],
    },
    {
      head: t("look.motionHead"),
      items: [
        st(
          t("look.motion"),
          "",
          <LookSeg
            model={model}
            k="motion"
            opts={[
              ["full", t("look.full")],
              ["reduced", t("look.reduced")],
              ["off", t("more.off")],
            ]}
          />,
          "bewegung",
        ),
        toggle("haptics", t("look.haptics"), t("look.hapticsSub"), "haptik vibrieren"),
        toggle("confetti", t("look.confetti"), "", "rekord feiern"),
      ],
    },
    {
      head: t("look.home"),
      items: [
        toggle("homeStats", t("look.homeStats"), "", "start"),
        ...(feature(fields, "f_heart")
          ? [
              toggle(
                "homeHeart",
                t("look.homeHeart"),
                t("look.homeHeartSub"),
                "herz plan karte start",
              ),
            ]
          : []),
      ],
    },
  ];
  return {
    look: { ic: "sun" as const, head: previewCard, sections },
    lookMore: {
      ic: "sliders" as const,
      sections: more,
      foot: (
        <button
          className="btn btn-secondary btn-block mt-24"
          data-act="lookReset"
          onClick={() => resetLook(model)}
        >
          <Icon name="undo" />
          {` ${t("look.reset")}`}
        </button>
      ),
    },
  };
}
