const MAX_TEXT_LENGTH = 4000;
const MAX_ARGUMENT_BYTES = 12000;
const MAX_TARGET_LENGTH = 200;

export const UACC_READ_ONLY_TOOLS = new Set([
  "get_active_window",
  "get_screen_info",
  "get_screen_info_enhanced",
  "list_monitors",
  "list_windows",
  "find_element",
  "get_mouse_position",
  "get_system_info",
  "get_action_history",
]);

export const UACC_CONTROL_TOOLS = new Set([
  "launch_app",
  "open_url",
  "focus_window",
  "minimize_maximize",
  "resize_window",
  "move_window",
  "click",
  "click_element",
  "smart_click",
  "type_text",
  "smart_type",
  "hotkey",
  "scroll",
  "drag",
  "hover",
]);

const SENSITIVE_CONTENT = /(?:^|[^a-z])(?:passwords?\d*|passcodes?\d*|passwd\d*|pwds?\d*|one[- ]?time[- ]?password|otps?\d*|api[-_ ]?keys?|access[-_ ]?tokens?|auth[-_ ]?tokens?|private[-_ ]?keys?|client[-_ ]?secrets?|secrets?\d*|credit[- ]?cards?|debit[- ]?cards?|cvv\d*|bank[- ]?accounts?|social[- ]?security|ssn\d*|aadha?ar|pin(?:\d+|(?=\s*(?:is|code|number|:|=|$))))(?:$|[^a-z])|\b(?:sk-[a-z0-9_-]{8,}|ghp_[a-z0-9]{10,}|github_pat_[a-z0-9_]{10,}|xox[baprs]-[a-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,})\b/i;
const SAFE_APP_NAME = /^[a-z0-9][a-z0-9 ._()&+-]{0,119}$/i;
const BLOCKED_LAUNCH_EXECUTABLES = new Set([
  "cmd", "cmd.exe",
  "powershell", "powershell.exe",
  "pwsh", "pwsh.exe",
  "wscript", "wscript.exe",
  "cscript", "cscript.exe",
  "mshta", "mshta.exe",
  "rundll32", "rundll32.exe",
  "regsvr32", "regsvr32.exe",
  "bash", "bash.exe",
  "sh", "sh.exe",
  "wsl", "wsl.exe",
]);

export function containsSensitiveContent(value) {
  return SENSITIVE_CONTENT.test(String(value || ""));
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function hasSafePayloadSize(value) {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length <= MAX_ARGUMENT_BYTES;
  } catch {
    return false;
  }
}

function isIntegerInRange(value, minimum = 0, maximum = 20000) {
  return Number.isInteger(value) && value >= minimum && value <= maximum;
}

