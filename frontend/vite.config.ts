import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const modelHost = process.env.VITE_MODEL_HOST || "https://huggingface.co";
// Hugging Face redirects downloads to its CDN hosts under these two domains.
const connectSrc = ["'self'", modelHost, "https://*.huggingface.co", "https://*.hf.co"].join(" ");

/** Fills in sw.js after the build, and publishes the Colab notebook next to the site. */
function finishSite(): Plugin {
  return {
    name: "localvoice-finish-site",
    apply: "build",
    closeBundle() {
      const dist = join(root, "dist");
      mkdirSync(join(dist, "cloud"), { recursive: true });
      copyFileSync(join(root, "../cloud/LocalVoice_Colab.ipynb"), join(dist, "cloud/LocalVoice_Colab.ipynb"));

      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const path = join(dir, name);
          if (statSync(path).isDirectory()) walk(path);
          else files.push(relative(dist, path).split(sep).join("/"));
        }
      };
      walk(dist);
      // The ONNX Runtime binaries are 15-28 MB and only one is needed, so they are cached on first use.
      const shell = files.filter((f) => f !== "sw.js" && !f.endsWith(".wasm") && !f.endsWith(".ipynb")).sort();
      const hash = createHash("sha256");
      for (const f of shell) hash.update(f).update(readFileSync(join(dist, f)));
      const sw = readFileSync(join(dist, "sw.js"), "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace("self.__PRECACHE__ || []", JSON.stringify(shell.map((f) => `./${f}`)))
        .replace("__CONNECT_SRC__", connectSrc);
      writeFileSync(join(dist, "sw.js"), sw);
    },
  };
}

const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  // Relative paths work under any GitHub Pages address, whatever the repository is called.
  base: "./",
  plugins: [react(), tailwindcss(), finishSite()],
  resolve: { conditions: ["onnxruntime-web-use-extern-wasm", "module", "browser", "development|production"] },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  server: { headers: isolation },
});
