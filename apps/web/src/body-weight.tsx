import type { Settings } from "@trainio/core/settings";
import { useEffect, type ComponentProps } from "react";
import { padMode, syncKeypad } from "./keypad.ts";
import { inputWeight } from "./workout-actions.tsx";

/** A body weight field. On touch screens the own number pad writes into it and offers `last`. */
export function BodyWeightInput({
  settings,
  last,
  ...props
}: ComponentProps<"input"> & { settings: Settings; last: number | null }) {
  useEffect(() => syncKeypad, []);
  return (
    <input
      className="input"
      data-in="bodyWeight"
      data-last={inputWeight(settings, last)}
      inputMode={padMode(settings, "decimal")}
      {...props}
    />
  );
}
