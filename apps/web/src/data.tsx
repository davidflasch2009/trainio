import {
  backupCounts,
  backupOf,
  parseBackup,
  restoreOf,
  wipeOf,
  workoutsCsv,
} from "@trainio/core/backup";
import { isoDate } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { seedDocs } from "@trainio/core/legacy";
import { modelOf } from "@trainio/core/model";
import { recomputeRecords } from "@trainio/core/records";
import { actionMenu, confirmDialog } from "./dialogs.tsx";
import { Icon } from "./icons.tsx";
import { exportPdf } from "./pdf.tsx";
import { saveSettings, store, uiState, workoutDraft } from "./store.ts";
import { toast } from "./toast.tsx";
import { feature } from "@trainio/core/settings";
import type { Model } from "@trainio/core/model";
import { mRow, NavRow, type Section } from "./settings-rows.tsx";
import { language, t } from "./ui.tsx";

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Records follow the workouts that are there now, e.g. after a restore. */
function refreshRecords() {
  const model = modelOf(store.docs());
  const { puts, removes } = recomputeRecords(
    model.index,
    model.records.keys(),
    (id) => model.exerciseById.get(id)?.name ?? "",
    Date.now(),
  );
  return Promise.all([
    ...puts.map((r) => store.put(r.fields, keyOf("prs", r.id))),
    ...removes.map((id) => store.remove({ id: keyOf("prs", id) })),
  ]);
}

function exportCsv() {
  const { sets, text } = workoutsCsv(store.docs(), {
    workout: t("data.workout"),
    exercise: t("data.exercise"),
  });
  if (!sets) return toast(t("data.noWorkouts"), "info", { cat: "always" });
  download(`trainio-workouts-${isoDate(new Date())}.csv`, text, "text/csv;charset=utf-8");
  toast(t("data.csvDone", { count: sets }), "success");
}

function backup() {
  download(
    `trainio-backup-${isoDate(new Date())}.json`,
    backupOf(store.docs(), Date.now()),
    "application/json",
  );
  toast(t("data.backupDone", { count: modelOf(store.docs()).workouts.length }), "success");
}

const pickFile = () =>
  new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
    input.click();
  });

async function restore() {
  const file = await pickFile();
  if (!file) return;
  const parsed = parseBackup(await file.text());
  if (parsed === "json") return toast(t("data.notJson"), "error");
  if (parsed === "foreign") return toast(t("data.notBackup"), "error");
  const mode = await actionMenu(t("data.restoreTitle"), [
    { key: "merge", label: t("data.merge"), sub: t("data.mergeSub"), icon: "layers" },
    {
      key: "replace",
      label: t("data.replace"),
      sub: t("data.replaceSub"),
      icon: "refresh",
      danger: true,
    },
  ]);
  if (!mode) return;
  const when = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString(language) : "?";
  const counts = backupCounts(parsed)
    .map(([c, n]) => `${n} ${c}`)
    .join(", ");
  const ok = await confirmDialog({
    title: t("data.restoreSure"),
    text: t("data.restoreText", { when, counts }),
    okLabel: t("data.restoreOk"),
    danger: mode === "replace",
  });
  if (!ok) return;
  const { puts, removes } = restoreOf(store.docs(), parsed, mode === "replace");
  toast(t("data.restoring"), "info", { cat: "always" });
  await Promise.all([
    ...removes.map((id) => store.remove({ id })),
    ...puts.map((d) => store.put(d.fields, d.key)),
  ]);
  await refreshRecords();
  toast(t("data.restored"), "success");
}

async function deleteAll() {
  const first = await confirmDialog({
    title: t("data.deleteTitle"),
    text: t("data.deleteText"),
    okLabel: t("data.deleteNext"),
    danger: true,
  });
  if (!first) return;
  const word = t("data.deleteWord");
  const last = await confirmDialog({
    title: t("data.deleteLast"),
    text: t("data.deleteLastText"),
    okLabel: t("data.deleteOk"),
    danger: true,
    requireText: word,
  });
  if (!last) return;
  const { removes, settings } = wipeOf(store.docs());
  workoutDraft.set(null);
  await Promise.all(removes.map((id) => store.remove({ id })));
  await store.merge(seedDocs(Date.now()));
  await saveSettings(settings);
  uiState.set({ ...uiState.get(), tab: "start" });
  toast(t("data.deleted"), "success");
}

/** PDF export (#111) and the imports (#112) come later; until then their rows say so. */
const later = () => toast(t("data.later"), "info", { cat: "always" });

/** The page "Daten" of the More tab: imports, exports, backup and restore, delete all. */
export function dataPage(model: Model) {
  const arrow = feature(model.settingsFields, "f_arrow");
  const sections: Section[] = [
    {
      head: t("data.import"),
      items: [
        ...(arrow
          ? [
              mRow(
                <NavRow
                  key="arrow"
                  act="openArrow"
                  ic="upload"
                  title={t("data.arrow")}
                  onClick={later}
                />,
                t("data.arrow"),
                t("data.arrowSub"),
                "import",
                "search",
              ),
            ]
          : []),
        mRow(
          <NavRow key="bw" act="bwImport" ic="scale" title={t("data.weight")} onClick={later} />,
          t("data.weight"),
          t("data.weightSub"),
          "körpergewicht waage import",
        ),
      ],
      ...(arrow
        ? {
            pre: (
              <button className="btn btn-arrow" data-act="openArrow" onClick={later}>
                <Icon name="upload" />
                {` ${t("data.arrow")}`}
              </button>
            ),
          }
        : {}),
    },
    {
      head: t("data.export"),
      items: [
        mRow(
          <NavRow key="csv" act="exportCSV" ic="file" title={t("data.csv")} onClick={exportCsv} />,
          t("data.csv"),
          t("data.csvSub"),
          "exportieren tabelle",
        ),
        mRow(
          <NavRow key="pdf" act="exportPDF" ic="file" title={t("data.pdf")} onClick={exportPdf} />,
          t("data.pdf"),
          t("data.pdfSub"),
          "exportieren drucken",
        ),
        mRow(
          <NavRow
            key="backup"
            act="backupJSON"
            ic="download"
            title={t("data.backup")}
            onClick={backup}
          />,
          t("data.backup"),
          t("data.backupSub"),
          "sicherung sichern",
        ),
        mRow(
          <NavRow
            key="restore"
            act="restoreJSON"
            ic="upload"
            title={t("data.restore")}
            onClick={() => void restore()}
          />,
          t("data.restore"),
          t("data.restoreSub"),
          "wiederherstellen backup",
        ),
      ],
    },
    {
      head: "",
      items: [
        mRow(
          <NavRow
            key="delete"
            act="deleteAll"
            ic="trash"
            title={t("data.delete")}
            cls="danger"
            onClick={() => void deleteAll()}
          />,
          t("data.delete"),
          t("data.deleteSub"),
          "zurücksetzen reset",
        ),
      ],
    },
  ];
  return { ic: "database" as const, sections };
}
