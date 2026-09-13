import ReactDOM from "react-dom/client";

import App from "./App";

import "./index.css";
import "./styles/Polish.css";

import { HashRouter } from "react-router-dom";
import { initBrowserElectronBridge } from "./services/browserElectronBridge";

// Initialize browser bridge for web mode if running outside Electron
initBrowserElectronBridge();

ReactDOM.createRoot(
  document.getElementById("root")
).render(
  <HashRouter>
    <App />
  </HashRouter>
);
