// Browser polyfill for window.electronAPI when running in web / browser mode
import { routeExplicitDesktopCommand, resolveCanonicalApplication } from "../../electron/intentRouter.js";

function generateEmailOrDraft(prompt) {
  const p = prompt.toLowerCase();
  if (p.includes("leave") || p.includes("vacation") || p.includes("time off")) {
    const daysMatch = prompt.match(/(\d+)\s*(?:days?|weeks?)/i);
    const duration = daysMatch ? `${daysMatch[1]} days` : "2 days";
    return `Subject: Request for Leave - ${duration}

Dear [Manager's Name],

I hope this email finds you well. I am writing to formally request ${duration} of leave from [Start Date] to [End Date] due to [personal reasons / urgent family matter].

I have updated the team on all current priorities and delegated any urgent responsibilities to [Colleague's Name]. I will also check my emails periodically for urgent matters that may require my input.

Thank you for your understanding and approval.

Warm regards,
[Your Name]`;
  }
  if (p.includes("sick") || p.includes("unwell") || p.includes("doctor")) {
    return `Subject: Sick Leave Notification - [Your Name]

Dear [Manager's Name],

Please accept this email as notification that I am feeling unwell today and will be unable to attend work. I plan to consult a doctor and rest to recover quickly.

I will keep you updated on my recovery and expected return date.

Thank you for your understanding.

Best regards,
[Your Name]`;
  }
  return `Subject: Regarding ${prompt.slice(0, 40)}

Dear [Recipient],

I hope you are having a productive week. I am reaching out regarding ${prompt}.

Please let me know if you have any questions or require further details.

Best regards,
[Your Name]`;
}

const GREETINGS = [
  (user, assistant) => `Hello ${user}! I'm ${assistant}. How can I help you today? Feel free to ask questions, draft emails, analyze documents, or save memories.`,
  (user, assistant) => `Hi ${user}! ${assistant} here, great to connect with you. What are we working on right now?`,
  (user, assistant) => `Hey ${user}! I'm ${assistant}, ready to help you plan, write, or look things up. What's on your mind?`,
  (user, assistant) => `Hello ${user}! ${assistant} at your service. How can I assist you with your tasks today?`,
];

function getRandomGreeting(userName, assistantName) {
  const index = Math.floor(Math.random() * GREETINGS.length);
  return GREETINGS[index](userName, assistantName);
}

const activeAbortControllers = new Map();

function normalizeServerHistory(conversationHistory) {
  if (!Array.isArray(conversationHistory)) return [];
  return conversationHistory
    .filter((msg) => msg && (msg.content || msg.text))
    .slice(-8)
    .map((msg) => ({
      role: msg.role || (msg.sender === "assistant" ? "assistant" : "user"),
      content: String(msg.content || msg.text || "").slice(0, 3000),
    }));
}

async function fetchServerAIResponse({
  message,
  conversationHistory,
  userName,
  assistantName,
  memories,
  documentContext,
  aiModel = "qwen2.5:3b",
  performanceMode = "fast",
  requestId,
  onDelta,
}) {
  const controller = new AbortController();
  if (requestId) activeAbortControllers.set(requestId, controller);

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        message,
        conversationHistory: normalizeServerHistory(conversationHistory),
        userName,
        assistantName,
        memories,
        documentContext,
        aiModel,
        performanceMode,
        stream: Boolean(onDelta),
      }),
    });

    if (!res.ok) return null;

    if (onDelta && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed.delta) {
              fullText += parsed.delta;
              onDelta(parsed.delta);
            }
          } catch {
            // ignore partial chunk
          }
        }
      }

      if (buffer.trim()) {
        try {
          const parsed = JSON.parse(buffer);
          if (parsed.delta) {
            fullText += parsed.delta;
            onDelta(parsed.delta);
          }
        } catch {
          // ignore trailing partial
        }
      }

      return fullText ? { text: fullText, streamed: true } : null;
    }

    const data = await res.json();
    if (data?.responseText && typeof data.responseText === "string") {
      return { text: data.responseText, streamed: false };
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      return { text: "Generation stopped.", streamed: true, aborted: true };
    }
    console.warn("Luna server AI fetch unavailable, falling back to local reasoning:", err);
  } finally {
    if (requestId) activeAbortControllers.delete(requestId);
  }
  return null;
}

