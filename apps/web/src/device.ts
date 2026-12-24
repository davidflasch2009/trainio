import type { Boot, Message, Notice, Reply, Request, SharedFile } from "@trainio/core/bridge";
import type { GithubCall } from "@trainio/core/github-device";

declare global {
  interface Window {
    /** Set by the phone app (`apps/mobile/src/shell.tsx`) before the page starts. */
    trainioBoot?: Boot;
    trainioReply?: (reply: Reply) => void;
    /** Android's back button. */
    trainioBack?: () => void;
    ReactNativeWebView?: { postMessage: (message: string) => void };
    saveAs?: (blob: Blob, name: string) => void;
  }
}

const boot = window.trainioBoot;
const waiting = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (e: Error) => void }
>();
let calls = 0;
const post = (message: Message) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
const tell = (notice: Notice) => post(notice);
const ask = (request: Request) =>
  new Promise<unknown>((resolve, reject) => {
    const id = ++calls;
    waiting.set(id, { resolve, reject });
    post({ ...request, id });
  });

type Docs = Extract<Request, { type: "save" }>["docs"];
let batch: { docs: Docs; saved: Promise<unknown> } | null = null;
/** Docs saved together go to the phone together: a trip each would take seconds for hundreds. */
const save = async (doc: Docs[number]) => {
  if (!batch) {
    const docs: Docs = [];
    const saved = Promise.resolve().then(() => {
      if (batch?.docs === docs) batch = null;
      return ask({ type: "save", docs });
    });
    batch = { docs, saved };
  }
  batch.docs.push(doc);
  await batch.saved;
};
/** Goes out after the docs saved before it and ahead of those saved after it. */
const clear = async () => {
  batch = null;
  await Promise.resolve();
  await ask({ type: "clear" });
};

/** The phone the page runs in, or null in a browser. */
export const device = boot
  ? {
      load: async () => boot.docs,
      save,
      clear,
      /** Google's ID token, or null when the user cancelled. */
      signIn: async () => {
        const token = await ask({ type: "signIn" });
        return typeof token === "string" ? token : null;
      },
      github: (call: GithubCall) => ask({ type: "github", call }),
      saveFile: (blob: Blob, name: string) => shareBlob(blob, name),
      reload: () => tell({ type: "reload" }),
      open: (url: string) => tell({ type: "open", url }),
    }
  : null;

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () =>
      resolve(
        typeof reader.result === "string"
          ? reader.result.slice(reader.result.indexOf(",") + 1)
          : "",
      ),
    );
    reader.addEventListener("error", () => reject(new Error(reader.error?.message)));
    reader.readAsDataURL(blob);
  });
const shareBlob = async (blob: Blob, name: string, title = name) => {
  const file: SharedFile = { name, type: blob.type, base64: await base64(blob) };
  await ask({ type: "share", title, text: "", file });
};

const define = (target: object, name: string, value: unknown) =>
  Object.defineProperty(target, name, { value, configurable: true });

/** The browser features a page inside an app lacks, answered by the phone, so the web app uses
 *  them the way it does in a browser. */
function standIn({ values, notify }: Boot) {
  window.trainioReply = ({ id, value, error }) => {
    const call = waiting.get(id);
    waiting.delete(id);
    if (error === undefined) call?.resolve(value);
    else call?.reject(new Error(error));
  };

  const kept = new Map(Object.entries(values));
  define(window, "localStorage", {
    get length() {
      return kept.size;
    },
    key: (i: number) => [...kept.keys()][i] ?? null,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      kept.set(key, value);
      tell({ type: "value", key, value });
    },
    removeItem: (key: string) => {
      kept.delete(key);
      tell({ type: "value", key, value: null });
    },
  });
  define(navigator, "standalone", true);
  define(navigator, "vibrate", (pattern: number | number[]) => {
    tell({ type: "vibrate", pattern: [pattern].flat() });
    return true;
  });
  define(navigator, "canShare", () => true);
  define(navigator, "share", async ({ title = "", text = "", files }: ShareData) => {
    const [file] = files ?? [];
    if (file) await shareBlob(file, file.name, title);
    else await ask({ type: "share", title, text, file: null });
  });
  define(navigator, "clipboard", { writeText: (text: string) => ask({ type: "copy", text }) });
  define(navigator, "wakeLock", {
    request: async () => {
      tell({ type: "awake", on: true });
      return Object.assign(new EventTarget(), {
        release: async () => tell({ type: "awake", on: false }),
      });
    },
  });
  let permission: NotificationPermission = notify ? "granted" : "default";
  define(window, "Notification", {
    get permission() {
      return permission;
    },
    requestPermission: async () => {
      permission = (await ask({ type: "permit" })) === true ? "granted" : "denied";
      return permission;
    },
  });

  // Asked about a link, Android waits a moment for the app's answer and then loads it over the page.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(link instanceof HTMLAnchorElement) || link.target !== "_blank") return;
    event.preventDefault();
    tell({ type: "open", url: link.href });
  });
  // What is on top closes first, then the page, then the tab; from the start tab it leaves the app.
  window.trainioBack = () => {
    const start = document.querySelector<HTMLElement>('#bottomNav [data-tab="start"]:not(.active)');
    const up = document.querySelector<HTMLElement>(".topbar-back");
    if (document.querySelector(".finale, .dd-menu, [data-dialog], .kp-open"))
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    else if (up ?? start) (up ?? start)?.click();
    else tell({ type: "leave" });
  };
  window.saveAs = (blob, name) => void shareBlob(blob, name);

  const color = document.querySelector('meta[name="theme-color"]');
  if (color)
    new MutationObserver((changes) => {
      const background = color.getAttribute("content") ?? "";
      if (changes.some((c) => c.oldValue !== background))
        tell({ type: "look", background, dark: document.documentElement.dataset.theme === "dark" });
    }).observe(color, { attributes: true, attributeOldValue: true });
}

if (boot) standIn(boot);
