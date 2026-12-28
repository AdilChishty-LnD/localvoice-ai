import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { setUpServiceWorker } from "./services/serviceWorker";
import { studio } from "./services/studio";

const root = createRoot(document.getElementById("root")!);
root.render(<p className="p-8 text-soft">Starting LocalVoice…</p>);

if (await setUpServiceWorker()) {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  void studio.start();
}
