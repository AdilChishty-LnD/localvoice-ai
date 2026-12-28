// Regenerates src/config/model-assets.json: exact revision, size and SHA-256 of
// every model file the app may download. Run only when upgrading a model:
//   node scripts/pin-models.mjs
import { writeFile } from "node:fs/promises";

const KOKORO = "onnx-community/Kokoro-82M-v1.0-ONNX";
const POCKET = "KevinAHM/pocket-tts-onnx";
const POCKET_LANGS = ["english_2026-04", "german", "italian", "portuguese", "spanish"];

async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function repo(id, dirs, keep) {
  const { sha } = await json(`https://huggingface.co/api/models/${id}`);
  const trees = await Promise.all(
    dirs.map((d) => json(`https://huggingface.co/api/models/${id}/tree/${sha}/${d}`)),
  );
  const files = {};
  for (const f of trees.flat()) {
    if (f.type !== "file" || !keep(f.path)) continue;
    // Small non-LFS files have no SHA-256 in the API; size is still checked.
    files[f.path] = f.lfs ? { size: f.size, sha256: f.lfs.oid } : { size: f.size };
  }
  return { repo: id, revision: sha, files };
}

const [kokoro, pocket] = await Promise.all([
  repo(
    KOKORO,
    ["", "onnx", "voices"],
    (p) => p === "tokenizer.json" || /onnx\/model(_quantized)?\.onnx$/.test(p) || /voices\/[ab][fm]_/.test(p),
  ),
  repo(
    POCKET,
    POCKET_LANGS.map((l) => `onnx/${l}`),
    (p) => /_int8\.onnx$|bundle\.json$|tokenizer\.model$|\.npy$/.test(p),
  ),
]);

await writeFile(
  new URL("../src/config/model-assets.json", import.meta.url),
  JSON.stringify({ kokoro, pocket }, null, 1) + "\n",
);
console.log(`Pinned ${Object.keys(kokoro.files).length} Kokoro and ${Object.keys(pocket.files).length} Pocket files`);