export function isSafeHttpUrlInput(value) {
  const raw = String(value || "").trim();
  if (!raw || /[\r\n\0]/.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    return ["http:", "https:"].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function validateUaccInvocation(toolName, rawArguments) {
  const name = String(toolName || "").trim();
  const args = isPlainObject(rawArguments) ? rawArguments : null;

  if (!UACC_CONTROL_TOOLS.has(name)) {
    return { valid: false, message: "That desktop action is not available through Luna." };
  }
  if (!args || !hasSafePayloadSize(args)) {
    return { valid: false, message: "The desktop action has invalid or oversized input." };
  }

  if (["type_text", "smart_type"].includes(name)) {
    const text = typeof args.text === "string" ? args.text : "";
    if (!text.trim() || text.length > MAX_TEXT_LENGTH) {
      return { valid: false, message: "Text to type must contain up to 4,000 characters." };
    }
    if (containsSensitiveContent(text)) {
      return { valid: false, message: "Luna will not automate typing sensitive credentials." };
    }
  }

  if (name === "launch_app") {
    const appName = typeof args.app === "string" ? args.app.trim() : "";
    const appArgs = args.arguments == null ? "" : (typeof args.arguments === "string" ? args.arguments : null);
    const exeBase = appName.split(/[\\/]/).pop().toLowerCase();
    if (!SAFE_APP_NAME.test(appName) || BLOCKED_LAUNCH_EXECUTABLES.has(exeBase) || appArgs === null || appArgs.length > 500) {
      return { valid: false, message: "The application request is not safe to run." };
    }
  }

  if (name === "open_url" && !isSafeHttpUrlInput(args.url)) {
    return { valid: false, message: "Only HTTP and HTTPS web URLs can be opened through desktop control." };
  }

  if (name === "click_element") {
    if (typeof args.name !== "string" || !args.name.trim() || args.name.length > 160) {
      return { valid: false, message: "A short visible element name is required before Luna can click it." };
    }
    if (args.element_type != null && (typeof args.element_type !== "string" || args.element_type.length > 60)) {
      return { valid: false, message: "The element type is not valid." };
    }
  }

  if (name === "smart_click") {
    const target = [args.target, args.name, args.description, args.element]
      .find((candidate) => typeof candidate === "string" && candidate.trim());
    const hasCoords = args.x !== undefined || args.y !== undefined;
    if (!target && !hasCoords) {
      return { valid: false, message: "A short target label or valid screen coordinates are required before clicking." };
    }
    if (target && target.length > MAX_TARGET_LENGTH) {
      return { valid: false, message: "The click target description is too long." };
    }
    if (hasCoords && (!isIntegerInRange(args.x) || !isIntegerInRange(args.y))) {
      return { valid: false, message: "The screen coordinates are outside Luna's safe range." };
    }
  }

  if (["focus_window", "minimize_maximize", "resize_window", "move_window"].includes(name)) {
    if (typeof args.title !== "string" || !args.title.trim() || args.title.length > 200) {
      return { valid: false, message: "A valid application window title is required." };
    }
    if (name === "resize_window" && (!isIntegerInRange(args.width, 100, 20000) || !isIntegerInRange(args.height, 100, 20000))) {
      return { valid: false, message: "Window dimensions are outside Luna's safe range." };
    }
    if (name === "move_window" && (!isIntegerInRange(args.x) || !isIntegerInRange(args.y))) {
      return { valid: false, message: "The window coordinates are outside Luna's safe range." };
    }
  }

  if (["click", "hover", "scroll"].includes(name)) {
    if (!isIntegerInRange(args.x) || !isIntegerInRange(args.y)) {
      return { valid: false, message: "The screen coordinates are outside Luna's safe range." };
    }
  }

  if (name === "drag") {
    const coordinates = [args.start_x, args.start_y, args.end_x, args.end_y];
    if (!coordinates.every((coordinate) => isIntegerInRange(coordinate))) {
      return { valid: false, message: "The drag coordinates are outside Luna's safe range." };
    }
  }

  if (name === "hotkey") {
    const keys = args.keys;
    if (!Array.isArray(keys) || keys.length === 0 || keys.length > 4 || keys.some((key) => typeof key !== "string" || !/^[a-z0-9]{1,20}$/i.test(key))) {
      return { valid: false, message: "The keyboard shortcut is not valid." };
    }
  }

  return { valid: true, name, arguments: args };
}

export function isReadOnlyUaccTool(toolName) {
  return UACC_READ_ONLY_TOOLS.has(String(toolName || "").trim());
}

export function summarizeUaccAction(toolName, args) {
  const name = String(toolName || "");
  if (name === "launch_app") return `Open ${args.app}`;
  if (name === "open_url") return `Open ${args.url}`;
  if (["type_text", "smart_type"].includes(name)) return `Type ${String(args.text || "").slice(0, 80)}`;
  if (name === "hotkey") return `Press ${args.keys.join(" + ")}`;
  if (["focus_window", "minimize_maximize", "resize_window", "move_window"].includes(name)) return `${name.replace(/_/g, " ")} for ${args.title}`;
  return name.replace(/_/g, " ");
}
