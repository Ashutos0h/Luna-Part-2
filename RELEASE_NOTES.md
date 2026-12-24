# Luna v1.0.0 — Release Notes

## Highlights
- **Local-First Desktop AI Assistant:** Private offline chat powered by Ollama (`qwen2.5:3b` default, `qwen2.5:1.5b`, `llama3`, `mistral`, `deepseek-r1:7b`), plus an Express + Vite web preview server (`http://localhost:3000`).
- **Faster Local Streaming & Warm-Up:**
  - Enabled live NDJSON token streaming (`stream: true`) and `AbortController` cancellation in the web preview server (`server.ts`) and browser bridge (`browserElectronBridge.js`), eliminating artificial word delays.
  - Aligned `num_ctx` (`4096`) across preload, intent routing, and chat modes in `electron/main.js` and added startup model warm-up in `server.ts` to avoid multi-second `llama-server` restarts.
- **Improved Accuracy & Intent Routing:**
  - Injected the active Ollama model name into system prompts so Luna truthfully identifies its active model (e.g., `qwen2.5:3b`).
  - Passed the current date to the semantic intent router (`electron/intentRouter.js` + `electron/main.js`) and expanded bypass guardrails so recent (`2025+`) and winner queries (`"who won..."`) route to browser web search instead of guessing offline.
- **UI & Stability Fixes:**
  - Fixed React 19 parent state-update-in-render warning during real-time theme switching in `src/pages/Setting.jsx`.
  - Expanded the Automatic Memory switch hit target in `src/styles/Privacy.css`.
  - Aligned Electron dev URL with Vite/Express (`http://localhost:3000` default) and hid web-only `/api/download/*` links when running inside the Electron desktop app.

## System Requirements & Notes
- **OS:** Windows 10 / 11 (x64)
- **Local AI Runtime:** [Ollama](https://ollama.com) installed (or auto-installed during Setup) with `qwen2.5:3b` pulled (`ollama pull qwen2.5:3b`). For slower CPUs/iGPUs, `qwen2.5:1.5b` is selectable in Settings.
- **Unsigned Installer Notice:** `Luna Setup 1.0.0.exe` is currently unsigned; Windows SmartScreen may ask for confirmation on first run (*More info → Run anyway*).
- **Web Search Behavior:** For live/post-cutoff questions, Luna opens Google Search in your default browser rather than scraping external websites in the background.
