import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { availableParallelism, tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import pixelmatch from "pixelmatch";
import { chromium, type Browser, type Page } from "playwright";
import { PNG } from "pngjs";
import type { JsonObject } from "@trainio/core/json";
import { homeTiles } from "@trainio/core/tiles";

const root = resolve(import.meta.dirname, "../../..");
const out = resolve(import.meta.dirname, "diff");
const now = new Date("2026-12-09T10:30:00");
const chartJs = resolve(import.meta.dirname, "../node_modules/chart.js/dist/chart.umd.js");

const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const serve = (dir: string) =>
  new Promise<Server>((done) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
      const file = normalize(join(dir, path.endsWith("/") ? `${path}index.html` : path));
      try {
        const body = readFileSync(file);
        res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    server.listen(0, "127.0.0.1", () => done(server));
  });

const urlOf = (server: Server) => {
  const address = server.address();
  return typeof address === "object" && address ? `http://127.0.0.1:${address.port}/` : "";
};

const views = [
  { name: "phone", viewport: { width: 390, height: 844 }, touch: true },
  { name: "desktop", viewport: { width: 1280, height: 800 }, touch: false },
] as const;

/**
 * `fresh`: after an in-place change React keeps its nodes, and Chromium may keep the anti-aliasing
 * they had mid-animation, which differs from run to run. Such steps repaint the active tab and the
 * open sheet from cloned nodes in both builds before the shot (no canvas survives a clone).
 */
/** `settings`: a patch on the seed's settings, for features that start off. */
type Step = {
  name: string;
  go: (page: Page) => Promise<void>;
  fresh?: true;
  settings?: JsonObject;
};

/** Clicks in an open sheet once its opening animations are done: a click on a target still
 * moving in can land beside it, in either app (#186). */
async function pick(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await target.waitFor();
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  await target.click();
}

const tab = (name: string) => async (page: Page) => {
  await page.locator(`[data-tab="${name}"]:visible`).first().click();
};

const library = async (page: Page) => {
  await tab("more")(page);
  await page.locator('#moreHome [data-act="openLibrary"]').click();
};

/** Starts the first workout at a frozen time, so the timer and the rest countdown stand still. */
async function startTemplate(page: Page) {
  await page.clock.setFixedTime(new Date(now.getTime() + 60_000));
  await tab("training")(page);
  await page.locator('.tpl-card [data-act="tplMenu"]').first().click();
  await pick(page, '.modal-wrap.open [data-k="start"]');
  await page.locator(".wo-head").waitFor();
  await page.waitForFunction(() => !document.querySelector("#toastRoot")?.children.length);
}

/** Starts a cardio workout with the first cardio exercise. */
async function startCardio(page: Page) {
  await page.clock.setFixedTime(new Date(now.getTime() + 60_000));
  await page.locator('[data-act="startSheet"]').click();
  await pick(page, '.modal-wrap.open [data-k="cardio"]');
  await pick(page, '.modal-wrap.open [data-k="__all"]');
  await pick(page, ".modal-wrap.open [data-pick]");
  await page.locator(".cd-card").waitFor();
  await page.waitForFunction(() => !document.querySelector("#toastRoot")?.children.length);
}

/** Starts the default intervals on it; the frozen clock holds the timer still. */
async function startHiit(page: Page) {
  await startCardio(page);
  await page.locator('[data-act="hiitSetup"]').click();
  await pick(page, '.modal-wrap.open [data-x="go"]');
  await page.locator(".modal-wrap.open #hiRun").waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".modal-wrap").length === 1);
}

/** Holds a finger on the first open set row, moved sideways by `dx` but not yet lifted. */
const swipeRow = (dx: number) => async (page: Page) => {
  await startTemplate(page);
  await page.evaluate((by) => {
    const row = document.querySelector(".ex-cur .set-row[data-ei]");
    if (!row) return;
    const box = row.getBoundingClientRect();
    const y = box.top + box.height / 2;
    const touch = (x: number) => [
      new Touch({ identifier: 1, target: row, clientX: x, clientY: y }),
    ];
    const send = (type: string, x: number) =>
      row.dispatchEvent(
        new TouchEvent(type, { bubbles: true, cancelable: true, touches: touch(x) }),
      );
    send("touchstart", 100);
    send("touchmove", 100 + by);
  }, dx);
};

/** Taps a field of the first open set; on touch screens the own number pad opens. */
const padOn = (field: string) => async (page: Page) => {
  await startTemplate(page);
  await page.locator(`.ex-cur .set-row [data-in="${field}"]`).first().click();
};
const keys = (page: Page, ...list: string[]) =>
  list.reduce(
    (done, k) => done.then(() => page.locator(`#numpad [data-k="${k}"]`).click()),
    Promise.resolve(),
  );

const openBody = async (page: Page) => {
  await tab("progress")(page);
  await page.locator('.prog-tabs [data-v="body"]').click();
  await page.locator(".bw-quick").waitFor();
};

const openCardio = async (page: Page) => {
  await tab("progress")(page);
  await page.locator('.prog-tabs [data-v="cardio"]').click();
  await page.locator(".hr-actions").waitFor();
};

/** One finger at x, halfway down the phone. */
const touchAt = (x: number) => [{ x, y: 400 }];

