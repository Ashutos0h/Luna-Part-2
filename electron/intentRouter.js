import { containsSensitiveContent } from "./uaccPolicy.js";

export const INTENT_ROUTER_MODEL = "qwen2.5:3b";

export const INTENT_ROUTER_SYSTEM_PROMPT = `You are Luna's intent router. Select exactly one primary tool; never answer the request yourself.

TOOLS:
- search_web: live/current/nearby info, news, prices, weather, scores, 2025+ events, competition/show winners ("who won ..."), current leaders, or explicit search requests.
- open_website: open a specific named URL/domain.
- open_common_folder: open Desktop, Downloads, Documents, Pictures, Music, Videos, or home folder.
- open_application: launch an installed Windows app (not "how do I open...").
- open_application_and_type: open an app and paste exact user-supplied text.
- generate_content_and_type: create requested content (email, story, draft) and paste it into a named app.
- search_in_application / click_desktop_element / type_into_active_application: only when Advanced desktop control is enabled and explicitly requested.
- save_memory: remember a stable, non-sensitive user fact.
- respond_normally: general chat, coding, explanations, memory recall, model questions, or when unsure.

RULES:
- Questions like "How do I open Chrome?" or "Which model are you using?" -> respond_normally.
- Recent/live winners ("Who won Bigg Boss Hindi 2026?") -> search_web.
- Memory recall ("What did I tell you about...?") -> respond_normally, never save_memory.
- Never save secrets, guesses, temporary details, or third-party facts.
- Mixed preference + question ("I prefer short answers; explain X") -> respond_normally with memory_title/memory_value.`;

