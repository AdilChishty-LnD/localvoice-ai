import { MODELS } from "../config/models";

const repository = import.meta.env.VITE_REPOSITORY as string | undefined;

export function About() {
  return (
    <article className="max-w-prose [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1.5 [&_p]:mt-2 [&_p]:text-soft [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-soft">
      <h1 className="text-2xl font-semibold tracking-tight">About LocalVoice</h1>
      <p>
        LocalVoice is a free text to speech studio. The voice models run inside your browser, so there is no speech server,
        account or usage limit. Speed depends on your device.
      </p>

      <h2>Privacy</h2>
      <ul>
        <li>In local mode, your text, recordings and private voices stay in this browser. They are not sent anywhere.</li>
        <li>There are no analytics, trackers or cookies.</li>
        <li>
          Voice models download from Hugging Face the first time you use them. Hugging Face and GitHub, which hosts this site,
          can see your IP address, as with any website. They do not receive your text.
        </li>
        <li>Google Colab mode is separate and optional. Anything you put in the notebook goes to Google.</li>
        <li>Anyone who can use this browser profile can see your history. Clear it on shared computers.</li>
      </ul>

      <h2>Shared voices are public</h2>
      <p>
        The shared library, including the original recordings of cloned voices, can be downloaded by anyone who opens this
        site. The maintainer publishes a recording only when its speaker has agreed to that.
      </p>

      <h2>About the Sarah voice</h2>
      <p>
        The library has a place reserved for Sarah. The ElevenLabs voice ID stored with it is only a label and gives no access
        to ElevenLabs' voice. Sarah becomes available when the maintainer adds an authorised recording. The Kokoro voice that
        is also called Sarah is a different voice.
      </p>

      <h2>Use it responsibly</h2>
      <p>
        Clone only your own voice or that of someone who has agreed. Do not use generated speech to impersonate or mislead
        anyone, and tell listeners when a voice is generated.
      </p>

      <h2>Models</h2>
      <ul>
        {Object.values(MODELS).map((m) => (
          <li key={m.id}>
            <a className="link" href={m.url} target="_blank" rel="noreferrer">
              {m.name}
            </a>{" "}
            ({m.license}). {m.summary}
          </li>
        ))}
      </ul>
      <p>
        Pocket TTS is by Kyutai, in an ONNX conversion by KevinAHM. Donor voices come from the Unmute Voice Donation Project
        (CC0).
        {repository && (
          <>
            {" "}
            The full list is in the{" "}
            <a className="link" href={`https://github.com/${repository}/blob/main/LICENSES.md`} target="_blank" rel="noreferrer">
              licence notes
            </a>
            .
          </>
        )}
      </p>
    </article>
  );
}