/** Opens a page of the More tab. */
const openMore = (id: string) => async (page: Page) => {
  await tab("more")(page);
  await page.locator(`[data-act="moreSub"][data-v="${id}"]`).first().click();
  await page.locator(".tab.active .more-title").waitFor();
};

const openLookMore = async (page: Page) => {
  await openMore("look")(page);
  await page.locator('[data-act="moreSub"][data-v="lookMore"]').click();
  await page.locator('.tab.active [data-act="lookReset"]').waitFor();
};

const openArrow = async (page: Page) => {
  await openMore("data")(page);
  await page.locator('[data-act="openArrow"]').click();
  await page.locator(".modal-wrap.open #impText").waitFor();
};

const openWeight = async (page: Page) => {
  await openMore("data")(page);
  await page.locator('[data-act="bwImport"]').click();
  await page.locator(".modal-wrap.open #bwiText").waitFor();
};

/** A scale app's export: 2 days, one of them twice, and a row the import skips. */
const weightCsv =
  '"Datum";"Gewicht (kg)"\n"2026-03-02";"81,4"\n"2026-03-02";"81,0"\n"2026-03-09";"80,6"\n"kaputt";"x"';

/** The page behind a dialog takes clicks again once the content of the dialog is deleted. */
const usable = async (page: Page) => {
  await page.locator(".modal-wrap").first().waitFor({ state: "detached" });
  await tab("progress")(page);
  await page.locator(".tab.active .prog-tabs").waitFor();
  await page.waitForFunction(() => !document.querySelector("#toastRoot")?.children.length);
};

/** Scrolls the card holding `selector` near the top, once the page no longer moves. */
const scrollTo = async (page: Page, selector: string) => {
  await settle(page);
  await page.evaluate((sel) => {
    const target = document.querySelector(sel);
    const el = target?.closest(".chart-card") ?? target;
    const col = document.querySelector(".main-col");
    if (el && col)
      col.scrollTop += el.getBoundingClientRect().top - col.getBoundingClientRect().top - 120;
  }, selector);
};

