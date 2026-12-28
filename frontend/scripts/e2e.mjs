// Acceptance test in a real browser, as a new visitor. Needs Chrome installed.
//   npm run build && npm run test:e2e              tests dist/ on a GitHub Pages look-alike
//   npm run test:e2e -- https://you.github.io/x/   tests the live site
// It downloads both models for real: Pocket TTS (146 MB) and Kokoro (92 MB).
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { startServer } from "./pages-server.mjs";

const args = process.argv.slice(2);
const live = args.find((a) => a.startsWith("http"));
const server = live ? null : await startServer();
const url = live ? live.replace(/\/?$/, "/") : server.url;
const profile = mkdtempSync(join(tmpdir(), "localvoice-e2e-"));
const options = { channel: "chrome", headless: true, acceptDownloads: true, args: ["--mute-audio"] };

const problems = [];
const hosts = new Set();
let failed = false;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failed = true;
};
const watch = (page) => {
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text().slice(0, 200)));
};
const editor = (page) => page.getByLabel("Text to read aloud");
const generate = async (page, text) => {
  await editor(page).fill(text);
  await page.getByRole("button", { name: "Generate" }).click();
  await page.getByTestId("player").waitFor({ timeout: 180_000 });
};
const save = async (page, format) => {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: format }).click()]);
  return readFileSync(await file.path());
};
/** Loudness of a WAV body, to prove it holds sound and not just the right number of bytes. */
const rms = (wav) => {
  let sum = 0;
  const n = (wav.length - 44) >> 1;
  for (let i = 0; i < n; i++) sum += (wav.readInt16LE(44 + i * 2) / 32768) ** 2;
  return Math.sqrt(sum / n);
};

