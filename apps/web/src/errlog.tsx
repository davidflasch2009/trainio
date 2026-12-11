import { app } from "@trainio/core/app";
import { appendError, errorEntry, quietError, type ErrorEntry } from "@trainio/core/errors";
import { modelOf } from "@trainio/core/model";
import { useSyncExternalStore } from "react";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { store, uiState } from "./store.ts";
import { toast } from "./toast.tsx";
import { EmptyState, language, t } from "./ui.tsx";

const key = "gymlog.errors";
const listeners = new Set<() => void>();
const read = (): ErrorEntry[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
let entries = read();
const write = (next: ErrorEntry[]) => {
  entries = next;
  try {
    if (next.length) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
  } catch {}
  for (const l of listeners) l();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useErrors = () => useSyncExternalStore(subscribe, () => entries);

let lastToast = 0;
function logError(err: unknown, where: string) {
  const entry = errorEntry(err, where, app.version, uiState.get().tab, Date.now());
  write(appendError(entries, entry));
  console.error("[Trainio]", where, err);
  if (quietError(entry.msg) || Date.now() - lastToast < 4000) return;
  lastToast = Date.now();
  toast(t("err.toast", { msg: entry.msg.slice(0, 90) }), "error", {
    duration: 7000,
    action: { label: t("err.details"), fn: openErrLog },
  });
}
addEventListener("error", (e) => logError(e.error ?? e.message, t("err.where.error")));
addEventListener("unhandledrejection", (e) => logError(e.reason, t("err.where.action")));

const when = (ms: number) => new Date(ms).toLocaleString(language);
const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);

function report() {
  const env = t("err.env", {
    w: screen.width,
    h: screen.height,
    mode: t(standalone() ? "err.asApp" : "err.inBrowser"),
    design: modelOf(store.docs()).settings.design,
  });
  return [
    `${app.name} v${app.version} · ${when(Date.now())}`,
    navigator.userAgent,
    env,
    "",
    ...entries
      .toReversed()
      .map(
        (e) =>
          `[${when(e.t)}] v${e.v} · ${e.where || "–"} · Tab ${e.tab || "–"}\n${e.msg}${e.stack ? `\n${e.stack}` : ""}`,
      ),
  ].join("\n");
}

async function copyReport() {
  const text = report();
  try {
    await navigator.clipboard.writeText(text);
    toast(t("err.copied"), "success", { cat: "always" });
  } catch {
    void openDialog<null>((d) => (
      <Modal dialog={d.id} title={t("err.report")}>
        <textarea className="textarea code" readOnly style={{ minHeight: 320 }} value={text} />
        <p className="tiny dim mt-8">{t("err.selectCopy")}</p>
      </Modal>
    ));
  }
}

function ErrLog({ dialog }: { dialog: Dialog<null> }) {
  const list = useErrors().toReversed();
  return (
    <Modal
      dialog={dialog.id}
      title={t("err.title")}
      size="lg"
      foot={
        <>
          {list.length ? (
            <button
              className="btn btn-danger-ghost"
              data-x="clear"
              style={{ flex: "0 0 auto" }}
              onClick={() => {
                write([]);
                toast(t("err.cleared"), "success");
                dialog.close();
              }}
            >
              <Icon name="trash" />
              {` ${t("err.clear")}`}
            </button>
          ) : null}
          <button className="btn btn-secondary" data-x="c" onClick={() => dialog.close()}>
            {t("dialog.close")}
          </button>
          <button className="btn btn-primary" data-x="copy" onClick={() => void copyReport()}>
            <Icon name="copy" />
            {` ${t("err.copy")}`}
          </button>
        </>
      }
    >
      <p className="small dim">{t("err.intro")}</p>
      {list.length ? (
        <div className="list mt-12">
          {list.map((e) => (
            <div
              key={`${e.t}${e.msg}`}
              className="list-item"
              style={{ display: "block", cursor: "default" }}
            >
              <div className="small">
                <b>{e.msg}</b>
              </div>
              <div className="tiny dim mt-4">
                {`${when(e.t)} · v${e.v} · ${e.where || "–"}${e.tab ? ` · Tab ${e.tab}` : ""}`}
              </div>
              {e.stack ? (
                <pre
                  className="tiny faint mt-4"
                  style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", margin: 0 }}
                >
                  {e.stack}
                </pre>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="card mt-12">
          <EmptyState icon="checkCircle" title={t("err.none")} text={t("err.noneText")} />
        </div>
      )}
    </Modal>
  );
}

export function openErrLog() {
  void openDialog<null>((dialog) => <ErrLog dialog={dialog} />);
}
