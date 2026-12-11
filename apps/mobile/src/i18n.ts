import { pickLanguage, translator } from "@trainio/core/i18n";

export const language = pickLanguage([Intl.DateTimeFormat().resolvedOptions().locale]);
export const t = translator(language);
