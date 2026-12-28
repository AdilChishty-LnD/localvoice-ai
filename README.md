# LocalVoice AI

A text to speech website that runs entirely in the visitor's browser. You publish it once on GitHub Pages and share the link. Visitors need no account, API key or installation.

## What it does

- Reads text aloud with 28 built-in English voices (Kokoro 82M).
- Clones voices from a short recording (Pocket TTS). English and German work well. Spanish, Italian and Portuguese are experimental: test recordings contained mispronounced words, so listen before you use them.
- Offers one shared voice library that everyone sees and only the repository owner can change.
- Lets visitors clone a private voice that stays in their own browser.
- Splits long text into parts, retries failed parts and joins the result.
- Exports WAV and MP3, and keeps a local history.
- Works offline once a model has been downloaded.

## What it does not do

- **It does not include the ElevenLabs "Sarah" voice.** An ElevenLabs voice ID is a label, not a model. The library holds a place for Sarah that stays disabled until you add an authorised recording ([how to](DEPLOYMENT.md#add-the-sarah-voice)). The result will be a clone made by Pocket TTS, not ElevenLabs' own voice.
- **It has no live cloud mode.** Colab's free tier does not allow a notebook to be driven mainly from another website. The optional [notebook](cloud/LocalVoice_Colab.ipynb) is used inside Colab, and the finished WAV can be added to the site's history. This notebook has not been run on Colab yet.
- **It cannot promise a speed.** On the development laptop (Intel Core Ultra 5 225U), speech took about as long to generate as to play, and cloned voices up to twice as long. Phones and older computers will be slower.
- **Speed control works only with Kokoro voices.** Pocket TTS has no such setting.

## Requirements for visitors

A current version of Chrome, Edge, Firefox or Safari, and a one-time download: 92 MB for the built-in voices, 146 MB for each cloning language. Only Chrome has been tested so far.

The network must allow `huggingface.co` and `hf.co`, which host the model files.

## Work on it

You need Node.js 22 or later.

```sh
cd frontend
npm ci
npm run dev            # development server
npm test               # unit tests
npm run check:voices   # validates the shared voice library
npm run build          # type check and production build into dist/
npm run test:e2e       # acceptance test in Chrome (add "-- --clone" to include cloning)
```

| Path | Contents |
| --- | --- |
| `frontend/public/voices/voices.json` | The shared voice library |
| `frontend/src/engines/` | Speech models, model download and cache, web worker |
| `frontend/src/services/` | Generation queue, text splitting, audio, device detection |
| `frontend/src/config/` | Model list and pinned file hashes |
| `frontend/public/sw.js` | Offline support and multi-threading headers |
| `cloud/` | Optional Colab notebook |
| `docs/MODEL_EVALUATION.md` | Why these models were chosen |

See [DEPLOYMENT.md](DEPLOYMENT.md) to publish the site and [LICENSES.md](LICENSES.md) for the terms of the models, voices and libraries.
