import { keyOf } from "@trainio/core/docs";
import { rawDoc, store } from "./store.ts";

/** One day's heart values: resting pulse and how it was taken, VO2max. */
export const saveHeart = (date: string, patch: Record<string, number | string>) =>
  store.put(
    Object.assign({}, rawDoc("heart", `d${date}`), { date }, patch),
    keyOf("heart", `d${date}`),
  );
