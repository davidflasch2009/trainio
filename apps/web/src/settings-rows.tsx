import type { Model } from "@trainio/core/model";
import { feature, settingValue } from "@trainio/core/settings";
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./icons.tsx";
import { saveSettings } from "./store.ts";
import { clearToasts, toast } from "./toast.tsx";
import { Dropdown, InfoBtn, t } from "./ui.tsx";

/* ---------- Rows: one setting, or a link to a page ---------- */

/** A row: its text for the search, and what it shows. `only: "search"` shows it only as a search hit. */
export type Item = { t: string; s: string; kw: string; node: ReactNode; only?: "search" };
export type Section = { head: string; items: Item[]; pre?: ReactNode; info?: string };

export function SetLine({
  title,
  sub,
  stack = false,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  stack?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={stack ? "set-line stack" : "set-line"}>
      <div className="sl-main">
        <div className="sl-title">{title}</div>
        {sub ? <div className="sl-sub">{sub}</div> : null}
      </div>
      {children}
    </div>
  );
}

const line =
  (stack: boolean) =>
  (title: string, s: string, ctl: ReactNode, kw = ""): Item => ({
    t: title,
    s,
    kw,
    node: (
      <SetLine
        key={title}
        stack={stack}
        title={
          s ? (
            <>
              {title}
              <InfoBtn text={s} />
            </>
          ) : (
            title
          )
        }
      >
        {ctl}
      </SetLine>
    ),
  });
/** A setting whose explanation sits in the (i) next to its title; the search still finds it. */
export const mi = line(false);
/** The same with the control below the title, for wide controls. */
export const st = line(true);
/** A setting with a visible line below, only for real information (the current value, a state). */
export const mv = (title: string, s: string, ctl: ReactNode, kw = ""): Item => ({
  t: title,
  s,
  kw,
  node: (
    <SetLine key={title} title={title} sub={s}>
      {ctl}
    </SetLine>
  ),
});
export const mRow = (node: ReactNode, title: string, s = "", kw = "", only?: "search"): Item => ({
  t: title,
  s,
  kw,
  node,
  ...(only ? { only } : {}),
});

export function NavRow({
  act,
  ic,
  title,
  sub,
  cls = "",
  onClick,
}: {
  act: string;
  ic?: IconName;
  title: string;
  sub?: string;
  cls?: string;
  onClick: () => void;
}) {
  return (
    <button className={cls ? `list-item ${cls}` : "list-item"} data-act={act} onClick={onClick}>
      {ic ? (
        <span className="li-icon">
          <Icon name={ic} />
        </span>
      ) : null}
      <span className="li-main">
        <span className="li-title">{title}</span>
        {sub ? <div className="li-sub">{sub}</div> : null}
      </span>
      <Icon name="chevR" className="li-chev" />
    </button>
  );
}

export function LinkRow({ href, ic, title }: { href: string; ic: IconName; title: string }) {
  return (
    <a className="list-item" href={href} target="_blank" rel="noopener">
      <span className="li-icon">
        <Icon name={ic} />
      </span>
      <span className="li-main">
        <span className="li-title">{title}</span>
      </span>
      <Icon name="chevR" className="li-chev" />
    </a>
  );
}

/* ---------- Controls ---------- */

export const settingText = (fields: Model["settingsFields"], k: string) => {
  const v = settingValue(fields, k);
  return typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : "";
};
export type Options = readonly (readonly [string | number, string])[];
export const save = (patch: Record<string, string | number | boolean | null>) =>
  void saveSettings(patch);

export function Toggle({ model, k }: { model: Model; k: string }) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        ref={(el) => el?.setAttribute("switch", "")}
        data-ch="setToggle"
        data-k={k}
        checked={feature(model.settingsFields, k)}
        aria-label={k}
        onChange={async (e) => {
          const on = e.target.checked;
          if (
            k === "notifyRestDone" &&
            on &&
            "Notification" in window &&
            Notification.permission !== "granted"
          ) {
            const p = await Notification.requestPermission().catch(() => "denied");
            if (p !== "granted") toast(t("more.notifyDenied"), "warn");
          }
          save({ [k]: on });
          if (k === "toastsEnabled" && !on) clearToasts();
        }}
      />
      <span />
    </label>
  );
}

export function Seg({ model, k, opts }: { model: Model; k: string; opts: Options }) {
  const cur = settingText(model.settingsFields, k);
  return (
    <div className="seg sm">
      {opts.map(([v, l]) => (
        <button
          key={v}
          className={cur === String(v) ? "active" : ""}
          data-act="setSeg"
          data-k={k}
          data-v={v}
          onClick={() => save({ [k]: v })}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

const numericSelects = new Set(["weeklyGoal", "defaultRestSec", "defSets", "restWarnSec"]);
const mixedSelects = new Set(["restWarmSec", "restDropSec"]);

export function Select({
  model,
  k,
  opts,
  onPicked,
}: {
  model: Model;
  k: string;
  opts: Options;
  onPicked?: (v: string) => void;
}) {
  const values = opts.map(([v]) => String(v));
  const labels = new Map(opts.map(([v, l]) => [String(v), l]));
  const cur = settingText(model.settingsFields, k);
  return (
    <Dropdown
      className="select"
      value={values.includes(cur) ? cur : (values[0] ?? "")}
      options={values}
      label={(v) => labels.get(v) ?? v}
      onChange={(v) => {
        const num = numericSelects.has(k) || (mixedSelects.has(k) && /^\d+$/.test(v));
        save({ [k]: num ? Number(v) : v });
        onPicked?.(v);
      }}
    />
  );
}

/** A text field that saves after a pause in typing. */
export function TypedSetting({
  value,
  commit,
  wait,
  ...props
}: {
  value: string;
  commit: (text: string) => void;
  wait: number;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className">) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <input
      {...props}
      className="input"
      value={text}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => commit(v), wait);
      }}
    />
  );
}
