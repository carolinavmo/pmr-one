import Anthropic from "@anthropic-ai/sdk";

// One shared client for the AI features (table from screenshot, Ask this
// lesson). The key comes from the environment only (Railway variable
// ANTHROPIC_API_KEY) — never hardcoded.
let client: Anthropic | null = null;
export function getClaude(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set — the AI features need it configured in the environment.");
  }
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

export const CLAUDE_MODEL = "claude-opus-5-5";
// Server-side fallback: if the model declines a request, the API retries it
// on a suitable fallback model inside the same call.
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";