const steps: Step[] = [
  { name: "start", go: async () => {} },
  {
    name: "start-all-tiles",
    settings: {
      homeTiles: homeTiles.map(([k]) => k),
      homeLiftEx: "ex_bankdruecken",
      f_heart: true,
    },
    go: async () => {},
  },
  ...(["wr", "e1rm"] as const).map((type) => ({
    name: `goal-${type}`,
    go: async (page: Page) => {
      await page.locator('[data-act="kgoalEdit"]').first().click();
      await pick(page, '.modal-wrap.open [data-pick="ex_bankdruecken"]');
      await page.locator(".modal-wrap.open #gKg").waitFor();
      if (type === "e1rm") {
        await pick(page, '.modal-wrap.open #gType [data-t="e1rm"]');
        await page.locator(".modal-wrap.open #gRepsF.hidden").waitFor({ state: "attached" });
      }
    },
  })),
  { name: "exercises", go: library, settings: { f_exercises: false } },
  {
    name: "exercise",
    settings: { f_exercises: false },
    go: async (page) => {
      await library(page);
      // A click retried on a moving page scrolls the list to a random place.
      await settle(page);
      await page.locator(".ex-item", { hasText: "Bankdrücken" }).first().click();
      await page.locator(".modal-wrap.open canvas").waitFor();
    },
  },
  {
    name: "exercise-new",
    settings: { f_exercises: false },
    go: async (page) => {
      await library(page);
      await page.locator("#fabRoot .fab").click();
      await page.locator(".modal-wrap.open").waitFor();
    },
  },
  {
    name: "exercise-deleted",
    settings: { f_exercises: false },
    go: async (page) => {
      await library(page);
      await page.locator("#fabRoot .fab").click();
      await page.locator('.modal-wrap.open [data-f="name"]').fill("Eigene Übung");
      await pick(page, '.modal-wrap.open [data-x="save"]');
      await page.locator(".modal-wrap").waitFor({ state: "detached" });
      await settle(page);
      await page.locator(".ex-item", { hasText: "Eigene Übung" }).click();
      await pick(page, '.modal-wrap.open [data-x="del"]');
      await usable(page);
    },
  },
  { name: "progress", go: tab("progress") },
  ...["ppl", "ghHeat", "moreStats", "durh", "prm"].map((part) => ({
    name: `progress-${part}`,
    go: async (page: Page) => {
      await tab("progress")(page);
      await page.evaluate((id) => {
        const el = document.querySelector(`#${id}, #cv-${id}`)?.closest(".chart-card, #moreStats");
        const col = document.querySelector(".main-col");
        if (el && col)
          col.scrollTop += el.getBoundingClientRect().top - col.getBoundingClientRect().top - 120;
      }, part);
    },
  })),
  ...(
    [
      ["strength", "total", ""],
      ["strength-k13", "total", "k13"],
      ["strength-kp", "total", "kp"],
      ["strength-muscle", "muscle", ""],
      ["strength-ex", "exercise", ""],
      ["strength-ex-k12", "exercise", "k12"],
      ["strength-ex-k2", "exercise", "k2"],
      ["strength-ex-k5", "exercise", "k5"],
      ["strength-ex-k6", "exercise", "k6"],
    ] as const
  ).map(([name, scope, card]) => ({
    name,
    go: async (page: Page) => {
      await tab("progress")(page);
      await page.locator('.prog-tabs [data-v="strength"]').click();
      await page.locator(`[data-act="kraftScope"][data-v="${scope}"]`).click();
      await page.locator("#cv-k13, #cv-k1").first().waitFor();
      if (card) await scrollTo(page, `#cv-${card}`);
    },
  })),
  ...(
    [
      ["volume", "total", ""],
      ["volume-v4", "total", "v4"],
      ["volume-vt", "total", "vt"],
      ["volume-v5", "total", "v5"],
      ["volume-v7", "total", "v7"],
      ["volume-v8", "total", "v8"],
      ["volume-v9", "total", "v9"],
      ["volume-ex", "exercise", ""],
      ["volume-ex-v4", "exercise", "v4"],
      ["volume-muscle", "muscle", ""],
      ["volume-muscle-v6", "muscle", "v6"],
    ] as const
  ).map(([name, scope, card]) => ({
    name,
    go: async (page: Page) => {
      await tab("progress")(page);
      await page.locator('.prog-tabs [data-v="volume"]').click();
      await page.locator(`[data-act="volScope"][data-v="${scope}"]`).click();
      await page.locator("#cv-v1").waitFor();
      if (card) await scrollTo(page, `#cv-${card}`);
    },
  })),
  ...(["", "m2", "m3", "m5", "m7", "m9", "m8"] as const).map((card) => ({
    name: card ? `muscles-${card}` : "muscles",
    go: async (page: Page) => {
      await tab("progress")(page);
      await page.locator('.prog-tabs [data-v="muscles"]').click();
      await page.locator(".body-map svg").first().waitFor();
      if (card) await scrollTo(page, `#cv-${card}`);
    },
  })),
  {
    name: "muscles-list",
    go: async (page) => {
      await tab("progress")(page);
      await page.locator('.prog-tabs [data-v="muscles"]').click();
      await page.locator('[data-act="regToggle"]').click();
      await scrollTo(page, "#regList");
    },
  },
  {
    name: "muscles-region",
    go: async (page) => {
      await tab("progress")(page);
      await page.locator('.prog-tabs [data-v="muscles"]').click();
      await page.locator('[data-act="regToggle"]').click();
      await scrollTo(page, "#regList");
      await page.locator('#regList [data-m="brust_m"]').click();
      await page.locator(".modal-wrap.open .pr-grid").waitFor();
    },
  },
  ...(["", "h1", "h2", "h3", "c1", "c3", "c4"] as const).map((card) => ({
    name: card ? `cardio-${card}` : "cardio",
    go: async (page: Page) => {
      await openCardio(page);
      if (card) await scrollTo(page, `#cv-${card}`);
    },
  })),
  ...(
    [
      ["heart-measure", '[data-act="rhrMeasure"]', ".hr-tap"],
      ["heart-count", '[data-act="rhrMeasure"]', '[data-mode="count"]'],
      ["heart-manual", '[data-act="rhrMeasure"]', '[data-x="manual"]'],
      ["heart-vo2", '[data-act="vo2Entry"]', "#v2Val"],
      ["heart-history", '[data-act="heartHistory"]', ".modal-body"],
      ["heart-plan", '[data-act="heartPlan"]', ".hp-step"],
    ] as const
  ).map(([name, opener, then]) => ({
    name,
    fresh: true as const,
    go: async (page: Page) => {
      await openCardio(page);
      await scrollTo(page, opener);
      await page.locator(opener).first().click();
      await page.locator(`.modal-wrap.open ${then}`).first().waitFor();
      if (name === "heart-count" || name === "heart-manual")
        await pick(page, `.modal-wrap.open ${then}`);
    },
  })),
  {
    name: "heart-plan-active",
    go: async (page) => {
      await openCardio(page);
      await page.locator('[data-act="heartPlan"]').first().click();
      await pick(page, '.modal-wrap.open [data-x="ok"]');
      await page.waitForFunction(() => !document.querySelector(".modal-wrap"));
      await page.waitForFunction(() => !document.querySelector("#toastRoot")?.children.length);
    },
  },
  {
    name: "heart-start-card",
    go: async (page) => {
      await openCardio(page);
      await page.locator('[data-act="heartPlan"]').first().click();
      await pick(page, '.modal-wrap.open [data-x="ok"]');
      await page.waitForFunction(() => !document.querySelector(".modal-wrap"));
      await page.waitForFunction(() => !document.querySelector("#toastRoot")?.children.length);
      await tab("start")(page);
      await scrollTo(page, ".hp-card");
    },
  },
  ...(
    [
      ["body", ""],
      ["body-b5", "#cv-b5"],
      ["body-history", "#bodyHistory"],
    ] as const
  ).map(([name, target]) => ({
    name,
    go: async (page: Page) => {
      await openBody(page);
      if (target) await scrollTo(page, target);
    },
  })),
  {
    name: "body-keypad",
    go: async (page) => {
      await openBody(page);
      await page.locator("#bwQuick").click();
      if (await page.locator("#numpad.open").count()) await keys(page, "last");
    },
  },
  {
    name: "body-new-keypad",
    fresh: true,
    go: async (page) => {
      await openBody(page);
      await scrollTo(page, '[data-act="bodyNew"]');
      await page.locator('[data-act="bodyNew"]').click();
      await pick(page, ".modal-wrap.open #bfW");
    },
  },
  ...(
    [
      ["body-new", '[data-act="bodyNew"]', "#bfDate"],
      ["body-edit", '[data-act="bodyEdit"]', "#bfDate"],
      ["body-rate", '[data-act="bwRateSet"]', "#rtType"],
      ["body-goal", '[data-act="bwGoalSet"]', "input"],
    ] as const
  ).map(([name, opener, then]) => ({
    name,
    fresh: true as const,
    go: async (page: Page) => {
      await openBody(page);
      await scrollTo(page, opener);
      await page.locator(opener).first().click();
      await page.locator(`.modal-wrap.open ${then}`).first().waitFor();
    },
  })),
  ...(
    [
      "account",
      "look",
      "training",
      "workout",
      "rest",
      "toasts",
      "features",
      "data",
      "tools",
      "app",
    ] as const
  ).map((id) => ({ name: `more-${id}`, go: openMore(id) })),
  ...(
    [
      ["more-look-colors", ".swatches"],
      ["more-look-tiles", ".tile-list"],
      ["more-look-end", '[data-v="lookMore"]'],
    ] as const
  ).map(([name, target]) => ({
    name,
    go: async (page: Page) => {
      await openMore("look")(page);
      await scrollTo(page, target);
    },
  })),
  { name: "more-look-more", go: openLookMore },
  {
    name: "more-look-more-end",
    go: async (page) => {
      await openLookMore(page);
      await scrollTo(page, '[data-act="lookReset"]');
    },
  },
  {
    name: "more-look-accent",
    go: async (page) => {
      await openMore("look")(page);
      await scrollTo(page, ".swatches");
      await page.locator('.swatch[data-v="#ec4899"]').click();
      await page.locator('.swatch.active[data-v="#ec4899"]').waitFor();
    },
  },
  {
    name: "more-search-look",
    go: async (page) => {
      await tab("more")(page);
      await page.locator("#moreQ").fill("pause");
      await page.locator("#moreRes .list").first().waitFor();
    },
  },
  ...(["training", "workout"] as const).map((id) => ({
    name: `more-${id}-end`,
    go: async (page: Page) => {
      await openMore(id)(page);
      await settle(page);
      await page.evaluate(() => {
        const col = document.querySelector(".main-col");
        col?.scrollTo({ top: col.scrollHeight });
      });
    },
  })),
  { name: "more", go: tab("more") },
  {
    name: "more-delete",
    fresh: true,
    go: async (page) => {
      await openMore("data")(page);
      await page.locator('[data-act="deleteAll"]').click();
      await page.locator('.modal-wrap.open [data-x="ok"]').waitFor();
    },
  },
  {
    name: "more-delete-last",
    fresh: true,
    go: async (page) => {
      await openMore("data")(page);
      await page.locator('[data-act="deleteAll"]').click();
      await pick(page, '.modal-wrap.open [data-x="ok"]');
      await page.locator(".modal-wrap.open #cfmInput").waitFor();
      await page.waitForFunction(() => document.querySelectorAll(".modal-wrap").length === 1);
    },
  },
  ...(["log", "ex"] as const).map((kind) => ({
    name: `more-pdf-${kind}`,
    fresh: true as const,
    go: async (page: Page) => {
      await openMore("data")(page);
      await page.locator('[data-act="exportPDF"]').click();
      await pick(page, `.modal-wrap.open #pdfType [data-t="${kind}"]`);
      await page.locator(`.modal-wrap.open #pdfType .active[data-t="${kind}"]`).waitFor();
      await settle(page);
    },
  })),
  {
    name: "more-arrow",
    fresh: true,
    go: async (page) => {
      await openArrow(page);
      await settle(page);
    },
  },
  {
    name: "more-arrow-preview",
    fresh: true,
    go: async (page) => {
      await openArrow(page);
      await pick(page, '.modal-wrap.open [data-x="example"]');
      await pick(page, '.modal-wrap.open [data-x="validate"]');
      await page.locator(".modal-wrap.open .preview-box").waitFor();
      await settle(page);
    },
  },
  {
    name: "more-arrow-error",
    fresh: true,
    go: async (page) => {
      await openArrow(page);
      await page.locator("#impText").fill('{\n  "source": "arrow",\n  oops\n}');
      await pick(page, '.modal-wrap.open [data-x="validate"]');
      await page.locator(".modal-wrap.open .import-err").waitFor();
      await settle(page);
    },
  },
  {
    name: "more-arrow-done",
    fresh: true,
    go: async (page) => {
      await openArrow(page);
      await pick(page, '.modal-wrap.open [data-x="example"]');
      await pick(page, '.modal-wrap.open [data-x="validate"]');
      await pick(page, '.modal-wrap.open [data-x="commit"]:not([disabled])');
      await page.locator('[data-tab="progress"].active:visible').first().waitFor();
      await page.locator(".toast.success").waitFor();
      await page.waitForFunction(
        () => !document.querySelector(".modal-wrap") && !document.querySelector(".toast"),
        undefined,
        { timeout: 20_000 },
      );
      await settle(page);
    },
  },
  {
    name: "more-weight",
    fresh: true,
    go: async (page) => {
      await openWeight(page);
      await settle(page);
    },
  },
  {
    name: "more-weight-preview",
    fresh: true,
    go: async (page) => {
      await openWeight(page);
      await page.locator("#bwiText").fill(weightCsv);
      await page.locator("#bwiPrev .card").waitFor();
      await settle(page);
    },
  },
  {
    name: "more-undo",
    fresh: true,
    go: async (page) => {
      await openWeight(page);
      await page.locator("#bwiText").fill(weightCsv);
      await pick(page, '.modal-wrap.open [data-x="go"]:not([disabled])');
      await page.locator('.btn[data-act="undoImport"]').waitFor();
      await page.locator(".toast.success").waitFor();
      await page.waitForFunction(
        () => !document.querySelector(".modal-wrap") && !document.querySelector(".toast"),
      );
      await settle(page);
    },
  },
  {
    // The installed iPhone app, a page of More pulled 40 % to the right from the edge, finger down.
    name: "more-edge",
    fresh: true,
    go: async (page) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "userAgent", {
          get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15",
        });
        Object.defineProperty(navigator, "standalone", { get: () => true });
      });
      await page.reload();
      await page.waitForFunction(
        () =>
          !document.getElementById("launchScreen") &&
          document.querySelector(".tab.active")?.innerHTML,
      );
      await openMore("training")(page);
      await settle(page);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: touchAt(4) });
      await [20, 60, 110, 160].reduce<Promise<unknown>>(
        (done, x) =>
          done.then(() =>
            cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: touchAt(x) }),
          ),
        Promise.resolve(),
      );
    },
  },
  {
    name: "more-search",
    go: async (page) => {
      await tab("more")(page);
      await page.locator("#moreQ").fill("rpe");
      await page.locator("#moreRes .list").first().waitFor();
    },
  },
  ...(
    [
      ["more-warmup", "training", "openWarmupCfg", ".wu-row"],
      ["more-1rm", "tools", "tool1RM", ".tbl"],
      ["more-errors", "app", "openErrLog", ".empty, .list"],
    ] as const
  ).map(([name, id, act, then]) => ({
    name,
    fresh: true as const,
    go: async (page: Page) => {
      await openMore(id)(page);
      await scrollTo(page, `[data-act="${act}"]`);
      await page.locator(`[data-act="${act}"]`).click();
      await page.locator(`.modal-wrap.open :is(${then})`).first().waitFor();
    },
  })),
  {
    name: "progress-expand",
    go: async (page) => {
      await tab("progress")(page);
      await page.locator('[data-act="chartExpand"][data-id="ppl"]').click();
      await page.locator(".modal-wrap.open canvas").waitFor();
    },
  },
  {
    name: "progress-period",
    go: async (page) => {
      await tab("progress")(page);
      await page.locator('[data-act="choosePeriod"]').click();
      await page.locator(".modal-wrap.open .period-presets").waitFor();
    },
  },
  {
    name: "progress-4w",
    go: async (page) => {
      await tab("progress")(page);
      await page.locator('[data-act="choosePeriod"]').click();
      await pick(page, '.modal-wrap.open [data-k="4w"]');
      await page.waitForFunction(() => !document.querySelector(".modal-wrap"));
    },
  },
  {
    name: "progress-custom",
    go: async (page) => {
      await tab("progress")(page);
      await page.locator('[data-act="choosePeriod"]').click();
      await pick(page, '.modal-wrap.open [data-k="custom"]');
      await page.locator(".modal-wrap.open #cfFrom").waitFor();
    },
  },
  {
    name: "progress-phase",
    go: async (page) => {
      await tab("progress")(page);
      await page.locator('[data-act="choosePeriod"]').click();
      await pick(page, '.modal-wrap.open [data-k="new"]');
      await page.locator(".modal-wrap.open #phName").waitFor();
      await pick(page, '.modal-wrap.open [data-t="cut"]');
    },
  },
  { name: "training", go: tab("training") },
  {
    name: "training-analysis",
    fresh: true,
    go: async (page) => {
      await tab("training")(page);
      await page.locator('[data-act="planAnalyze"]').click();
      await page.locator(".modal-wrap.open").waitFor();
    },
  },
  {
    name: "training-plan",
    go: async (page) => {
      await tab("training")(page);
      await page.locator('.section-head [data-act="planEdit"]').click();
      await page.locator(".modal-wrap.open").waitFor();
    },
  },
  {
    name: "training-workout",
    go: async (page) => {
      await tab("training")(page);
      await page.locator('.tpl-card [data-act="tplMenu"]').first().click();
      await pick(page, '.modal-wrap.open [data-k="edit"]');
      await page.locator(".modal-wrap.open .pe-row").first().waitFor();
    },
  },
  {
    name: "training-picker",
    go: async (page) => {
      await tab("training")(page);
      await page.locator('.section-head [data-act="tplNew"]').click();
      await pick(page, '.modal-wrap.open [data-pa="exAdd"]');
      await page.locator(".modal-wrap.open #pkList").waitFor();
    },
  },
  { name: "workout", go: startTemplate },
  {
    name: "workout-set",
    fresh: true,
    go: async (page) => {
      await startTemplate(page);
      await page.locator(".ex-cur .set-row .set-check").first().click();
      await page.locator("#restBox").waitFor();
    },
  },
  { name: "workout-keypad", go: padOn("setW") },
  {
    name: "workout-keypad-next",
    go: async (page) => {
      await padOn("setW")(page);
      if (await page.locator("#numpad.open").count()) await keys(page, "7", "sep", "5", "go");
    },
  },
  {
    name: "workout-keypad-tick",
    fresh: true,
    go: async (page) => {
      await padOn("setB")(page);
      if (await page.locator("#numpad.open").count()) await keys(page, "plus", "go");
    },
  },
  { name: "workout-swipe", go: swipeRow(150) },
  { name: "workout-swipe-delete", go: swipeRow(-60) },
  {
    name: "workout-exmenu",
    fresh: true,
    go: async (page) => {
      await startTemplate(page);
      await page.locator('.ex-cur [data-act="exMenu"]').click();
      await pick(page, ".modal-wrap.open details.am-group summary");
      await page.locator(".modal-wrap.open details[open] .am-children").waitFor();
    },
  },
  {
    name: "workout-setmenu",
    fresh: true,
    go: async (page) => {
      await startTemplate(page);
      await page.locator('.ex-cur [data-act="setMenu"]').first().click();
      await page.locator(".modal-wrap.open .list").waitFor();
    },
  },
  {
    name: "workout-goal",
    go: async (page) => {
      await startTemplate(page);
      await page.locator('.ex-cur [data-act="goalEdit"]').click();
      await page.locator(".modal-wrap.open #geSum").waitFor();
    },
  },
  {
    name: "workout-overview",
    fresh: true,
    go: async (page) => {
      await startTemplate(page);
      await page.locator('[data-act="woMore"]').click();
      await pick(page, '.modal-wrap.open [data-k="ov"]');
      await page.locator(".modal-wrap.open .ov-item").first().waitFor();
    },
  },
  {
    name: "workout-warmup",
    fresh: true,
    go: async (page) => {
      await startTemplate(page);
      await page.locator('.ex-cur [data-act="exMenu"]').click();
      await pick(page, '.modal-wrap.open [data-k="warm"]');
      await page.locator(".ex-cur .set-num.warm").first().waitFor();
      await page.waitForFunction(() => !document.querySelector("#toastRoot")?.children.length);
    },
  },
  {
    name: "workout-plates",
    go: async (page) => {
      await startTemplate(page);
      await page.locator('.ex-cur [data-act="exMenu"]').click();
      await pick(page, ".modal-wrap.open details.am-group summary");
      await pick(page, '.modal-wrap.open [data-k="plates"]');
      await page.locator(".modal-wrap.open .plates-vis").waitFor();
    },
  },
  {
    name: "workout-plates-config",
    go: async (page) => {
      await startTemplate(page);
      await page.locator('.ex-cur [data-act="exMenu"]').click();
      await pick(page, ".modal-wrap.open details.am-group summary");
      await pick(page, '.modal-wrap.open [data-k="plates"]');
      await pick(page, '.modal-wrap.open [data-act="openPlatesCfg"]');
      await page.locator(".modal-wrap.open .plate-pick").waitFor();
    },
  },
  {
    name: "start-sheet",
    fresh: true,
    go: async (page) => {
      await page.locator('[data-act="startSheet"]').click();
      await page.locator('.modal-wrap.open [data-k="cardio"]').waitFor();
    },
  },
  {
    name: "cardio-menu",
    fresh: true,
    go: async (page) => {
      await page.locator('[data-act="startSheet"]').click();
      await pick(page, '.modal-wrap.open [data-k="cardio"]');
      await page.locator('.modal-wrap.open [data-k="__all"]').waitFor();
    },
  },
  { name: "workout-cardio", fresh: true, go: startCardio },
  {
    name: "workout-hiit-setup",
    fresh: true,
    go: async (page) => {
      await startCardio(page);
      await page.locator('[data-act="hiitSetup"]').click();
      await pick(page, '.modal-wrap.open [data-hp="8x1"]');
    },
  },
  { name: "workout-hiit", fresh: true, go: startHiit },
  {
    name: "workout-hiit-paused",
    fresh: true,
    go: async (page) => {
      await startHiit(page);
      await pick(page, '.modal-wrap.open [data-x="skip"]');
      await pick(page, '.modal-wrap.open [data-x="pause"]');
    },
  },
  {
    name: "workout-hiit-pill",
    fresh: true,
    go: async (page) => {
      await startHiit(page);
      await pick(page, ".modal-wrap.open [data-modal-close]");
      await page.locator(".hiit-pill").waitFor();
      await page.waitForFunction(() => !document.querySelector(".modal-wrap"));
    },
  },
  {
    name: "workout-hiit-done",
    fresh: true,
    go: async (page) => {
      await startHiit(page);
      await page.evaluate(() => {
        for (let i = 0; i < 20; i++)
          document.querySelector<HTMLElement>('.modal-wrap.open [data-x="skip"]')?.click();
      });
      await page.locator('.modal-wrap.open [data-x="ok"]').waitFor();
    },
  },
  {
    name: "workout-finish",
    go: async (page) => {
      await startTemplate(page);
      await page.locator('.wo-head [data-act="woFinish"]').click();
      await page
        .locator(".modal-wrap.open .alert, .modal-wrap.open.alert, .modal-wrap.open")
        .first()
        .waitFor();
    },
  },
  {
    name: "workout-summary",
    fresh: true,
    go: async (page) => {
      await startTemplate(page);
      const check = () => page.locator(".ex-cur .set-row:not(.done) .set-check").first().click();
      await check();
      await check();
      await check();
      await page.locator('.wo-head [data-act="woFinish"]').click();
      await pick(page, '.modal-wrap.open [data-x="ok"]');
      await page.locator(".modal-wrap.open .sum-tiles").waitFor();
      await page.waitForFunction(() => !document.querySelector("#toastRoot")?.children.length);
    },
  },
  {
    name: "history",
    go: async (page) => {
      await tab("training")(page);
      await page.locator('[role="tab"]').last().click();
      await page.locator("#workoutHistory .mini-wo").first().waitFor();
    },
  },
  {
    name: "history-more",
    go: async (page) => {
      await tab("training")(page);
      await page.locator('[role="tab"]').last().click();
      await page.locator('[data-act="histMore"]').click();
      await page.locator(".history-month").nth(1).waitFor();
      // Where the click leaves the page depends on timing; compare the opened month from one place.
      await page.waitForFunction(() => !document.querySelector(".revealing"));
      await page.evaluate(() => document.querySelector(".main-col")?.scrollTo({ top: 400 }));
    },
  },
  {
    name: "workout-detail",
    fresh: true,
    go: async (page) => {
      await page.locator('[data-act="openWorkout"]').first().click();
      await page.locator(".modal-wrap.open .tbl").first().waitFor();
    },
  },
  {
    name: "workout-share",
    fresh: true,
    go: async (page) => {
      await page.locator('[data-act="openWorkout"]').first().click();
      await pick(page, '.modal-wrap.open [data-x="share"]');
      await page.locator(".modal-wrap.open .share-prev img").waitFor();
      await page.locator('.modal-wrap.open [data-x="img"]:not([disabled])').waitFor();
    },
  },
  {
    name: "workout-meta",
    fresh: true,
    go: async (page) => {
      await page.locator('[data-act="openWorkout"]').first().click();
      await pick(page, '.modal-wrap.open [data-x="edit"]');
      await pick(page, '.modal-wrap.open [data-k="meta"]');
      await page.locator(".modal-wrap.open #wmName").waitFor();
    },
  },
  {
    name: "workout-deleted",
    go: async (page) => {
      await page.locator('[data-act="openWorkout"]').first().click();
      await pick(page, '.modal-wrap.open [data-x="edit"]');
      await pick(page, '.modal-wrap.open [data-k="del"]');
      await usable(page);
    },
  },
];

