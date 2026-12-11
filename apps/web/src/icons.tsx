import { iconPaths, type IconName } from "@trainio/core/icons";
import type { CSSProperties } from "react";

export { iconPaths, type IconName };

/** The markup `Icon` renders, for DOM built outside React. */
export const iconSvg = (name: IconName) =>
  `<svg class="i-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;

export function Icon({
  name,
  className,
  size,
  style,
}: {
  name: IconName;
  className?: string;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      className={`i-${name}${className ? ` ${className}` : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      width={size}
      height={size}
      style={style}
      dangerouslySetInnerHTML={{ __html: iconPaths[name] }}
    />
  );
}
