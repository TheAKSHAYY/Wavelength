import { z } from "zod";
import { api } from "./client";
import { extractJSON } from "./parse";

interface GenerateOptions {
  system: string;
  prompt: string;
  useWebSearch?: boolean;
}

export function parseModelJSON<T>(schema: z.ZodType<T>, text: string): T {
  const json = extractJSON(text);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const paths = parsed.error.issues
      .map((i) => i.path.join("."))
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");
    throw new Error(
      `Model response didn't match the expected shape${paths ? ` (${paths})` : ""}. Try again.`
    );
  }
  return parsed.data;
}

/**
 * Calls /api/generate exactly once — no blind 5xx retry storm against the same provider chain.
 */
export async function generateJSON<T>(
  schema: z.ZodType<T>,
  options: GenerateOptions
): Promise<T> {
  const res = await api.post<{ text: string }>("/api/generate", {
    system: options.system,
    prompt: options.prompt,
    useWebSearch: Boolean(options.useWebSearch),
  });
  return parseModelJSON(schema, res.text);
}

/**
 * Calls the server-owned /api/generate/research endpoint so prompts cannot be overridden client-side.
 */
export async function generateResearchJSON<T>(
  schema: z.ZodType<T>,
  input: { topic: string; niche?: string; audience?: string; tone?: string; language?: import("./language").OutputLanguage }
): Promise<T> {
  const res = await api.post<{ text: string }>("/api/generate/research", input);
  return parseModelJSON(schema, res.text);
}

export function uid(): string {
  return crypto.randomUUID();
}

export function withIds<T>(items: T[]): Array<T & { id: string }> {
  return items.map((item) => ({ id: uid(), ...item }));
}
