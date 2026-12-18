import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright";

// A device that ran the former PWA (archive/legacy/) gets the web build at the same address: the web worker takes over and
// works offline.
const repo = resolve(import.meta.dirname, "../../..");
const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

let dir = join(repo, "archive/legacy");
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
await new Promise<Server>((done) => server.listen(0, "127.0.0.1", () => done(server)));
const address = server.address();
const url = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}/`;

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
const isWeb = () => Boolean(document.querySelector("#root > *"));

await page.goto(url);
await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
assert.equal(await page.evaluate(isWeb), false, "legacy runs first");

dir = join(repo, "apps/web/dist");
await page.reload();
await page.waitForFunction(isWeb);
await page.waitForFunction(async () =>
  (await caches.keys()).every((k) => k.startsWith("trainio-")),
);

await context.setOffline(true);
await page.reload();
await page.waitForFunction(isWeb);
console.log("worker: legacy's worker hands over to the web app, which then starts offline");

await browser.close();
server.close();