const settle = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    const calm = async (last: string, quiet: number): Promise<void> => {
      if (quiet >= 4) return;
      await Promise.all([
        // Endless animations never finish; the shot stills them.
        ...document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY)
          .map((a) => a.finished.catch(() => {})),
        ...[...document.images].map((image) => image.decode().catch(() => {})),
      ]);
      await new Promise((r) => setTimeout(r, 150));
      const seen =
        document.body.innerHTML +
        [...document.querySelectorAll("canvas")].map((c) => c.toDataURL()).join();
      return calm(seen, seen === last ? quiet + 1 : 0);
    };
    await calm("", 0);
  });

async function open(
  browser: Browser,
  base: string,
  view: (typeof views)[number],
  storage: Record<string, string>,
) {
  const context = await browser.newContext({
    viewport: view.viewport,
    hasTouch: view.touch,
    isMobile: view.touch,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    serviceWorkers: "block",
  });
  await context.route(
    (url) => !url.href.startsWith(base),
    (route) =>
      route.request().url().includes("/chart.js@")
        ? route.fulfill({ path: chartJs, contentType: "text/javascript" })
        : route.abort(),
  );
  await context.addInitScript((data: Record<string, string>) => {
    if (sessionStorage.getItem("parity")) return;
    sessionStorage.setItem("parity", "1");
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
  }, storage);
  const page = await context.newPage();
  await page.clock.install({ time: now });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.waitForFunction(
    () =>
      !document.getElementById("launchScreen") && document.querySelector(".tab.active")?.innerHTML,
  );
  return { page, errors };
}

