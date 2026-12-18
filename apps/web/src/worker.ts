import { toast } from "./toast.tsx";
import { t } from "./ui.tsx";

/** Registers `sw.js` and applies a new version the way `legacy/` does: right away while the app was just opened
 *  and nothing was tapped, or while it is hidden and nothing is open; otherwise a toast offers it. */
export function registerWorker() {
  const sw = navigator.serviceWorker;
  if (!sw || !import.meta.env.PROD || location.protocol === "file:") return;
  // The first install takes over the page with `clients.claim`; that is no update.
  let hadController = Boolean(sw.controller);
  let wantReload = false;
  let reloading = false;
  let openedAt = Date.now();
  let touched = false;
  const fresh = () => {
    openedAt = Date.now();
    touched = false;
    document.addEventListener("pointerdown", () => void (touched = true), {
      capture: true,
      once: true,
      passive: true,
    });
  };
  fresh();
  sw.addEventListener("controllerchange", () => {
    if (reloading) return;
    if (!hadController && !wantReload) {
      hadController = true;
      return;
    }
    reloading = true;
    location.reload();
  });
  const apply = (next: ServiceWorker) => {
    if (next.state !== "installed") return;
    wantReload = true;
    next.postMessage({ type: "SKIP_WAITING" });
  };
  const quiet = () =>
    !document.querySelector(".modal-wrap.open") &&
    !document.activeElement?.matches("input, textarea, select, [contenteditable]");
  let offered: ServiceWorker | null = null;
  const handle = (next: ServiceWorker) => {
    if (!sw.controller) return;
    if ((!touched && Date.now() - openedAt < 6000) || (document.hidden && quiet())) apply(next);
    else if (offered !== next) {
      offered = next;
      toast(t("more.updateReady"), "info", {
        cat: "update",
        duration: 20000,
        action: { label: t("more.updateApply"), fn: () => apply(next) },
      });
    }
  };
  sw.register("sw.js")
    .then((reg) => {
      if (reg.waiting) handle(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const next = reg.installing;
        next?.addEventListener("statechange", () => {
          if (next.state === "installed") handle(next);
        });
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          if (reg.waiting && quiet()) apply(reg.waiting);
          return;
        }
        fresh();
        if (reg.waiting) handle(reg.waiting);
        reg.update().catch(() => {});
      });
    })
    .catch((error: unknown) => console.warn("Service worker:", error));
}
