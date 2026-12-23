import type { Boot } from "@trainio/core/bridge";
import type { Fields } from "@trainio/core/docs";
import type { Stored } from "@trainio/core/store";
import { scriptJson } from "@trainio/core/bridge";
import { openDatabaseSync } from "expo-sqlite";
import { Storage } from "expo-sqlite/kv-store";

const db = openDatabaseSync("trainio.db");
db.execSync("CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY NOT NULL, doc TEXT NOT NULL)");

export const saveDoc = (doc: Stored<Fields>) =>
  db.runAsync("INSERT OR REPLACE INTO docs (id, doc) VALUES (?, ?)", doc.id, JSON.stringify(doc));
export const clearDocs = () => db.runAsync("DELETE FROM docs");
export const readDoc = (id: string): unknown => {
  const row = db.getFirstSync<{ doc: string }>("SELECT doc FROM docs WHERE id = ?", id);
  return row ? JSON.parse(row.doc) : null;
};

export const readValue = (key: string) => Storage.getItemSync(key);
export const saveValue = (key: string, value: string | null) => {
  if (value === null) Storage.removeItemSync(key);
  else Storage.setItemSync(key, value);
};

/** The page with everything this phone holds in front of its first script. */
export async function pageWithData(html: string, notify: boolean) {
  const rows = await db.getAllAsync<{ doc: string }>("SELECT doc FROM docs");
  const values: Boot["values"] = {};
  for (const key of Storage.getAllKeysSync()) values[key] = Storage.getItemSync(key) ?? "";
  // The rows are JSON already; parsing them only to write them again would double the start.
  const boot = `{"docs":[${rows.map((r) => r.doc).join(",")}],"values":${JSON.stringify(values)},"notify":${notify}}`;
  return html.replace(
    "<head>",
    () => `<head><script>window.trainioBoot=${scriptJson(boot)}</script>`,
  );
}
