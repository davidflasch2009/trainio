import { iconPaths, type IconName } from "@trainio/core/icons";
import { SvgXml } from "react-native-svg";

/** A line icon of the PWA, in the given colour. */
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  return (
    <SvgXml
      width={size}
      height={size}
      xml={`<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name]}</svg>`}
    />
  );
}
