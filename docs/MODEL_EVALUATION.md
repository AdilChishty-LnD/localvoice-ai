# Model evaluation

Checked on 28 December 2026 against the published model files, not only their descriptions.

## Decision

- **Kokoro 82M** for built-in voices.
- **Pocket TTS** for cloned voices. Cloning in the browser works, so no server is needed.

## Models considered

| Model | Clones voices | Smallest practical browser download | Licence | Result |
| --- | --- | --- | --- | --- |
| Kokoro 82M | No | 92 MB (INT8, WASM), 326 MB (WebGPU) | Apache-2.0 | Used |
| Pocket TTS | Yes | 146 MB per language (INT8, WASM) | CC-BY-4.0 | Used |
| Chatterbox Turbo | Yes | About 560 MB (4-bit, 16-bit float) | MIT | Rejected for the browser: four times the download and needs a capable GPU. Not tested here |
| XTTS-v2 | Yes | No browser version evaluated | Coqui Public Model License, which is non-commercial | Rejected on licence |

## Interfaces verified

**Kokoro** takes `input_ids`, `style` and `speed`, and returns a 24 kHz `waveform`. It accepts at most 510 phoneme tokens. The official kokoro.js library cuts off anything longer without a message, so this app has its own engine that splits the text.

**Pocket TTS** is five ONNX files run in a loop: voice encoder, text conditioner, language model, flow network and audio decoder. The language model's attention cache is fixed at 1,000 positions, about 49 MB for each prepared voice, and is copied on every step. This is the main limit on its speed.

## Measurements

Intel Core Ultra 5 225U laptop, 24 GB memory, integrated Intel graphics, Chrome. Figures are seconds of speech produced per second of work, for one sentence after a warm-up. They come from a few short runs and vary with what else the computer is doing.

| Engine | Speed |
| --- | --- |
| Kokoro, WASM, 4 threads | 0.65 to 1.0 |
| Kokoro, WASM, 2 threads | 0.55 to 0.65 |
| Kokoro, WebGPU | 1.0 |
| Pocket TTS, WASM, 4 threads | 0.75 to 0.9 |
| Pocket TTS, WASM, 1 thread | 0.55 |

The first sentence with a cloned voice takes a few seconds longer, while the recording is analysed.

WebGPU did not help on integrated Intel graphics, so the automatic setting uses it only on other graphics processors. That choice has not been measured on NVIDIA, AMD or Apple hardware. Visitors can override it in Settings.

## Intelligibility check

Generated speech was transcribed with Whisper and compared with the input text. This was a small check: one sentence for each English voice, and three sentences with two cloned voices for each other language. All voices use English-speaking reference recordings.

| Language | Result |
| --- | --- |
| English | All 28 Kokoro voices and all 4 cloned voices were transcribed correctly |
| German | Correct, apart from one missed article |
| Spanish, Italian, Portuguese | Mostly understood, with several wrong words. Marked experimental on the site |

Whisper also makes mistakes, more so outside English, so have a native speaker listen before relying on these languages.

## Hosting

| Option | Finding |
| --- | --- |
| Hugging Face | Used. Free, allows cross-origin requests, supports resuming, and files can be pinned to an exact revision |
| GitHub Pages | Files must be under 100 MB and the site under 1 GB. Would work for Kokoro INT8, but uses up the site's traffic allowance |
| GitHub Releases | Not usable. Downloads carry no cross-origin header, so browsers block them |

Every model file is pinned by revision and size, and the large ones by SHA-256. The app rejects a file that does not match.

## Multi-threading on GitHub Pages

Browsers allow multi-threaded WebAssembly only on pages with two special headers, which GitHub Pages cannot send. The service worker adds them. This needs one automatic reload on the first visit. If a browser blocks service workers, the app runs on one thread.

## Cloud mode

The usual way to connect a website to Colab is a tunnel. [Colab's rules](https://research.google.com/colaboratory/faq.html) for free runtimes prohibit "bypassing the notebook UI to interact primarily via a web UI" and say such sessions may be ended without warning. The site therefore does not connect to Colab.