/** 10 weeks of Push/Pull/Legs, body weight and a bulk phase, as the former PWA stored them: the
 * web app takes them over on its first start. Made once by `archive/legacy/tests/lib/beispieldaten.js`
 * at the frozen clock. */
const seed = JSON.parse(readFileSync(resolve(import.meta.dirname, "seed.json"), "utf8"));

const seedOf = (theme: string, design: string, extra: JsonObject = {}) => {
  const data = structuredClone(seed);
  Object.assign(data.colls.meta.settings, { theme, design, ...extra });
  return { "gymlog.v1": JSON.stringify(data) };
};

const shot = async (page: Page) =>
  PNG.sync.read(await page.screenshot({ animations: "disabled", caret: "hide" }));

async function capture(
  browser: Browser,
  base: string,
  view: (typeof views)[number],
  step: Step,
  data: Record<string, string>,
  name: string,
) {
  const { page, errors } = await open(browser, base, view, data);
  await settle(page);
  try {
    await step.go(page);
  } catch (error) {
    // A step that gets stuck leaves a picture of where, and the run goes on with the others.
    await page.screenshot({ path: join(out, `${name}-stuck.png`) }).catch(() => {});
    await page.context().close();
    throw error;
  }
  // The pointer stays where the last click or tap was, now maybe over a chart or a button that
  // moved there: Chromium's synthetic mouse moves after layout changes would show a tooltip or a
  // hover state at random. Park it in a corner.
  await page.mouse.move(1, 1);
  await settle(page);
  if (step.fresh) {
    // The clones paint once in their end state: replayed entrance animations would leave
    // mid-animation anti-aliasing behind again.
    await page.addStyleTag({
      content:
        "*, *::before, *::after { animation: none !important; transition: none !important; }",
    });
    await page.evaluate(() => {
      for (const node of document.querySelectorAll(".tab.active, .modal-wrap.open .modal"))
        node.replaceWith(node.cloneNode(true));
    });
    await settle(page);
  }
  const image = await shot(page);
  await page.context().close();
  return { image, errors };
}