const context = await chromium.launchPersistentContext(profile, options);
try {
  const page = context.pages()[0];
  watch(page);
  context.on("request", (r) => r.url().startsWith("http") && hosts.add(new URL(r.url()).host));

  await page.goto(url);
  await page.getByRole("heading", { level: 1 }).waitFor();
  check("A new visitor can open the site", true, url);
  check("Multi-threading is enabled", await page.evaluate(() => crossOriginIsolated));

  await page.goto(`${url}#/speech`);
  const ready = async (model) => {
    const status = page.getByTestId("engine-ready").filter({ hasText: model });
    await status.waitFor({ timeout: 300_000 });
    return (await status.innerText()).replace(/\s+/g, " ");
  };
  check("The default voice's model downloads and loads", true, await ready("Pocket"));
  const chosen = await page.locator("#voice").evaluate((el) => el.selectedOptions[0].textContent.trim());
  check("Sarah is the default voice", /^Sarah(?! \(Kokoro)/.test(chosen), chosen);

  // Guards against text that is present but the same colour as its background.
  const lightness = await editor(page).evaluate((el) => {
    const c = document.createElement("canvas").getContext("2d");
    c.fillStyle = getComputedStyle(el).color;
    c.fillRect(0, 0, 1, 1);
    return Math.min(...c.getImageData(0, 0, 1, 1).data.slice(0, 3));
  });
  check("Typed text is readable on the dark editor", lightness > 180, `darkest channel ${lightness}`);

  await generate(page, "Hello, this is Sarah reading a test sentence.");
  const sarah = await save(page, "WAV");
  check("Sarah generates speech", sarah.length > 48000 && rms(sarah) > 0.02, `${((sarah.length - 44) / 48000).toFixed(1)} s`);

  await page.goto(`${url}#/voices`);
  await page.locator('[data-voice="kokoro-af-heart"]').getByRole("button", { name: "Use voice" }).click();
  await page.goto(`${url}#/speech`);
  await page.getByRole("button", { name: "Download model" }).last().click();
  check("A built-in voice's model downloads and loads", true, await ready("Kokoro"));

  await generate(page, "Hello from the acceptance test. This is the second sentence.");
  const wav = await save(page, "WAV");
  const seconds = (wav.length - 44) / 48000;
  check("Real speech is generated", seconds > 2 && seconds < 10 && rms(wav) > 0.02, `${seconds.toFixed(1)} s, loudness ${rms(wav).toFixed(3)}`);
  check("WAV downloads", wav.toString("ascii", 0, 4) === "RIFF" && wav.readUInt32LE(40) === wav.length - 44);
  const mp3 = await save(page, "MP3");
  check("MP3 downloads", mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0, `${mp3.length} bytes`);

  // autoPlay may already have started, so press Play only if needed.
  const play = page.getByTestId("player").getByRole("button", { name: "Play", exact: true });
  if (await play.isVisible()) await play.click();
  await page.waitForFunction(() => document.querySelector("audio").currentTime > 0.3, null, { timeout: 5000 });
  check("Audio plays", true);

  const long = Array.from({ length: 6 }, (_, i) => `This is paragraph number ${i + 1} of a longer script. It has two sentences.`).join("\n\n");
  await generate(page, long);
  const longWav = await save(page, "WAV");
  check("Long text is generated in parts and joined", (longWav.length - 44) / 48000 > 18, `${((longWav.length - 44) / 48000).toFixed(1)} s`);

  await editor(page).fill("Stop test. ".repeat(80));
  await page.getByRole("button", { name: "Generate" }).click();
  await page.getByRole("button", { name: "Stop" }).click();
  await page.getByRole("button", { name: "Continue" }).waitFor({ timeout: 8000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByTestId("player").waitFor({ timeout: 180_000 });
  check("Stop reacts within seconds, and Continue finishes the job", true);

  await page.goto(`${url}#/voices`);
  const cards = await page.locator("[data-voice]").count();
  check("Shared voices are listed", cards > 20, `${cards} voices`);

  // Another person: separate browser session, same site.
  const secondBrowser = await chromium.launch({ channel: "chrome", headless: true });
  const other = await secondBrowser.newPage();
  await other.goto(`${url}#/history`);
  await other.getByText("Nothing here yet.").waitFor({ timeout: 20_000 });
  await other.goto(`${url}#/voices`);
  await other.locator("[data-voice]").first().waitFor();
  check("A second visitor sees the same voices and none of the first visitor's history", (await other.locator("[data-voice]").count()) === cards);
  await secondBrowser.close();

  await page.locator('[data-voice="donor-3973"]').getByRole("button", { name: "Use voice" }).click();
  await page.goto(`${url}#/speech`);
  await ready("Pocket");
  await generate(page, "This sentence uses a cloned voice.");
  const cloned = await save(page, "WAV");
  check("Voice cloning generates speech", cloned.length > 48000 && rms(cloned) > 0.02, `${((cloned.length - 44) / 48000).toFixed(1)} s`);

  await page.goto(`${url}#/voices`);
  await page.getByLabel("Voice name").fill("My test voice");
  await page.getByLabel("Recording").setInputFiles({ name: "notes.wav", mimeType: "audio/wav", buffer: Buffer.from("not audio") });
  await page.getByLabel(/This is my voice/).check();
  await page.getByRole("button", { name: "Add private voice" }).click();
  await page.getByText("could not be read as audio").waitFor();
  check("An invalid upload is rejected", true);
  await page.getByLabel("Recording").setInputFiles(fileURLToPath(new URL("../public/voices/donor-4b13.wav", import.meta.url)));
  await page.getByRole("button", { name: "Add private voice" }).click();
  await page.getByText("is saved and selected").waitFor();
  await page.goto(`${url}#/speech`);
  await generate(page, "This is my own private voice.");
  check("A private voice can be added and used", true);

  await context.setOffline(true);
  server?.close();
  await page.goto(`${url}#/speech`);
  await page.reload();
  await page.getByTestId("engine-ready").waitFor({ timeout: 60_000 });
  await generate(page, "This was generated without a connection.");
  check("Works offline after the first download", true);

  const own = new URL(url).host;
  const outside = [...hosts].filter((h) => h !== own && !/(^|\.)(huggingface\.co|hf\.co)$/.test(h));
  check("Contacts no host except this site and the model host", outside.length === 0, [...hosts].join(", "));
  check("No errors in the browser console", problems.length === 0, problems.join(" | "));
} catch (error) {
  check("Test run finished", false, error.message.split("\n")[0]);
  const text = await context.pages()[0]?.locator("main").innerText().catch(() => "");
  if (text) console.log(text.slice(0, 600));
} finally {
  await context.close();
  server?.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(failed ? 1 : 0);
