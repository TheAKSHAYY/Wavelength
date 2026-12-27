/**
 * Shared safe JSON extraction and parsing utilities for LLM responses.
 * Replaces 6 duplicated ad-hoc regex parsers across server/services/*.
 */
export function stripMarkdownCodeFence(raw: string): string {
  const trimmed = (raw || "").trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function findBalancedJsonSlice(text: string): string | null {
  const startObj = text.indexOf("{");
  const startArr = text.indexOf("[");
  let start = -1;
  if (startObj >= 0 && startArr >= 0) start = Math.min(startObj, startArr);
  else start = startObj >= 0 ? startObj : startArr;
  if (start === -1) return null;

  const open = text[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === open) {
      depth++;
    } else if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function removeControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if ((code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f)) {
      out += code === 0x0a || code === 0x0d || code === 0x09 ? " " : "";
    } else {
      out += input[i];
    }
  }
  return out;
}

export function parseLLMJson<T = unknown>(rawText: string, contextLabel: string): T {
  const stripped = stripMarkdownCodeFence(rawText);
  try {
    return JSON.parse(stripped) as T;
  } catch {
    // Fall through to balanced slice extraction
  }

  const slice = findBalancedJsonSlice(stripped) ?? stripped;
  try {
    return JSON.parse(slice) as T;
  } catch {
    // Last attempt: strip trailing commas and stray control characters ONLY (never touch keys inside strings)
    const sanitized = removeControlChars(slice).replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(sanitized) as T;
    } catch {
      throw new Error(`Failed to parse ${contextLabel} AI response as valid JSON.`);
    }
  }
}

export function sanitizeWordCount(text: string): number {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
