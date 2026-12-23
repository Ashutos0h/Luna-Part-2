# 🌙 Luna — Local AI Desktop Assistant

Luna is a privacy-first desktop AI assistant built with **Electron**, **React**, **Vite**, **Ollama** (`qwen2.5:3b`), **Model Context Protocol (MCP)**, and **UACC** desktop automation.

## ✨ Features

- 🤖 Local LLM chat via **Ollama** (`qwen2.5:3b`) — conversations stay on-device
- 🛠️ Tool-using intent router with **MCP** server integration and guarded **UACC** desktop automation
- 💬 Persistent conversations & automatic safe memory extraction (filtering sensitive inputs)
- 📄 Local PDF/TXT document Q&A via PDF.js
- 🔒 IPC validation & automated Node.js test suite (`tests/intentRouter.test.js`)

## 🛠️ Tech Stack

- **Desktop & IPC:** Electron, Express, Electron Builder
- **Frontend:** React 19, Vite, CSS
- **AI & Tools:** Ollama (`qwen2.5:3b`), Model Context Protocol SDK (`@modelcontextprotocol/sdk`), UACC
- **Testing & Linting:** `node:test`, ESLint

## 🚀 Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Pull the local Ollama model:
   ```bash
   ollama pull qwen2.5:3b
   ```

3. Start in development mode:
   ```bash
   npm run dev
   ```

4. Run the intent-router test suite:
   ```bash
   node --test
   ```

5. Build the Windows desktop bundle:
   ```bash
   npm run dist
   ```

## 📁 Project Structure

```text
Luna/
├── electron/       # Main process, preload IPC, intent router, MCP/UACC client & policy
├── src/            # React UI, chat/memory/privacy pages, services
├── tests/          # Automated Node.js tests for routing, validation, and guardrails
├── scripts/        # Intent-check helper scripts
├── server.ts       # Express dev/proxy server
└── package.json
```

## 👨‍💻 Author

Ashutosh Verma — B.Tech Computer Science & Engineering