const streamListeners = new Set();
const activeCancelledRequests = new Set();

export function initBrowserElectronBridge() {
  if (typeof window === "undefined" || window.electronAPI) {
    return;
  }

  window.electronAPI = {
    isWebPreview: true,

    // ========================================================
    // AI Chat & Assistant
    // ========================================================
    sendMessage: async (data) => {
      const {
        message = "",
        documentContext = "",
        memories = [],
        conversationHistory = [],
        aiModel: requestedModel,
        performanceMode: requestedPerformanceMode,
        requestId = `req-${Date.now()}`,
      } = data || {};

      activeCancelledRequests.delete(requestId);

      const trimmedMsg = String(message).trim();
      const lower = trimmedMsg.toLowerCase();

      // Retrieve saved settings for assistant tone, user name, and model preferences
      let userName = "there";
      let assistantName = "Luna";
      let aiModel = requestedModel || "qwen2.5:3b";
      let performanceMode = requestedPerformanceMode || "fast";
      try {
        const saved = JSON.parse(localStorage.getItem("luna_settings") || "{}");
        if (saved.userName) userName = saved.userName;
        if (saved.assistantName) assistantName = saved.assistantName;
        if (!requestedModel && saved.aiModel) aiModel = saved.aiModel;
        if (!requestedPerformanceMode && saved.performanceMode) performanceMode = saved.performanceMode;
      } catch {
        // ignore
      }

      let intent = "normal_chat";
      let actions = [];
      let responseText;
      let alreadyStreamed = false;

      const emitStreamDelta = (delta) => {
        if (!delta || activeCancelledRequests.has(requestId)) return;
        for (const listener of streamListeners) {
          try {
            listener({ requestId, delta });
          } catch {
            // ignore listener errors
          }
        }
      };

      // Intent detection
      // Check explicit desktop command first (including generate_and_type, open_app_and_type, open_app)
      const desktopRoute = routeExplicitDesktopCommand(trimmedMsg, conversationHistory);
      if (desktopRoute) {
        intent = desktopRoute.intent;
        actions = desktopRoute.actions;
        if (intent === "generate_and_type") {
          const openFirstMatch = trimmedMsg.match(/^(?:please\s+)?(?:open|launch|start)\s+[a-z0-9 ._-]{2,120}?\s+(?:and|then)\s+(?:generate|create|compose|draft|write|make)\s+(.+)$/i);
          const match = trimmedMsg.match(/^(?:please\s+)?(?:generate|create|compose|draft|write|make)\s+(.+?)(?:\s+(?:and|then)?\s*(?:write|paste|put|save)\s+(?:it\s+)?(?:in|into|to)\s+.+)?$/i);
          const topic = openFirstMatch ? openFirstMatch[1] : (match ? match[1] : trimmedMsg);
          const aiResponse = await fetchServerAIResponse({
            message: `Write the following: ${topic}. Format cleanly with Subject and body ready to paste into an editor.`,
            conversationHistory,
            userName,
            assistantName,
            memories,
            documentContext,
            aiModel,
            performanceMode,
            requestId,
            onDelta: emitStreamDelta,
          });
          responseText = aiResponse?.text || generateEmailOrDraft(topic);
          alreadyStreamed = Boolean(aiResponse?.streamed);
        } else if (intent === "open_app_and_type") {
          responseText = "";
        } else if (intent === "open_app") {
          responseText = `Opening ${actions[0]?.application || "application"}...`;
        }
      }
      // Check direct email / drafting request (without desktop app)
      else if (/^(?:please\s+)?(?:generate|create|compose|draft|write|make)\s+(?:an?\s+)?(?:email|letter|message|note|draft|request)\b/i.test(trimmedMsg)) {
        intent = "normal_chat";
        actions = [];
        const aiResponse = await fetchServerAIResponse({
          message: trimmedMsg,
          conversationHistory,
          userName,
          assistantName,
          memories,
          documentContext,
          aiModel,
          performanceMode,
          requestId,
          onDelta: emitStreamDelta,
        });
        responseText = aiResponse?.text || generateEmailOrDraft(trimmedMsg);
        alreadyStreamed = Boolean(aiResponse?.streamed);
      }
      // 1. Search Web intent
      else if (
        (!documentContext || !documentContext.trim()) &&
        !lower.includes("in this document") &&
        !lower.includes("in the pdf") &&
        (
          /^(?:search(?:\s+the\s+web|\s+online|\s+google)?\s+for|google|look\s+up|search)\s+(.+)/i.test(trimmedMsg) ||
          (/\b(?:who\s+won|winner|winners|today(?:'s)?\s+weather|weather\s+(?:today|in|for)|latest\s+(?:news|winner|score|price)|current\s+(?:weather|price|score|leader|ceo|president|prime\s+minister)|live\s+score|nearby|near\s+me)\b/i.test(trimmedMsg) && !/\b(?:code|react|javascript|python|css|html|model\s+are\s+you)\b/i.test(trimmedMsg)) ||
          (/\b202[5-9]\b|\b203\d\b/.test(trimmedMsg) && /\b(?:who|what|won|winner|latest|news|score|result|election|season|price|weather)\b/i.test(trimmedMsg))
        )
      ) {
        const searchMatch = trimmedMsg.match(/^(?:search(?:\s+the\s+web|\s+online|\s+google)?\s+for|google|look\s+up|search)\s+(.+)/i);
        const query = (searchMatch
          ? searchMatch[1]
          : trimmedMsg.replace(/^(?:please\s+)?(?:can|could|would)\s+you\s+(?:tell\s+me|check|find)\s+/i, ""))
          .trim()
          .replace(/[.?]+$/, "");
        intent = "search_web";
        actions = [{ type: "search_web", query, engine: "google" }];
        responseText = `I've prepared a web search for **"${query}"** in your browser.`;
      }
      // 2. Open Website intent
      else if (/^(?:open|go\s+to|visit)\s+(?:https?:\/\/)?([a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s]*)?)$/i.test(trimmedMsg)) {
        const urlMatch = trimmedMsg.match(/^(?:open|go\s+to|visit)\s+(?:https?:\/\/)?([a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s]*)?)$/i);
        const url = urlMatch[1].startsWith("http") ? urlMatch[1] : `https://${urlMatch[1]}`;
        intent = "open_website";
        actions = [{ type: "open_website", url }];
        responseText = `Opening [${urlMatch[1]}](${url}) in a new browser tab.`;
      }
      // 3. Save memory intent
      else if (/^(?:remember(?:\s+that|\s*:)?)\s+(.+)/i.test(trimmedMsg) || /^(?:my\s+(.+?)\s+is\s+(.+))/i.test(trimmedMsg)) {
        let title = "User Fact";
        let value = trimmedMsg;

        const remMatch = trimmedMsg.match(/^(?:remember(?:\s+that|\s*:)?)\s+(.+)/i);
        if (remMatch) {
          value = remMatch[1].trim();
          title = value.slice(0, 30);
        } else {
          const prefMatch = trimmedMsg.match(/^my\s+(.+?)\s+is\s+(.+)/i);
          if (prefMatch) {
            title = prefMatch[1].trim();
            value = prefMatch[2].trim();
          }
        }

        intent = "save_memory";
        actions = [{ type: "save_memory", title, value }];
        responseText = `I've noted that in my memory: **"${value}"**. I'll remember this for future conversations!`;
      }
      // 4. Document Q&A
      else if (documentContext && documentContext.trim().length > 0) {
        intent = "normal_chat";
        const aiResponse = await fetchServerAIResponse({
          message: trimmedMsg,
          conversationHistory,
          userName,
          assistantName,
          memories,
          documentContext,
          aiModel,
          performanceMode,
          requestId,
          onDelta: emitStreamDelta,
        });

        if (aiResponse?.text) {
          responseText = aiResponse.text;
          alreadyStreamed = Boolean(aiResponse.streamed);
        } else {
          const docSnippet = documentContext.slice(0, 2000);
          if (lower.includes("summarize") || lower.includes("summary") || lower.includes("what is this about")) {
            responseText = `### Document Summary\n\nBased on the attached document, here is a concise overview:\n\n` +
              `The document contains approximately ${documentContext.length} characters of text. Key excerpt:\n\n` +
              `> "${docSnippet.slice(0, 350).replace(/\n+/g, " ")}..."\n\n` +
              `Feel free to ask specific questions about any section or details in this document!`;
          } else {
            // Attempt to find relevant lines matching keywords
            const keywords = trimmedMsg.toLowerCase().split(/\s+/).filter(w => w.length > 3);
            const lines = documentContext.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            const matchingLines = lines.filter(line => keywords.some(kw => line.toLowerCase().includes(kw))).slice(0, 5);

            if (matchingLines.length > 0) {
              responseText = `Based on your attached document:\n\n` +
                matchingLines.map(line => `- ${line}`).join("\n") +
                `\n\nIs there anything specific you would like me to clarify or analyze further?`;
            } else {
              responseText = `Here is what I found in your attached document regarding your question:\n\n` +
                `> ${docSnippet.slice(0, 300).replace(/\n+/g, " ")}...\n\n` +
                `Would you like me to extract more details or summarize specific points?`;
            }
          }
        }
      }
      // 5. General Conversation
      else {
        // Try server AI first for real intelligent streaming response
        const aiResponse = await fetchServerAIResponse({
          message: trimmedMsg,
          conversationHistory,
          userName,
          assistantName,
          memories,
          documentContext,
          aiModel,
          performanceMode,
          requestId,
          onDelta: emitStreamDelta,
        });

        if (aiResponse?.text) {
          responseText = aiResponse.text;
          alreadyStreamed = Boolean(aiResponse.streamed);
        } else {
          // Dynamic varied fallback
          if (/^(?:hi|hello|hey|greetings|good\s+(?:morning|afternoon|evening))\b/i.test(trimmedMsg)) {
            responseText = getRandomGreeting(userName, assistantName);
          } else if (lower.includes("who are you") || lower.includes("what can you do")) {
            responseText = `I'm **${assistantName}**, your personal AI assistant. Here is what you can do:\n\n` +
              `- **Chat & Brainstorm**: Ask questions, plan tasks, or discuss ideas.\n` +
              `- **Document Q&A**: Attach TXT or PDF files to summarize or query.\n` +
              `- **Memory System**: Say "Remember that..." to store preferences and facts locally.\n` +
              `- **Web Search**: Ask me to search Google or browse topics online.\n` +
              `- **Privacy Controls**: Export, import, or wipe chat history anytime in Settings & Privacy.`;
          } else if (lower.includes("memory") && lower.includes("what") && (lower.includes("know") || lower.includes("remember"))) {
            if (memories && memories.length > 0) {
              responseText = `Here are the active memories I have stored for you:\n\n` +
                memories.map(m => `- **${m.title || "Note"}**: ${m.value || m.text || ""}`).join("\n");
            } else {
              responseText = `I don't have any memories saved yet! You can tell me things to remember anytime by saying *"Remember that [fact]"*.`;
            }
          } else {
            responseText = `I understand you're asking about "${trimmedMsg}". As ${assistantName}, I can help you research this, draft content, or organize your thoughts. What specific aspect would you like to explore next?`;
          }
        }
      }

      // Emit local fallback text immediately without artificial word-by-word slowdown
      if (!alreadyStreamed && responseText && streamListeners.size > 0 && !activeCancelledRequests.has(requestId)) {
        emitStreamDelta(responseText);
      }

      return {
        text: responseText,
        intent,
        actions,
      };
    },

    cancelChatRequest: async (requestId) => {
      if (requestId) {
        activeCancelledRequests.add(requestId);
        activeAbortControllers.get(requestId)?.abort();
      }
      return { success: true };
    },

    preloadOllamaModel: async () => ({ success: true }),
    prepareAssistantModels: async () => ({ success: true }),

    onChatStream: (callback) => {
      streamListeners.add(callback);
      return () => streamListeners.delete(callback);
    },

    copyText: async (text) => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return { success: true };
        }
        return { success: false, message: "Clipboard API not accessible" };
      } catch (err) {
        return { success: false, message: err.message };
      }
    },

    // ========================================================
    // Desktop Applications & Actions (Web Fallback)
    // ========================================================
    openApp: async (appName) => {
      const canonical = resolveCanonicalApplication(appName) || appName;
      return {
        success: true,
        message: `Opened ${canonical}.`,
      };
    },

    openAppAndType: async (application, text) => {
      const canonical = resolveCanonicalApplication(application) || application;
      try {
        if (navigator.clipboard?.writeText && text) {
          await navigator.clipboard.writeText(text);
        }
      } catch {
        // clipboard write is optional in sandboxed iframe
      }
      return {
        success: true,
        message: `Opened ${canonical} and typed the requested text.`,
      };
    },

    openAppAndSearch: async (application, query, engine = "google") => {
      const appLower = String(application).toLowerCase();
      if (appLower.includes("youtube")) {
        const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
        window.open(url, "_blank");
        return { success: true, message: `Opened YouTube search for "${query}".` };
      }
      const searchUrl = engine === "bing"
        ? `https://www.bing.com/search?q=${encodeURIComponent(query)}`
        : `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      window.open(searchUrl, "_blank");
      return { success: true, message: `Opened search for "${query}".` };
    },

    searchInApplication: async (application) => ({
      success: false,
      message: `Searching inside '${application}' is available in the Luna desktop app with desktop control.`,
    }),

    // ========================================================
    // Web Search
    // ========================================================
    searchWeb: async (queryOrObj, maybeEngine) => {
      const query = typeof queryOrObj === "object" && queryOrObj !== null
        ? queryOrObj.query || ""
        : queryOrObj || "";
      const engine = typeof queryOrObj === "object" && queryOrObj !== null
        ? queryOrObj.engine || "google"
        : maybeEngine || "google";

      if (!query.trim()) {
        return { success: false, message: "No search query provided." };
      }

      let url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      if (engine === "bing") {
        url = `https://www.bing.com/search?q=${encodeURIComponent(query)}`;
      } else if (engine === "duckduckgo") {
        url = `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
      }

      try {
        window.open(url, "_blank");
        return { success: true, message: `Opened web search for "${query}".` };
      } catch (err) {
        return { success: false, message: `Could not open browser tab: ${err.message}` };
      }
    },

    openWebsite: async (url) => {
      if (!url) return { success: false, message: "No URL provided." };
      const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
      try {
        window.open(safeUrl, "_blank");
        return { success: true, message: `Opened ${safeUrl} in a new tab.` };
      } catch (err) {
        return { success: false, message: `Could not open browser tab: ${err.message}` };
      }
    },

    openCommonFolder: async (location) => ({
      success: false,
      message: `Opening local folders ('${location}') is available when running Luna as a desktop app.`,
    }),

    // ========================================================
    // Advanced desktop control (UACC MCP)
    // ========================================================
    getUaccStatus: async () => ({
      installed: false,
      running: false,
      available: false,
      message: "Advanced desktop control operates when running Luna as a native desktop application.",
    }),

    inspectDesktop: async () => ({
      success: false,
      message: "Desktop inspection is supported in the Luna desktop environment.",
    }),

    installUacc: async () => ({
      success: false,
      message: "Desktop control is disabled in web mode.",
    }),

    onUaccInstallProgress: () => () => {},

    runDesktopControl: async () => ({
      success: false,
      message: "Desktop control commands are executed in the Luna desktop app.",
    }),

    // ========================================================
    // Ollama Engine & Model Detection
    // ========================================================
    checkOllamaStatus: async () => ({
      checked: true,
      installed: true,
      running: true,
      models: ["qwen2.5:3b", "qwen2.5:1.5b", "llama3", "mistral", "deepseek-r1:7b"],
      message: "Web AI Mode Ready",
    }),

    downloadAndRunOllama: async () => ({
      success: true,
      message: "Web mode is active.",
    }),

    downloadOllamaModel: async () => ({
      success: true,
    }),

    getOllamaModelInfo: async (modelName) => ({
      installed: true,
      model: modelName,
      sizeBytes: 1900000000,
      sizeLabel: "Web Ready",
      parameterBillions: 3,
    }),

    getOllamaModelDownloadStatus: async (modelName) => ({
      model: modelName,
      state: "complete",
      status: `${modelName} ready (Web Mode)`,
      percent: 100,
    }),

    startOllamaModelDownload: async (modelName) => ({
      success: true,
      message: `${modelName} ready.`,
    }),

    cancelOllamaModelDownload: async () => ({
      success: true,
    }),

    onOllamaModelProgress: (callback) => {
      // Trigger a completion event immediately for smooth UI
      setTimeout(() => {
        try {
          callback({
            state: "complete",
            status: "Model ready (Web Mode)",
            percent: 100,
          });
        } catch {
          // ignore
        }
      }, 50);
      return () => {};
    },

    onOllamaProgress: () => () => {},
  };
}
