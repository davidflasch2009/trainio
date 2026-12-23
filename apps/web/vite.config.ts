import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite-plus";

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesIn(join(dir, e.name)) : [join(dir, e.name)],
  );

/** Emits `sw.js` (see there) with every file of the build to cache, named after their content. */
function serviceWorker(): Plugin {
  let publicDir = "";
  return {
    name: "service-worker",
    apply: "build",
    configResolved: (config) => void (publicDir = config.publicDir),
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const hash = createHash("sha256");
        const files = Object.values(bundle).map((out) => {
          hash.update(out.type === "chunk" ? out.code : out.source);
          return out.fileName;
        });
        for (const file of filesIn(publicDir)) {
          hash.update(readFileSync(file));
          files.push(relative(publicDir, file).replaceAll("\\", "/"));
        }
        const assets = ["./", ...files.map((f) => `./${f}`)];
        const head = `self.ASSETS = ${JSON.stringify(assets)};\nself.CACHE = "trainio-${hash.digest("hex").slice(0, 12)}";\n`;
        const source = head + readFileSync(join(import.meta.dirname, "sw.js"), "utf8");
        this.emitFile({ type: "asset", fileName: "sw.js", source });
      },
    },
  };
}

/** Everything in one HTML file: the phone app shows it from inside the app, without a server. */
function oneFile(): Plugin {
  let publicDir = "";
  return {
    name: "one-file",
    apply: "build",
    configResolved: (config) => void (publicDir = config.publicDir),
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const page = bundle["index.html"];
        const entry = Object.values(bundle).find((out) => out.type === "chunk" && out.isEntry);
        if (page?.type !== "asset" || entry?.type !== "chunk") throw new Error("No page to inline");
        const icon = `data:image/png;base64,${readFileSync(join(publicDir, "icons/icon-192.png"), "base64")}`;
        const html = String(page.source)
          .replace(/<script type="module"[^>]*><\/script>/, "")
          .replaceAll(/\s*<link rel="(?:manifest|apple-touch-icon|icon|modulepreload)"[^>]*>/g, "")
          .replaceAll(
            /<link rel="stylesheet" href="(?:\.\/)?(css\/[^"]+)"[^>]*>/g,
            (_tag, file: string) => `<style>${readFileSync(join(publicDir, file), "utf8")}</style>`,
          )
          .replace(
            "</body>",
            () =>
              `<script type="module">${entry.code.replaceAll(/<(?=!--|\/?script)/gi, "\\x3C")}</script></body>`,
          )
          .replaceAll("icons/icon-192.png", icon);
        for (const file of Object.keys(bundle)) delete bundle[file];
        this.emitFile({ type: "asset", fileName: "web.html", source: html });
      },
    },
  };
}

export default defineConfig(({ mode }) =>
  mode === "phone"
    ? {
        base: "./",
        plugins: [react(), oneFile()],
        build: {
          outDir: "../mobile/assets/web",
          emptyOutDir: false,
          copyPublicDir: false,
          rolldownOptions: { output: { codeSplitting: false } },
        },
      }
    : {
        base: "./",
        plugins: [react(), serviceWorker()],
        server: { port: 5190, strictPort: true },
      },
);
