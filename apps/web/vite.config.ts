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

export default defineConfig({
  base: "./",
  plugins: [react(), serviceWorker()],
  server: { port: 5190, strictPort: true },
});