async function compare(
  browser: Browser,
  look: string,
  data: Record<string, string>,
  view: (typeof views)[number],
  step: Step,
) {
  const label = `${look}-${view.name}-${step.name}`;
  const results = await Promise.allSettled(
    (
      [
        [baseUrl, "base"],
        [webUrl, "web"],
      ] as const
    ).map(([url, app]) => capture(browser, url, view, step, data, `${label}-${app}`)),
  );
  const [before, web] = results.map((r) => (r.status === "fulfilled" ? r.value : null));
  const stuck = results.flatMap((r) =>
    r.status === "rejected" ? [String(r.reason).split("\n")[0]] : [],
  );
  if (!web) {
    console.log(`✗ ${label}: stuck – ${stuck.join(" | ")}`);
    return false;
  }
  for (const [name, result] of [
    ["base", before],
    ["web", web],
  ] as const)
    if (result?.errors.length)
      console.log(`  ${label} ${name} errors: ${result.errors.join(" | ")}`);
  // A step for something the base does not have yet only has to reach its view.
  if (!before) {
    if (keep) writeFileSync(join(out, `${label}-web.png`), PNG.sync.write(web.image));
    console.log(`✓ ${label}: new`);
    return true;
  }
  const { width, height } = before.image;
  const diff = new PNG({ width, height });
  const pixels = pixelmatch(before.image.data, web.image.data, diff.data, width, height, {
    threshold: 0,
  });
  if (pixels || keep) writeFileSync(join(out, `${label}-web.png`), PNG.sync.write(web.image));
  if (pixels) {
    writeFileSync(join(out, `${label}-base.png`), PNG.sync.write(before.image));
    writeFileSync(join(out, `${label}-diff.png`), PNG.sync.write(diff));
  }
  console.log(`${pixels ? "✗" : "✓"} ${label}${pixels ? `: ${pixels} px differ` : ""}`);
  return pixels === 0;
}

