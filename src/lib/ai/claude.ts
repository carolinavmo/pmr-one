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

// Which model each feature uses. Set in Railway (Variables) to switch
// without a code change; an unknown value falls back to the default.
//   AI_MODEL_ASK   — Ask this lesson       (default: Haiku 5.5)
//   AI_MODEL_TABLE — Table from screenshot (default: Haiku 5.5)
const KNOWN_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"] as const;
type KnownModel = (typeof KNOWN_MODELS)[number];
const DEFAULTS = { ask: "claude-haiku-5-5", table: "claude-haiku-5-5" } satisfies Record<string, KnownModel>;
const ENV = { ask: "AI_MODEL_ASK", table: "AI_MODEL_TABLE" } as const;

export function modelFor(feature: keyof typeof DEFAULTS): KnownModel {
  const v = process.env[ENV[feature]]?.trim();
  return v && (KNOWN_MODELS as readonly string[]).includes(v) ? (v as KnownModel) : DEFAULTS[feature];
}

// Server-side fallback: if the model declines a request, the API retries it
// on a suitable fallback model inside the same call. Haiku 5.5 has no
// server-side fallback, so nothing is sent for it.
export function fallbackParams(model: KnownModel): { betas?: ["server-side-fallback-2026-07-01"]; fallbacks?: "default" } {
  return model === "claude-haiku-5-5" ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
}