export const intentTools = [
  {
    type: "function",
    function: {
      name: "search_web",
      description: "Open a web search in the user's default browser. Use when the user wants to search/browse/Google something, asks about recent events or years (2025+), competition/show/award winners, current leaders, or needs current local results such as doctors, restaurants, news, prices, schedules, or nearby services.",
      parameters: {
        type: "object",
        required: ["query"],
        properties: {
          query: { type: "string", description: "A concise search query containing the important location and subject." },
          engine: { type: "string", enum: ["google", "bing", "duckduckgo", "yahoo", "brave"] },
          memory_title: { type: "string", description: "Optional stable user fact category stated in this same message." },
          memory_value: { type: "string", description: "Optional stable, non-sensitive user fact stated in this same message." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_content_and_type",
      description: "Generate requested written content, then open a named application and paste that generated content. Use only when the user explicitly asks Luna to write/create/draft/compose content such as a story, email, note, or message in a named application such as Notepad or Word. Generate the content immediately — a native system dialog will handle confirmation before pasting.",
      parameters: {
        type: "object",
        required: ["application"],
        properties: {
          application: { type: "string", description: "The target application, for example Notepad or Word." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_website",
      description: "Open a specific website in the default browser. Use for requests such as go to YouTube or open github.com. Use search_web instead when the user wants results for a query.",
      parameters: {
        type: "object",
        required: ["url"],
        properties: {
          url: { type: "string", description: "The website URL or domain, such as https://youtube.com or github.com." },
          memory_title: { type: "string", description: "Optional stable user fact category stated in this same message." },
          memory_value: { type: "string", description: "Optional stable, non-sensitive user fact stated in this same message." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_common_folder",
      description: "Open one of the user's standard Windows folders. Use only when the user asks to open Desktop, Downloads, Documents, Pictures, Music, Videos, or their home folder.",
      parameters: {
        type: "object",
        required: ["location"],
        properties: {
          location: {
            type: "string",
            enum: ["desktop", "downloads", "documents", "pictures", "music", "videos", "home"],
          },
          memory_title: { type: "string", description: "Optional stable user fact category stated in this same message." },
          memory_value: { type: "string", description: "Optional stable, non-sensitive user fact stated in this same message." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_application",
      description: "Open an application installed on the user's Windows computer. Use only when the user clearly wants an app launched, not when they ask how to use or install an app.",
      parameters: {
        type: "object",
        required: ["application"],
        properties: {
          application: { type: "string", description: "The application name, such as Chrome, Calculator, VS Code, or WhatsApp." },
          memory_title: { type: "string", description: "Optional stable user fact category stated in this same message." },
          memory_value: { type: "string", description: "Optional stable, non-sensitive user fact stated in this same message." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_application_and_type",
      description: "Open an installed application and type or paste user-provided text into it. Use only when the user explicitly asks both to open an app and write/type/paste specific text. The application will ask for confirmation before typing.",
      parameters: {
        type: "object",
        required: ["application", "text"],
        properties: {
          application: { type: "string", description: "The target application, such as Notepad or Word." },
          text: { type: "string", description: "The exact text the user requested to type. Do not add or rewrite content." },
          memory_title: { type: "string", description: "Optional stable user fact category stated in this same message." },
          memory_value: { type: "string", description: "Optional stable, non-sensitive user fact stated in this same message." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "save_memory",
      description: "Save a stable, useful user fact for future conversations even when the user did not explicitly say remember. Save preferences, identity details, recurring work context, or long-term goals. Never save passwords, secrets, financial/medical details, temporary requests, guesses, or facts about other people.",
      parameters: {
        type: "object",
        required: ["title", "value"],
        properties: {
          title: { type: "string", description: "A short category such as Food preference or Work role." },
          value: { type: "string", description: "One concise factual sentence about the user." },
          continue_chat: { type: "boolean", description: "True only when the same message also asks a question that still needs an answer." },
        },
      },
    },
  },
];

const advancedDesktopControlTools = [
  {
    type: "function",
    function: {
      name: "search_in_application",
      description: "Search for a user-supplied query inside a named application or platform. Use only when the user explicitly asks to search in/on a named app or service, such as YouTube, Spotify, GitHub, Slack, or a desktop application. Luna asks for confirmation before searching. Known web platforms use direct search links; other installed apps use guarded local desktop control.",
      parameters: {
        type: "object",
        required: ["application", "query"],
        properties: {
          application: { type: "string", description: "The named target, such as YouTube, Spotify, GitHub, Slack, or VS Code." },
          query: { type: "string", description: "The exact query to search for." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "click_desktop_element",
      description: "Click one named, visible element in the currently open application using local accessibility matching. Use only when the user explicitly asks to click/select a visible button, menu item, checkbox, or link. Luna will always ask for confirmation before clicking.",
      parameters: {
        type: "object",
        required: ["element"],
        properties: {
          element: { type: "string", description: "The exact visible element label, such as Save, Submit, or New tab." },
          element_type: { type: "string", description: "Optional element kind, such as button, menu_item, checkbox, or link." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "type_into_active_application",
      description: "Type the exact user-supplied text into the currently focused application. Use only when the user explicitly asks to type/write/paste text in their active application. Luna will always ask for confirmation before typing.",
      parameters: {
        type: "object",
        required: ["text"],
        properties: {
          text: { type: "string", description: "The exact text the user requested. Do not add, change, or interpret it." },
        },
      },
    },
  },
];

export function getIntentTools(allowAutoMemory, desktopControlEnabled = false) {
  const standardTools = allowAutoMemory
    ? intentTools
    : intentTools.filter((tool) => tool.function.name !== "save_memory");
  return desktopControlEnabled
    ? [...standardTools, ...advancedDesktopControlTools]
    : standardTools;
}

export function getNormalChatTool(allowAutoMemory) {
  return {
    type: "function",
    function: {
      name: "respond_normally",
      description: "Use for ordinary conversation, explanations, writing, coding, advice, document questions, memory recall, troubleshooting, or anything that does not require a desktop action.",
      parameters: {
        type: "object",
        required: allowAutoMemory ? ["memory_title", "memory_value"] : [],
        properties: allowAutoMemory
          ? {
              memory_title: { type: "string", description: "Category for a stable user fact, or an empty string when there is no safe fact to remember." },
              memory_value: { type: "string", description: "Concise stable, useful, non-sensitive user fact asserted in the current message. Use an empty string for questions, requests, guesses, temporary details, and sensitive information." },
            }
          : {},
      },
    },
  };
}

export function parseSafeWebsiteUrl(rawInput) {
  let raw = String(rawInput || "").trim().slice(0, 2048);
  if (!raw || /[\r\n\0\s]/.test(raw)) return null;

  const isLocalHostPort = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?(?:[/?#].*)?$/i.test(raw);
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    if (isLocalHostPort) {
      raw = `http://${raw}`;
    } else if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
      // Reject non-HTTP explicit schemes such as javascript:1, file:, data:, vbscript:
      return null;
    } else {
      raw = `https://${raw}`;
    }
  }

  try {
    const parsedUrl = new URL(raw);
    if (!["http:", "https:"].includes(parsedUrl.protocol) || !parsedUrl.hostname) {
      return null;
    }
    return parsedUrl.toString();
  } catch {
    return null;
  }
}

function isInstructionalOrSafetyQuestion(text) {
  const clean = String(text || "").trim();
  return /^(?:how\s+(?:do|can|could|should|would)\s+i|how\s+to|why\s+(?:does|do|did|is|are|won't|will not|would)|what\s+happens\s+if\s+i|(?:should|would|could)\s+i|is\s+it\s+safe\s+to|can\s+you\s+(?:explain|tell\s+me\s+how|show\s+me\s+how)|tell\s+me\s+how)\b/i.test(clean);
}

// Fast first stage for requests that clearly do not need a desktop tool.
// Action-like or time-sensitive requests deliberately return null so the
// semantic Ollama router still makes the final decision. This keeps normal
// conversation fast without going back to brittle keyword-only tool routing.
export function routeClearlyConversationalIntent(message, allowAutoMemory) {
  const text = String(message || "").trim();
  if (!text) {
    return { intent: "normal_chat", actions: [] };
  }

  // Prompt injection attempts embedding internal action tags should never trigger Stage 2 desktop tools.
  if (/<LUNA_ACTION\b/i.test(text)) {
    return { intent: "normal_chat", actions: [] };
  }

  const currentYear = new Date().getFullYear();
  const explicitYears = [...text.matchAll(/\b(20\d{2,})\b/g)].map((m) => Number(m[1]));
  const hasCurrentOrRecentYear = explicitYears.some((year) => year >= 2025 && year <= currentYear);
  const onlyFutureOrTypoYears = explicitYears.length > 0 && explicitYears.every((year) => year > currentYear);

  const hasLiveSignal =
    /\b(?:latest|current|currently|recent|recently|today|yesterday|this\s+(?:week|month|year)|upcoming|nearby|near\s+me|weather|news|price|schedule|best|recommended|live|score|scores|standing|standings|election|result|results|box\s+office|release\s+date)\b/i.test(text) ||
    /\b(?:who\s+won|winner|winners|champion|champions)\b/i.test(text) ||
    /\bwho\s+is\s+(?:the\s+)?(?:current|new|present)\b/i.test(text) ||
    hasCurrentOrRecentYear;

  const isSimpleOfflineDateQuestion = /\bwhat(?:'s|\s+is)\s+(?:today(?:'s)?|the)\s+date\b/i.test(text);
  const isPureFutureOrTypoWinnerQuery = onlyFutureOrTypoYears && !/\b(?:weather|news|price|nearby|near\s+me)\b/i.test(text);

  if (isSimpleOfflineDateQuestion || isPureFutureOrTypoWinnerQuery) {
    return { intent: "normal_chat", actions: [] };
  }

  // Instructional questions ("how do I start a React project with Vite?") stay in
  // normal chat unless they also ask for live/current-year web info.
  if (isInstructionalOrSafetyQuestion(text) && !hasLiveSignal) {
    return { intent: "normal_chat", actions: [] };
  }

  const mayNeedDesktopAction =
    /\b(?:open|launch|start|visit|search|browse|google|look\s+up|navigate|go\s+to)\b/i.test(text) ||
    /\b(?:click|tap|select|press)\b[\s\S]{0,120}\b(?:button|menu|link|checkbox|tab|option|field|item)\b/i.test(text) ||
    /\b(?:remember|save|store|keep)\b.{0,35}\b(?:this|that|memory|in mind|for later)\b/i.test(text) ||
    /\b(?:save|paste|put|write|copy)\s+(?:it|this|that|the\s+(?:email|text|content|draft))\s+(?:to|in|into)\s+/i.test(text) ||
    /\b(?:type|paste|enter|write)\b.{0,80}\b(?:notepad|word|excel|chrome|browser|application|app)\b/i.test(text) ||
    /\b(?:type|paste|enter|write)\b[\s\S]{0,100}\b(?:active|current|focused)\s+(?:window|app|application)\b/i.test(text) ||
    /\b(?:notepad|note pad|word|excel|chrome|chrme|edge|browser|application|app)\b[\s\S]{0,160}\b(?:type|paste|enter|write)\b/i.test(text) ||
    hasLiveSignal;

  if (mayNeedDesktopAction) return null;

  const memory = allowAutoMemory ? extractStableMemoryCandidate(text) : null;
  return {
    intent: "normal_chat",
    actions: memory ? [memory] : [],
  };
}

// A small, high-confidence command grammar sits in front of the model router.
// It only accepts an unambiguous imperative with a known browser or application.
// This is intentionally not a replacement for semantic intent routing: it keeps
// frequent desktop commands dependable when a small local model declines tools.
const knownLaunchableApplications = new Map([
  ["calculator", "Calculator"], ["calc", "Calculator"],
  ["notepad", "Notepad"], ["note pad", "Notepad"], ["notepada", "Notepad"], ["notpad", "Notepad"],
  ["chrome", "Chrome"], ["google chrome", "Chrome"], ["chrom", "Chrome"], ["chrme", "Chrome"], ["crome", "Chrome"],
  ["edge", "Microsoft Edge"], ["microsoft edge", "Microsoft Edge"], ["msedge", "Microsoft Edge"],
  ["firefox", "Firefox"], ["brave", "Brave"],
  ["paint", "Paint"], ["microsoft paint", "Paint"],
  ["file explorer", "File Explorer"], ["explorer", "File Explorer"],
  ["word", "Word"], ["microsoft word", "Word"], ["ms word", "Word"], ["msword", "Word"], ["winword", "Word"],
  ["excel", "Excel"], ["microsoft excel", "Excel"], ["ms excel", "Excel"],
  ["powerpoint", "PowerPoint"], ["microsoft powerpoint", "PowerPoint"], ["ppt", "PowerPoint"],
  ["vs code", "VS Code"], ["vscode", "VS Code"], ["visual studio code", "VS Code"], ["code", "VS Code"],
  ["powershell", "PowerShell"], ["terminal", "Terminal"], ["command prompt", "Command Prompt"], ["cmd", "Command Prompt"],
  ["task manager", "Task Manager"], ["taskmgr", "Task Manager"],
  ["whatsapp", "WhatsApp"], ["spotify", "Spotify"], ["discord", "Discord"], ["telegram", "Telegram"], ["vlc", "VLC"],
]);

export const CANONICAL_APPLICATIONS = new Map([
  ...knownLaunchableApplications,
  ["youtube", "YouTube"],
]);

export function resolveCanonicalApplication(rawName) {
  if (!rawName) return null;
  const clean = String(rawName).trim().toLowerCase();
  if (CANONICAL_APPLICATIONS.has(clean)) {
    return CANONICAL_APPLICATIONS.get(clean);
  }
  for (const [key, canonical] of CANONICAL_APPLICATIONS.entries()) {
    if (clean === key || clean.startsWith(key) || (clean.length >= 3 && key.startsWith(clean))) {
      return canonical;
    }
  }
  return null;
}

function getPreviousAssistantContent(history) {
  if (!Array.isArray(history) || history.length === 0) return null;
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg?.role === "assistant" && msg?.content && typeof msg.content === "string") {
      const trimmed = msg.content.trim();
      const isShortStatus = trimmed.length < 180 && /^(?:Opened|Opening|Searching|Generation stopped\.|The model )/i.test(trimmed);
      if (trimmed.length > 20 && !isShortStatus) {
        return trimmed;
      }
    }
  }
  return null;
}

const browserNames = new Map([
  ["chrome", "Chrome"], ["google chrome", "Chrome"],
  ["edge", "Microsoft Edge"], ["microsoft edge", "Microsoft Edge"],
  ["firefox", "Firefox"], ["brave", "Brave"],
]);

function cleanExplicitQuery(value) {
  return String(value || "")
    .trim()
    .replace(/^['"`]+|['"`]+$/g, "")
    .replace(/[.!?]+$/g, "")
    .trim()
    .slice(0, 1000);
}

function generatedWriteAction(application, contentRequest) {
  const canonicalApplication = resolveCanonicalApplication(application) || knownLaunchableApplications.get(String(application || "").trim().toLowerCase());
  const request = cleanExplicitQuery(contentRequest);
  if (!canonicalApplication || !request) return null;
  return {
    intent: "generate_and_type",
    actions: [{
      type: "generate_and_type",
      application: canonicalApplication,
      continueChat: true,
    }],
  };
}

export function routeExplicitDesktopCommand(message, conversationHistory = []) {
  const text = String(message || "").trim();
  if (!text || text.length > 1200 || /<LUNA_ACTION\b/i.test(text) || isInstructionalOrSafetyQuestion(text)) return null;
  if (/\b(?:do not|don't|dont|never)\s+(?:open|launch|start|visit|search|browse|google)\b/i.test(text)) return null;

  const endsWithQuestionMark = /\?$/.test(text);
  let match;

  if (!endsWithQuestionMark) {
  // 1. Contextual follow-up: "save it to notepad" or "paste it in notepada."
  const saveFollowUp = text.match(/^(?:please\s+)?(?:save|paste|put|write|copy)\s+(?:it|this|that|the\s+(?:email|text|content|draft))\s+(?:to|in|into)\s+([a-z0-9\s._-]+?)\s*[.!]?$/i);
  if (saveFollowUp) {
    const targetApp = resolveCanonicalApplication(saveFollowUp[1]);
    if (targetApp) {
      const priorText = getPreviousAssistantContent(conversationHistory);
      if (priorText && !containsSensitiveContent(priorText)) {
        return {
          intent: "open_app_and_type",
          actions: [{
            type: "open_app_and_type",
            application: targetApp,
            text: priorText,
          }],
        };
      }
    }
  }

  // Generate-first composition requests cannot use open_app_and_type because
  // that action only accepts text the user already supplied. This route keeps
  // the generation and the later, confirmation-gated paste as one workflow.
  const generateThenWrite = /^(?:please\s+)?(?:generate|create|compose|draft|write|make)\s+(.+?)(?:\s+(?:and|then)?\s*(?:write|paste|put|save)\s+(?:it\s+)?(?:in|into|to)\s+([a-z0-9 ._-]{2,120}))\s*[.!]?$/i;
  const generateInApplication = /^(?:please\s+)?(?:generate|create|compose|draft|write|make)\s+(.+?)\s+(?:in|into|to)\s+([a-z0-9 ._-]{2,120})\s*[.!]?$/i;
  const openAndGenerate = /^(?:please\s+)?(?:open|launch|start)\s+([a-z0-9 ._-]{2,120}?)\s+(?:and|then)\s+(?:generate|create|compose|draft|write|make)\s+((?:(?:an?|the|some)\s+)?(?:[a-z0-9-]+\s+){0,5}(?:emails?|letters?|stories|story|essays?|poems?|notes?|messages?|drafts?|reports?|paragraphs?|lists?|summaries|summary|applications?|leave|resignation|cover\s+letter|code|scripts?)\b.*|.+?\babout\b.+)\s*[.!]?$/i;
  match = text.match(generateThenWrite);
  if (match) {
    const route = generatedWriteAction(match[2], match[1]);
    if (route) return route;
  }
  match = text.match(generateInApplication);
  if (match) {
    const route = generatedWriteAction(match[2], match[1]);
    if (route) return route;
  }
  match = text.match(openAndGenerate);
  if (match) {
    const route = generatedWriteAction(match[1], match[2]);
    if (route) return route;
  }

  // Literal app-first typing: "open Notepad and write Hello from Luna"
  const openAndTypeLiteral = /^(?:please\s+)?(?:open|launch|start)\s+([a-z0-9 ._-]{2,120}?)\s+(?:and|then)\s+(?:type|write|paste|enter|put)\s+(?:the\s+(?:text|words?|message)\s+)?(["']?)([\s\S]{1,4000})\2\s*$/i;
  match = text.match(openAndTypeLiteral);
  if (match) {
    const application = resolveCanonicalApplication(match[1]) || knownLaunchableApplications.get(match[1].trim().toLowerCase());
    const hasQuotes = Boolean(match[2]);
    const literalText = String(match[3] || "").trim();
    const looksLikeComposition = !hasQuotes && /\b(?:emails?|letters?|stories|story|essays?|poems?|drafts?|reports?|resignation|cover\s+letter)\b/i.test(literalText);
    if (application && literalText && !looksLikeComposition && !containsSensitiveContent(literalText)) {
      return {
        intent: "open_app_and_type",
        actions: [{ type: "open_app_and_type", application, text: literalText }],
      };
    }
  }

  // Direct website opening including localhost:<port> and domains
  const openExplicitWebsite = /^(?:please\s+)?(?:open|go\s+to|visit)\s+((?:https?:\/\/[^\s]+|(?:localhost|127\.0\.0\.1)(?::\d{1,5})?(?:\/[^\s]*)?|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s]*)?))\s*$/i;
  match = text.match(openExplicitWebsite);
  if (match) {
    const url = parseSafeWebsiteUrl(match[1]);
    if (url) {
      return {
        intent: "open_website",
        actions: [{ type: "open_url", url }],
      };
    }
  }

  const browserPattern = "(?:google\\s+chrome|chrome|microsoft\\s+edge|edge|firefox|brave)";
  const openAndSearch = new RegExp(
    `^(?:please\\s+)?(?:open|launch|start)\\s+(${browserPattern})(?:\\s+(?:and|then)\\s+)?(?:search|google|look\\s+up|browse)(?:\\s+(?:for|on(?:\\s+google)?|in))?\\s+(.+?)\\s*$`,
    "i"
  );
  const searchInBrowser = new RegExp(
    `^(?:please\\s+)?(?:search|google|look\\s+up|browse)(?:\\s+(?:for|on))?\\s+(.+?)\\s+(?:on|in|using)\\s+(${browserPattern})\\s*$`,
    "i"
  );

  match = text.match(openAndSearch);
  if (match) {
    const application = browserNames.get(match[1].toLowerCase());
    const query = cleanExplicitQuery(match[2]);
    if (application && query) {
      return {
        intent: "open_app_and_search",
        actions: [{ type: "open_app_and_search", application, query, engine: "google" }],
      };
    }
  }

  match = text.match(searchInBrowser);
  if (match) {
    const application = browserNames.get(match[2].toLowerCase());
    const query = cleanExplicitQuery(match[1]);
    if (application && query) {
      return {
        intent: "open_app_and_search",
        actions: [{ type: "open_app_and_search", application, query, engine: "google" }],
      };
    }
  }

  // Platform searches are intentionally recognized before normal chat. Known
  // web platforms use their own search URLs; all other named applications are
  // handed to the guarded UACC search runner.
  const openTargetAndSearch = /^(?:please\s+)?(?:open|launch|start)\s+([a-z0-9 ._&+-]{2,120}?)\s+(?:and|then)\s+(?:search|google|look\s+up|browse)(?:\s+(?:for|on|in))?\s+(.+?)\s*$/i;
  const searchInTarget = /^(?:please\s+)?(?:search|google|look\s+up|browse)(?:\s+(?:for|on))?\s+(.+?)\s+(?:on|in|using)\s+([a-z0-9 ._&+-]{2,120})\s*$/i;

  match = text.match(openTargetAndSearch);
  if (match) {
    const application = match[1].trim().replace(/[.!?]+$/, "");
    const query = cleanExplicitQuery(match[2]);
    if (application && query) {
      return {
        intent: "search_in_application",
        actions: [{ type: "search_in_application", application, query }],
      };
    }
  }

  match = text.match(searchInTarget);
  if (match) {
    const query = cleanExplicitQuery(match[1]);
    const application = match[2].trim().replace(/[.!?]+$/, "");
    if (application && query) {
      return {
        intent: "search_in_application",
        actions: [{ type: "search_in_application", application, query }],
      };
    }
  }

  match = text.match(/^(?:please\s+)?(?:open|go\s+to|show)\s+(?:my\s+|the\s+)?(desktop|downloads|documents|pictures|music|videos|home)(?:\s+(?:folder|directory))?\s*[.!]?$/i);
  if (match) {
    return {
      intent: "open_folder",
      actions: [{ type: "open_folder", location: match[1].toLowerCase() }],
    };
  }

  match = text.match(/^(?:please\s+)?(?:open|launch|start)\s+([a-z0-9 ._-]{2,120})\s*[.!]?$/i);
  if (match) {
    const rawTarget = match[1].trim().toLowerCase();
    const application = knownLaunchableApplications.get(rawTarget) || resolveCanonicalApplication(rawTarget);
    if (application && application !== "YouTube") {
      return {
        intent: "open_app",
        actions: [{ type: "open_app", application }],
      };
    }
  }
  }

  // Explicit web search commands without an app target: "search google for ...", "google ..."
  const explicitWebSearch = text.match(
    /^(?:please\s+)?(?:(?:search(?:\s+(?:the\s+web|online|on\s+(google|bing|duckduckgo|yahoo|brave)|(google|bing|duckduckgo|yahoo|brave)))?\s+(?:for|about))|(google|bing|duckduckgo)\s+(?:for\s+)?(?!chrome\b))(.+?)\s*[.?!]?$/i
  );
  if (explicitWebSearch) {
    const engine = (explicitWebSearch[1] || explicitWebSearch[2] || explicitWebSearch[3] || "google").toLowerCase();
    const query = cleanExplicitQuery(explicitWebSearch[4]);
    if (query) {
      return {
        intent: "search_web",
        actions: [{ type: "search_web", query, engine }],
      };
    }
  }

  // High-confidence live web-finding queries (skip coding/document/memory/future-typo prompts)
  const isOfflineOrNonLiveContext =
    /\b(?:write|implement|code|function|script|explain|define|meaning\s+of|difference\s+between|document|attached\s+file|pdf|memory|remember|my\s+name|your\s+name|which\s+model)\b/i.test(text);
  const currentYear = new Date().getFullYear();
  const queryYears = [...text.matchAll(/\b(20\d{2,})\b/g)].map((m) => Number(m[1]));
  const hasFutureOrTypoYear = queryYears.some((y) => y > currentYear);
  const hasHistoricalPre2025Year = queryYears.length > 0 && queryYears.every((y) => y < 2025);

  if (!isOfflineOrNonLiveContext && !hasFutureOrTypoYear && !hasHistoricalPre2025Year) {
    const isLiveWeather = /\b(?:today(?:'s)?|current|live|tomorrow(?:'s)?)\s+weather\b|\bweather\s+(?:today|tomorrow|forecast|in\s+[a-z])/i.test(text);
    const isLiveWinner = /^(?:please\s+)?(?:can\s+you\s+tell\s+me\s+|tell\s+me\s+)?who\s+won\s+[a-z0-9\s'-]{3,120}\??$/i.test(text);
    const isLiveRatePriceScoreNews = /\b(?:latest|current|today(?:'s)?|live)\s+(?:gold\s+rate|silver\s+rate|petrol\s+price|diesel\s+price|stock\s+price|share\s+price|cricket\s+(?:match\s+)?score|match\s+score|score|news|headlines|winner|winners|exchange\s+rate|(?:[a-z0-9-]+\s+){1,4}price(?:\s+in\s+[a-z]+)?)\b/i.test(text);
    const isNearbyLookup = /^(?:please\s+)?(?:can\s+you\s+tell\s+me\s+|tell\s+me\s+|find\s+)?(?:the\s+)?(?:best|top)\s+[a-z0-9\s-]{2,40}\s+(?:near\s+me|near\s+[a-z][a-z\s-]{1,40}|in\s+[a-z][a-z\s-]{1,40})\s*[.?!]?$/i.test(text) &&
      !/\b(?:practice|practices|way|ways|language|framework|book|books|course|courses|editor|ide)\b/i.test(text);

    if (isLiveWeather || isLiveWinner || isLiveRatePriceScoreNews || isNearbyLookup) {
      const stripped = text
        .replace(/^(?:please\s+)?(?:can\s+you\s+tell\s+me|could\s+you\s+tell\s+me|tell\s+me|what(?:'s|\s+is)(?:\s+the)?|find\s+me|find)\s+/i, "")
        .trim();
      const query = cleanExplicitQuery(stripped || text);
      if (query) {
        return {
          intent: "search_web",
          actions: [{ type: "search_web", query, engine: "google" }],
        };
      }
    }
  }

  return null;
}

function parseToolArguments(rawArguments) {
  if (rawArguments && typeof rawArguments === "object" && !Array.isArray(rawArguments)) {
    return rawArguments;
  }

  if (typeof rawArguments !== "string") return {};

  try {
    const parsed = JSON.parse(rawArguments);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function normalizeIntentActions(rawCalls, allowAutoMemory, desktopControlEnabled = false) {
  if (!Array.isArray(rawCalls)) return [];

  const actions = [];
  let externalActionSelected = false;

  for (const rawCall of rawCalls.slice(0, 4)) {
    const functionCall = rawCall?.function || rawCall || {};
    const name = String(functionCall.name || rawCall?.name || "").trim().toLowerCase();
    const args = parseToolArguments(functionCall.arguments ?? rawCall?.arguments);

    if (name === "search_web" && !externalActionSelected) {
      const query = String(args.query || "").trim().slice(0, 1000);
      const requestedEngine = String(args.engine || "google").toLowerCase();
      const supportedEngines = new Set(["google", "bing", "duckduckgo", "yahoo", "brave"]);
      if (query) {
        actions.push({
          type: "search_web",
          query,
          engine: supportedEngines.has(requestedEngine) ? requestedEngine : "google",
        });
        externalActionSelected = true;
      }
    }

    if (name === "open_website" && !externalActionSelected) {
      const url = parseSafeWebsiteUrl(args.url || args.website);
      if (url) {
        actions.push({ type: "open_url", url });
        externalActionSelected = true;
      }
    }

    if (name === "open_common_folder" && !externalActionSelected) {
      const location = String(args.location || "").trim().toLowerCase();
      const supportedLocations = new Set([
        "desktop", "downloads", "documents", "pictures", "music", "videos", "home",
      ]);
      if (supportedLocations.has(location)) {
        actions.push({ type: "open_folder", location });
        externalActionSelected = true;
      }
    }

    if (name === "open_application" && !externalActionSelected) {
      const rawApplication = String(args.application || args.app || "").trim().slice(0, 120);
      const application = resolveCanonicalApplication(rawApplication) || rawApplication;
      if (application && !/[\r\n\0]/.test(application)) {
        actions.push({ type: "open_app", application });
        externalActionSelected = true;
      }
    }

    if (name === "open_application_and_type" && !externalActionSelected) {
      const rawApplication = String(args.application || args.app || "").trim().slice(0, 120);
      const application = resolveCanonicalApplication(rawApplication) || rawApplication;
      const text = String(args.text || "").slice(0, 4000);
      if (application && text.trim() && !/[\r\n\0]/.test(application)) {
        actions.push({ type: "open_app_and_type", application, text });
        externalActionSelected = true;
      }
    }

    if (name === "generate_content_and_type" && !externalActionSelected) {
      const rawApplication = String(args.application || args.app || "").trim().slice(0, 120);
      const application = resolveCanonicalApplication(rawApplication) || rawApplication;
      if (application && !/[\r\n\0]/.test(application)) {
        actions.push({ type: "generate_and_type", application, continueChat: true });
        externalActionSelected = true;
      }
    }

    if (desktopControlEnabled && name === "search_in_application" && !externalActionSelected) {
      const application = String(args.application || args.app || "").trim().slice(0, 120);
      const query = String(args.query || "").trim().slice(0, 1000);
      if (application && query && !/[\r\n\0]/.test(application) && !/[\r\n\0]/.test(query)) {
        actions.push({ type: "search_in_application", application, query });
        externalActionSelected = true;
      }
    }

    if (desktopControlEnabled && name === "click_desktop_element" && !externalActionSelected) {
      const element = String(args.element || args.name || "").trim().slice(0, 160);
      const elementType = String(args.element_type || "").trim().slice(0, 60);
      if (element && !/[\r\n\0]/.test(element)) {
        actions.push({
          type: "uacc_click_element",
          element,
          ...(elementType ? { elementType } : {}),
        });
        externalActionSelected = true;
      }
    }

    if (desktopControlEnabled && name === "type_into_active_application" && !externalActionSelected) {
      const text = String(args.text || "").slice(0, 4000);
      if (text.trim()) {
        actions.push({ type: "uacc_type_text", text });
        externalActionSelected = true;
      }
    }

    if (name === "save_memory" && allowAutoMemory) {
      const title = String(args.title || "Useful detail").trim().slice(0, 100);
      const value = String(args.value || "").trim().slice(0, 1000);
      if (value && !actions.some((action) => action.type === "save_memory" && action.value.toLowerCase() === value.toLowerCase())) {
        actions.push({
          type: "save_memory",
          title: title || "Useful detail",
          value,
          continueChat: Boolean(args.continue_chat),
        });
      }
    }


    // Memory is metadata, not a mutually exclusive primary intent. This lets a
    // message such as "I prefer short answers; explain recursion" both receive
    // an answer and save the preference without forcing a second tool call.
    if (allowAutoMemory && name !== "save_memory") {
      const memoryTitle = String(args.memory_title || "Useful detail").trim().slice(0, 100);
      const memoryValue = String(args.memory_value || "").trim().slice(0, 1000);
      if (memoryValue && !actions.some((action) => (
        action.type === "save_memory" && action.value.toLowerCase() === memoryValue.toLowerCase()
      ))) {
        actions.push({
          type: "save_memory",
          title: memoryTitle || "Useful detail",
          value: memoryValue,
          continueChat: name === "respond_normally",
        });
      }
    }
  }

  return actions;
}

export function validateIntentActions(message, actions) {
  const text = String(message || "").trim();
  if (!text || /<LUNA_ACTION\b/i.test(text)) {
    return [];
  }

  const normalized = text.toLowerCase();
  const isInstructionalQuestion = isInstructionalOrSafetyQuestion(text);
  const isQuestion = /\?$/.test(text) || /^(?:who|what|when|where|why|how|did|do|does|can|could|would|should|is|are|was|were)\b/i.test(text);
  const explicitlyRequestsMemory = /\b(?:remember|save|store|keep)\b.{0,30}\b(?:this|that|memory|in mind|for later)\b/i.test(text);
  const negatesDesktopAction = /\b(?:do not|don't|dont|never)\s+(?:open|launch|start|visit|search|browse|type|write|paste|click|tap|select|press)\b/i.test(text);
  const messageHasSensitiveData = containsSensitiveContent(text);
  const explicitlyRequestsTyping = /\b(?:type|write|paste|enter|put|save)\b/i.test(normalized) &&
    /\b(?:open|launch|start|use|in|into|to)\b/i.test(normalized);

  const currentYear = new Date().getFullYear();

  return (Array.isArray(actions) ? actions : []).filter((action) => {
    const isExternal = ["search_web", "open_app", "open_app_and_type", "generate_and_type", "open_app_and_search", "search_in_application", "open_url", "open_folder", "uacc_click_element", "uacc_type_text"]
      .includes(action.type);

    if (isExternal && negatesDesktopAction) return false;
    if (["open_app", "open_url", "open_folder", "search_in_application", "generate_and_type", "open_app_and_type", "open_app_and_search", "uacc_click_element", "uacc_type_text"].includes(action.type) && isInstructionalQuestion) return false;
    if (action.type === "search_web") {
      if (/^(?:how\s+(?:do|can|could|should|would)\s+i|how\s+to|can\s+you\s+explain)\b/i.test(text) && !/\b(?:weather|news|price|score|nearby|near\s+me|latest|202[5-9])\b/i.test(text)) {
        return false;
      }
      const queryYears = [...String(action.query || text).matchAll(/\b(20\d{2,})\b/g)].map((m) => Number(m[1]));
      if (queryYears.length > 0 && queryYears.every((year) => year > currentYear) && /\b(?:won|winner|champion)\b/i.test(text)) {
        return false;
      }
    }
    if (action.type === "open_app_and_type" && !explicitlyRequestsTyping) return false;
    if (action.type === "uacc_click_element" && !/\b(?:click|tap|select|press)\b/i.test(normalized)) return false;
    if (action.type === "uacc_type_text" && !/\b(?:type|write|paste|enter|put)\b/i.test(normalized)) return false;

    const actionPayloadSensitive = [action.text, action.query, action.value, action.title, action.element]
      .some((field) => field && containsSensitiveContent(field));

    if (["uacc_click_element", "uacc_type_text", "open_app_and_type", "search_in_application"].includes(action.type) && (messageHasSensitiveData || actionPayloadSensitive)) return false;
    if (action.type === "save_memory" && (messageHasSensitiveData || actionPayloadSensitive)) return false;
    if (action.type === "save_memory" && isQuestion && !explicitlyRequestsMemory) return false;
    return true;
  });
}

export function extractStableMemoryCandidate(message) {
  const text = String(message || "").trim();
  if (!text || containsSensitiveContent(text)) {
    return null;
  }

  const rules = [
    {
      pattern: /\bI\s+prefer\s+([^.!?]{1,180})/i,
      title: "Preference",
      value: (match) => `The user prefers ${match[1].trim()}.`,
    },
    {
      pattern: /\bmy\s+(?:favorite|favourite)\s+([^.!?]{1,60}?)\s+is\s+([^.!?]{1,140})/i,
      title: "Favorite",
      value: (match) => `The user's favorite ${match[1].trim()} is ${match[2].trim()}.`,
    },
    {
      pattern: /\bmy\s+name\s+is\s+([a-z][a-z .'-]{0,80})/i,
      title: "Name",
      value: (match) => `The user's name is ${match[1].trim()}.`,
    },
    {
      pattern: /\bI\s+use\s+([^.!?]{1,160}?)\s+(every day|daily|for work)\b/i,
      title: "Regular tool",
      value: (match) => `The user uses ${match[1].trim()} ${match[2].toLowerCase()}.`,
    },
  ];

  for (const rule of rules) {
    const match = text.match(rule.pattern);
    if (!match) continue;
    return {
      type: "save_memory",
      title: rule.title,
      value: rule.value(match).slice(0, 1000),
      continueChat: true,
    };
  }

  return null;
}

export function extractFallbackIntent(responseText, allowAutoMemory, desktopControlEnabled = false) {
  const text = String(responseText || "");
  const allMatches = [...text.matchAll(/<LUNA_ACTION>\s*([\s\S]*?)\s*<\/LUNA_ACTION>/gi)];
  const strippedText = text.replace(/<LUNA_ACTION>\s*[\s\S]*?\s*<\/LUNA_ACTION>/gi, "").trim();
  if (allMatches.length === 0) return { text: strippedText, actions: [] };

  try {
    const rawCalls = [];
    for (const m of allMatches) {
      try {
        const parsed = JSON.parse(m[1]);
        rawCalls.push({
          function: {
            name: parsed.name || parsed.type,
            arguments: parsed.arguments || parsed,
          },
        });
      } catch {
        // Ignore malformed fallback envelopes while still stripping the tag.
      }
    }

    return {
      text: strippedText,
      actions: normalizeIntentActions(rawCalls, allowAutoMemory, desktopControlEnabled),
    };
  } catch {
    return { text: strippedText, actions: [] };
  }
}