// The base build: BASE_REF (default origin/main) exported, installed and built outside the repo.
const baseRef = process.env.BASE_REF ?? "origin/main";
const baseDir = mkdtempSync(join(tmpdir(), "trainio-base-"));
execFileSync("tar", ["-x", "-C", baseDir], {
  input: execFileSync("git", ["archive", baseRef], { cwd: root, maxBuffer: 2 ** 30 }),
});
const build = (args: string[], cwd: string) =>
  execFileSync("pnpm", args, { cwd, stdio: ["ignore", "ignore", "inherit"] });
build(["install", "--frozen-lockfile", "--prefer-offline"], baseDir);
build(["exec", "vp", "build"], join(baseDir, "apps/web"));
const servers = await Promise.all([
  serve(join(baseDir, "apps/web/dist")),
  serve(join(root, "apps/web/dist")),
]);
const [baseUrl = "", webUrl = ""] = servers.map(urlOf);
const browser = await chromium.launch({ args: ["--disable-partial-raster"] });
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// KEEP=1 also saves the web screenshot of views that match, e.g. for pull requests.
const keep = Boolean(process.env.KEEP);
const only = process.env.ONLY?.split(",");
const chosen = steps.filter((step) => !only || only.includes(step.name));
// DESIGNS=pure limits the designs.
const designs = process.env.DESIGNS?.split(",") ?? ["pure", "schlicht"];
const looks = designs.flatMap((design) =>
  (["dark", "light"] as const).map((theme) => ({
    design,
    theme,
    label: `${design}-${theme}`,
  })),
);
const jobs = looks.flatMap((look) =>
  views.flatMap((view) =>
    chosen.map(
      (step) => () =>
        compare(browser, look.label, seedOf(look.theme, look.design, step.settings), view, step),
    ),
  ),
);
// Many pages at once starve the browser and time out; a few workers take the jobs in turn.
const results: boolean[] = [];
const worker = async (): Promise<void> => {
  const job = jobs.shift();
  if (!job) return;
  results.push(await job());
  return worker();
};
await Promise.all(
  Array.from({ length: Number(process.env.PARALLEL) || availableParallelism() }, worker),
);
await browser.close();
for (const server of servers) server.close();
rmSync(baseDir, { recursive: true, force: true });
const failed = results.filter((ok) => !ok).length;
if (failed) {
  console.log(`${failed} views differ, see ${out}`);
  process.exit(1);
}
