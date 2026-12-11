import { accents, accentVars, contrast, designSurfaces, validHex } from "@trainio/core/look";
import type { JsonObject } from "@trainio/core/json";
import type { Model } from "@trainio/core/model";
import { appIcons, feature, settingDefaults, walls } from "@trainio/core/settings";
import type { ReactNode } from "react";
import { Icon } from "./icons.tsx";
import { pickExercises } from "./picker.tsx";
import { Dropdown, t } from "./ui.tsx";
import { saveSettings } from "./store.ts";
import { homeTiles, tileAvailable } from "./start.tsx";
import { SkySettings, skySettingsSub } from "./sky.tsx";
import { toast } from "./toast.tsx";
import { mi, mRow, settingText, st, type Section } from "./settings-rows.tsx";

/** Every design legacy offers, in its order; the web app renders the unported ones as the default. */
const designIds = ["gymlog", "glass", "pure", "plakat", "fokus", "schlicht", "sky"] as const;
type DesignId = (typeof designIds)[number];
const skyPhases = [
  ["dawn", "light"],
  ["day", "light"],
  ["dusk", "dark"],
  ["night", "dark"],
] as const;
const designFonts = [
  "Saira+Semi+Condensed:wght@500;600;700",
  "Archivo:wght@400;500;600;700",
  "Fraunces:opsz,wght,SOFT@9..144,400..700,100",
].map((family) => `https://fonts.googleapis.com/css2?display=swap&family=${family}`);
/** The settings "Darstellung zurücksetzen" puts back. */
const lookKeys = [
  "design",
  "theme",
  "accent",
  "wall",
  "glassBlur",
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

/** The design tiles preview every design in its own font. */
function designRow(row: HTMLDivElement | null) {
  for (const href of designFonts) {
    if (document.querySelector(`link[href="${href}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.crossOrigin = "anonymous";
    document.head.append(link);
  }
  centerActive(row);
}

/** Live preview while the colour picker is open; saving waits for the picker's change. */
function colorInput(input: HTMLInputElement | null) {
  if (!input) return undefined;
  const root = document.documentElement;
  const preview = () => {
    const design = root.getAttribute("data-design") ?? "gymlog";
    const mode = root.dataset.theme === "light" ? "light" : "dark";
    const surface = (designSurfaces[design] ?? designSurfaces.gymlog)?.[mode] ?? "#151b2a";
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
  if (id === "sky")
    return (
      <div className="dt-pair four">
        {skyPhases.map(([phase, mode]) => (
          <div
            key={phase}
            className="tp"
            data-design="sky"
            data-phase={phase}
            data-theme={mode}
            aria-hidden="true"
          >
            <i className="tp-orb" />
            <div className="tp-card">
              <div className="tp-line" />
              <div className="tp-row">
                <span className="tp-btn" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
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

const tileKeys = homeTiles.map(([k]) => k);
type TileKey = (typeof tileKeys)[number];

const pickLift = async () =>
  (await pickExercises({ multi: false, title: t("look.tileLiftTitle") }))?.[0] ?? null;

function TileChooser({ model }: { model: Model }) {
  const fields = model.settingsFields;
  const all = model.settings.homeTiles.flatMap((k) => {
    const key = tileKeys.find((x) => x === k);
    return key ? [key] : [];
  });
  const on = all.filter((k) => tileAvailable(fields, k));
  const off = tileKeys.filter((k) => tileAvailable(fields, k) && !on.includes(k));
  const lift = model.exerciseById.get(model.settings.homeLiftEx);
  const toggle = async (k: TileKey) => {
    if (on.includes(k)) return setLook({ homeTiles: all.filter((x) => x !== k) });
    if (k === "lift" && !lift) {
      const id = await pickLift();
      if (id) setLook({ homeLiftEx: id, homeTiles: [...all, k] });
      return;
    }
    setLook({ homeTiles: [...all, k] });
  };
  /** Swaps two visible tiles; hidden ones (feature off) keep their place. */
  const move = (k: TileKey, d: number) => {
    const j = on.indexOf(k) + d;
    const other = on[j];
    if (j < 0 || !other) return;
    setLook({ homeTiles: all.map((x) => (x === k ? other : x === other ? k : x)) });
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
            {k === "lift" && lift ? <small>{lift.name}</small> : null}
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

/** Which device decides the home screen icon, for the (i) next to "App-Icon". */
function iconHint() {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && navigator.standalone === true);
  if (ios) return t(standalone ? "look.iconHintIosApp" : "look.iconHintIos");
  return t(/Android/i.test(navigator.userAgent) ? "look.iconHintAndroid" : "look.iconHint");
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

/** The page "Darstellung" of the More tab: a preview on top, then design, mode, colours and fine-tuning. */
export function lookPage(model: Model, openLook: () => void) {
  const fields = model.settingsFields;
  const raw = fields.design;
  const design = designIds.find((id) => id === raw) ?? "gymlog";
  const icon = model.settings.appIcon;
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
            onClick={openLook}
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
          `theme ${designIds.map((id) => `${t(`design.${id}`)} ${t(`design.${id}.desc`)}`).join(" ")}`,
          "search",
        ),
      ],
      pre: (
        <div className="design-grid hscroll" data-row="design" ref={designRow}>
          {designIds.map((id) => (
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
      head: t("look.appIcon"),
      info: iconHint(),
      items: [
        mRow(
          <button
            key="icon"
            className="list-item"
            data-act="moreSub"
            data-v="look"
            onClick={openLook}
          >
            <span className="li-icon">
              <img className="li-img" src={`icons/${icon}/icon-192.png`} alt="" />
            </span>
            <span className="li-main">
              <span className="li-title">{t("look.appIcon")}</span>
            </span>
            <Icon name="chevR" className="li-chev" />
          </button>,
          t("look.appIcon"),
          t("look.appIconSub"),
          "icon logo symbol home bildschirm",
          "search",
        ),
      ],
      pre: (
        <div className="icon-grid hscroll" data-row="icon" ref={centerActive}>
          {appIcons.map((id) => (
            <button
              key={id}
              className={`icon-tile ${id === icon ? "active" : ""}`}
              data-act="iconSet"
              data-v={id}
              aria-pressed={id === icon}
              aria-label={t("look.appIconN", { n: id })}
              onClick={() => void saveSettings({ appIcon: id })}
            >
              <img src={`icons/${id}/icon-192.png`} alt="" decoding="async" />
            </button>
          ))}
        </div>
      ),
    },
    {
      head: t("look.colors"),
      items: [
        model.settings.design === "sky"
          ? st(
              t("sky.daytime"),
              skySettingsSub(),
              <SkySettings />,
              "hell dunkel dark light nachtmodus tag nacht sonne mond dämmerung sonnenuntergang zeitraffer",
            )
          : st(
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
        ...(model.settings.design === "glass"
          ? [
              st(
                t("look.wall"),
                "",
                <div className="wall-row">
                  {walls.map((k) => (
                    <button
                      key={k}
                      className={`wall-tile ${model.settings.wall === k ? "active" : ""}`}
                      data-theme={document.documentElement.dataset.theme}
                      data-wall={k}
                      data-act="lookSet"
                      data-k="wall"
                      data-v={k}
                      aria-label={t(`look.wall.${k}`)}
                      onClick={() => setLook({ wall: k })}
                    >
                      <span>{t(`look.wall.${k}`)}</span>
                    </button>
                  ))}
                </div>,
                "wallpaper liquid glass",
              ),
              st(
                t("look.blur"),
                t("look.blurSub"),
                <LookSeg
                  model={model}
                  k="glassBlur"
                  opts={[
                    ["off", t("look.blur.off")],
                    ["light", t("look.blur.light")],
                    ["normal", t("look.blur.normal")],
                    ["strong", t("look.blur.strong")],
                  ]}
                />,
                "blur liquid glass",
              ),
            ]
          : []),
      ],
    },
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
  ];
  return {
    ic: "sun" as const,
    head: previewCard,
    sections,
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
  };
}
