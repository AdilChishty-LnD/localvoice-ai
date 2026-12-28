# Licences

This lists what the site uses and the terms that come with it. It is not legal advice.

## Models

Visitors download these from Hugging Face. They are not stored in this repository.

| Model | Licence | Commercial use | Source |
| --- | --- | --- | --- |
| Kokoro 82M v1.0 | Apache-2.0 | Allowed | [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), ONNX version by [onnx-community](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) |
| Pocket TTS (Kyutai) | CC-BY-4.0 | Allowed with attribution | [kyutai/pocket-tts](https://huggingface.co/kyutai/pocket-tts), INT8 ONNX version by [KevinAHM](https://huggingface.co/KevinAHM/pocket-tts-onnx) |
| Chatterbox (Colab notebook only) | MIT | Allowed | [resemble-ai/chatterbox](https://github.com/resemble-ai/chatterbox) |

Kyutai's own Pocket TTS page asks people to accept its conditions of use before downloading. The ONNX conversion used here can be downloaded without that step. Read Kyutai's conditions before you publish, and follow them. Cloning someone without their consent is not acceptable use of this site.

## Voices in the shared library

| Voices | Terms |
| --- | --- |
| Kokoro voices | Part of the Kokoro release, Apache-2.0 |
| Donor 3973, 4b70, 4b13, 29da | CC0. Volunteers donated these recordings for voice cloning through the [Unmute Voice Donation Project](https://unmute.sh/voice-donation). The files come from [kyutai/tts-voices](https://huggingface.co/kyutai/tts-voices), `voice-donations/*_enhanced.wav` |
| Sarah | Recorded for this site by the speaker, who gave written consent on 29 December 2026 to cloning, use by anyone with the link, and public download. No open licence is granted for the recording itself |

The files in `frontend/public/voices/previews/` were generated with this app.

## Code inside the website

| Component | Licence |
| --- | --- |
| React, Tailwind CSS, Vite | MIT |
| ONNX Runtime Web | MIT |
| Lucide icons | ISC |
| Instrument Sans font | SIL Open Font License 1.1 |
| lamejs (MP3 encoder) | LGPL-3.0 |
| phonemizer.js | Apache-2.0, but it contains a compiled copy of eSpeak NG, which is **GPL-3.0-or-later** |
| `src/engines/phonemize.ts` | Adapted from [kokoro.js](https://github.com/hexgrad/kokoro), Apache-2.0 |
| `src/engines/pocket.ts` | Follows the [pocket-tts-web](https://huggingface.co/spaces/KevinAHM/pocket-tts-web) worker, Apache-2.0 |

**What eSpeak NG means for you.** Because the published site includes GPL code, treat the site as a whole as GPL-3.0-or-later and keep its source available. A public repository does that. If you want to build a closed-source product from this code, get advice first or replace the phonemizer.
