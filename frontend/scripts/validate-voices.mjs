// Checks public/voices/voices.json before every deployment, so a mistake in the shared
// library stops the build and never reaches visitors.
import { existsSync, readFileSync, statSync } from "node:fs";

const dir = new URL("../public/voices/", import.meta.url);
const library = JSON.parse(readFileSync(new URL("voices.json", dir), "utf8"));
const pinned = JSON.parse(readFileSync(new URL("../src/config/model-assets.json", import.meta.url), "utf8"));
const problems = [];
const seen = new Set();

for (const v of library.voices) {
  const fail = (text) => problems.push(`${v.voice_id ?? "(no voice_id)"}: ${text}`);
  for (const key of ["voice_id", "display_name", "description", "model_id", "model_version", "language", "voice_type", "availability"]) {
    if (typeof v[key] !== "string" || !v[key]) fail(`"${key}" is missing`);
  }
  if (seen.has(v.voice_id)) fail("this voice_id is used twice");
  seen.add(v.voice_id);
  if (!["available", "awaiting-reference", "disabled"].includes(v.availability)) fail("unknown availability");
  if (!["kokoro-82m", "pocket-tts"].includes(v.model_id)) fail("unknown model_id");
  for (const key of ["reference_audio", "preview_audio"]) {
    if (v[key] && !existsSync(new URL(v[key], dir))) fail(`${key} file not found: public/voices/${v[key]}`);
  }
  if (v.availability !== "available") continue;
  if (!v.license || !v.source || !v.consent) fail("license, source and consent must be filled in before publishing");
  if (v.voice_type === "built-in") {
    if (!pinned.kokoro.files[`voices/${v.engine_voice}.bin`]) fail(`unknown Kokoro voice: ${v.engine_voice}`);
  } else if (!v.reference_audio) {
    fail("a cloned voice needs reference_audio");
  } else if (v.model_id !== "pocket-tts") {
    fail("cloned voices must use pocket-tts");
  } else if (existsSync(new URL(v.reference_audio, dir)) && statSync(new URL(v.reference_audio, dir)).size > 5e6) {
    fail("reference_audio is over 5 MB. Use a 10 to 20 second clip");
  }
}
const fallback = library.voices.find((v) => v.voice_id === library.fallback_voice_id);
if (fallback?.availability !== "available") problems.push("fallback_voice_id must name an available voice");
if (!seen.has(library.default_voice_id)) problems.push("default_voice_id does not match any voice");

if (problems.length) {
  console.error("The voice library has problems:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`Voice library OK: ${library.voices.length} voices`);
