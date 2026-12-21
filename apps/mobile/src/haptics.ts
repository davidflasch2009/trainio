import { modelOf } from "@trainio/core/model";
import { Vibration } from "react-native";
import { store } from "./store.ts";

/** Vibrates unless the settings switched vibration off. */
export function vibrate(pattern: number | number[]) {
  if (modelOf(store.docs()).settings.haptics) Vibration.vibrate(pattern);
}
