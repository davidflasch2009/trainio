import { pickLanguage, translator } from "@trainio/core/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";

export const language = pickLanguage(navigator.languages);
export const t = translator(language);

export const icons = {
  home: "M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M10 21v-6h4v6",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  close: "M6 6l12 12M18 6 6 18",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3",
  calendar: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
  chevron: "m9 6 6 6-6 6",
};

export function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={d} />
    </svg>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  label,
  onPick,
  name,
}: {
  options: readonly T[];
  value: T;
  label: (option: T) => string;
  onPick: (option: T) => void;
  name: string;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className={`min-h-11 shrink-0 rounded-full px-4 ${value === option ? "bg-accent font-semibold text-accent-ink" : "bg-surface text-dim"}`}
          aria-pressed={value === option}
          onClick={() => onPick(option)}
        >
          {label(option)}
        </button>
      ))}
    </div>
  );
}

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [onClose, opener]);

  return (
    <div
      className="backdrop fixed inset-0 z-10 flex items-end justify-center bg-black/40 md:items-center"
      onClick={onClose}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="sheet max-h-[90dvh] w-full max-w-xl overflow-auto rounded-t-(--radius-sheet) bg-bg p-6 pb-[calc(env(safe-area-inset-bottom)+2rem)] outline-none md:rounded-(--radius-sheet)"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="mb-6 flex items-start justify-between gap-4">
          <h2 className="min-w-0 font-display text-heading font-semibold break-words">{title}</h2>
          <button
            className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-dim"
            aria-label={t("close")}
            onClick={onClose}
          >
            <Icon d={icons.close} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

export function ScoreRing({ score, size = 44 }: { score: number; size?: number }) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const gold = score >= 100;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={t("score.label", { score })}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--line)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={gold ? "var(--gold)" : "var(--accent)"}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${(length * Math.min(100, score)) / 100} ${length}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        className="font-display font-semibold"
        fill={gold ? "var(--gold)" : "var(--ink)"}
        fontSize={size * 0.34}
      >
        {score}
      </text>
    </svg>
  );
}
