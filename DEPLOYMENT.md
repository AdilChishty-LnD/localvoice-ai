# Publish LocalVoice

You do this once. Later changes deploy by themselves.

## First deployment

1. On GitHub, create a new **public** repository, for example `localvoice-ai`. GitHub Pages is free only for public repositories.
2. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Push this folder (the one that contains `frontend` and `.github`) to the `main` branch:

   ```sh
   git init -b main
   git add .
   git commit -m "LocalVoice AI"
   git remote add origin https://github.com/YOUR-NAME/localvoice-ai.git
   git push -u origin main
   ```

   Do not use the website's file upload. It is easy to miss the hidden `.github` folder that way.
4. Open the **Actions** tab and wait for "Deploy to GitHub Pages" to finish.
5. Your address is `https://YOUR-NAME.github.io/localvoice-ai/`. It is also shown in **Settings > Pages**.

If the first run fails at the deploy step, Pages was not switched on yet. Do step 2, then choose **Re-run all jobs**.

## Check the live site

```sh
cd frontend
npm ci
npm run test:e2e -- https://YOUR-NAME.github.io/localvoice-ai/ --clone
```

This opens the site in Chrome as a new visitor, generates speech, downloads it, clones a voice and repeats a generation offline. Also open the link on a second device, because the test covers only one computer.

## Share it

Text you can send to your department:

> You can turn text into speech here: https://YOUR-NAME.github.io/localvoice-ai/
>
> Open it in Chrome or Edge. The first visit downloads a 92 MB voice model, so use Wi-Fi. After that it also works offline. You need no account, and your text stays on your computer.
>
> Choose "Text to Speech", type your text, pick a voice and press Generate. You can download the result as WAV or MP3.

## Update it

Push any change to `main`. The workflow checks the voice library, runs the tests, builds and deploys. If a check fails, the live site stays as it was. Visitors get the new version the next time they open or reload the page.

## Add the Sarah voice

You need a recording of a speaker who has agreed to three things: being cloned, everyone with the link being able to use the voice, and the recording itself being publicly downloadable. Audio made with ElevenLabs is not a substitute. Check ElevenLabs' terms and the rights to the voice before you use any of it.

1. Prepare 10 to 20 seconds of clear speech by one person, without music or noise. Save it as a WAV under 5 MB.
2. Put it at `frontend/public/voices/sarah.wav`.
3. In `frontend/public/voices/voices.json`, change these fields in the `sarah` entry:

   ```json
   "description": "Cloned from an authorised recording.",
   "reference_audio": "sarah.wav",
   "availability": "available",
   "license": "Used with the speaker's permission",
   "source": "Recorded by the department",
   "consent": "Written consent held by NAME, dated DATE"
   ```

4. Push to `main`.

Sarah then becomes the default voice for everyone who has not chosen another one. The default model changes from Kokoro to Pocket TTS, which is a larger download (146 MB) and slower. To keep Kokoro as the default, set `default_voice_id` to `kokoro-af-heart`.

`preview_audio` can stay `null`. To add a preview, generate a sentence on the site, download the MP3, save it in `frontend/public/voices/previews/` and enter its path.

Git keeps old files in its history. If a speaker withdraws consent, set the entry to `"disabled"`, delete the file, and also [remove it from the repository history](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Copies that others already downloaded cannot be recalled.

## Other voices

Every voice is one entry in `voices.json`. Copy an existing cloned voice, give it a new `voice_id`, and fill in `license`, `source` and `consent`. The build refuses an available voice without them.

## If your network blocks Hugging Face

Copy the files listed in `frontend/src/config/model-assets.json` to a web server that allows cross-origin requests. Keep the layout `/{repo}/resolve/{revision}/{path}`. Then set `VITE_MODEL_HOST` to that server's address in the build step of `.github/workflows/deploy.yml`.

## Limits of the free services

- **GitHub Pages:** sites up to 1 GB and a soft limit of 100 GB of traffic a month. This site is far smaller, and model downloads do not count because they come from Hugging Face.
- **Hugging Face:** limits download requests per network address. At the time of writing the limit is 3,000 file requests in 5 minutes, and a new visitor needs about 3 for Kokoro or 8 for cloning. It gives no uptime guarantee, but visitors who already have the model are not affected by an outage.
