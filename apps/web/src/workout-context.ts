import type { Model } from "@trainio/core/model";
import { contextOf as at } from "@trainio/core/save";
import { newId } from "@trainio/core/store";

export const contextOf = (model: Model) => at(model, Date.now(), newId);
