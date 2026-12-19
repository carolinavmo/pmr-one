// Reader-chosen answer style for "Ask this lesson". Shared by the panel (labels,
// defaults) and the route (instructions). Only these fixed values are accepted,
// so a reader can change tone and length but never the grounding/safety rules.

export const ASK_STYLE_OPTIONS = {
  tone: [
    { value: "warm", label: "Warm tutor" },
    { value: "clinical", label: "Neutral, clinical" },
    { value: "peer", label: "Senior resident" },
  ],
  length: [
    { value: "short", label: "One line" },
    { value: "standard", label: "Standard" },
    { value: "detailed", label: "Detailed" },
  ],
  level: [
    { value: "student", label: "Medical student" },
    { value: "resident", label: "Resident" },
    { value: "board", label: "Board exam" },
  ],
} as const;

export const ASK_STYLE_EXTRAS = [
  { value: "takeaway", label: "End with a key takeaway" },
  { value: "mnemonic", label: "Add a mnemonic when useful" },
  { value: "related", label: "Point to related sections" },
] as const;

type Opt<K extends keyof typeof ASK_STYLE_OPTIONS> = (typeof ASK_STYLE_OPTIONS)[K][number]["value"];
export type AskStyle = {
  tone: Opt<"tone">;
  length: Opt<"length">;
  level: Opt<"level">;
  extras: (typeof ASK_STYLE_EXTRAS)[number]["value"][];
};

export const DEFAULT_ASK_STYLE: AskStyle = { tone: "warm", length: "standard", level: "student", extras: ["takeaway", "related"] };

export function parseAskStyle(raw: unknown): AskStyle {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = <K extends keyof typeof ASK_STYLE_OPTIONS>(k: K): Opt<K> =>
    (ASK_STYLE_OPTIONS[k] as readonly { value: string }[]).some((o) => o.value === r[k]) ? (r[k] as Opt<K>) : (DEFAULT_ASK_STYLE[k] as Opt<K>);
  const extras = Array.isArray(r.extras)
    ? ASK_STYLE_EXTRAS.map((e) => e.value).filter((v) => (r.extras as unknown[]).includes(v))
    : DEFAULT_ASK_STYLE.extras;
  return { tone: pick("tone"), length: pick("length"), level: pick("level"), extras };
}

const TONE = {
  warm: "Tone: a warm, encouraging tutor. Friendly and supportive, never patronising; acknowledge when something is genuinely tricky.",
  clinical: "Tone: neutral and clinical, like a concise reference text. No small talk, no encouragement, no exclamation marks.",
  peer: "Tone: peer-to-peer, like a senior resident explaining on the ward: direct, practical, collegial, with the occasional real-world tip that the lesson supports.",
};
const LENGTH = {
  short: "Length: one or two sentences only, with the citation. No lists.",
  standard: "Length: concise, usually 2–6 sentences or a short list.",
  detailed: "Length: detailed, up to about 250 words. Explain the reasoning (why, not just what), using short paragraphs or bullets.",
};
const LEVEL = {
  student: "Level: a medical student. Use plain language and briefly explain terms the first time they appear.",
  resident: "Level: a PM&R resident. Assume clinical knowledge; focus on assessment, decision points and management.",
  board: "Level: board-exam preparation. Use high-yield framing: lead with the testable fact, flag classic pitfalls and look-alikes when the lesson covers them.",
};

export function askStyleInstructions(s: AskStyle): string {
  const lines = [TONE[s.tone], LENGTH[s.length], LEVEL[s.level]];
  if (s.extras.includes("mnemonic")) lines.push("If a short, accurate mnemonic genuinely helps remember the answer, add one (label it \"Mnemonic:\"). Do not force one.");
  if (s.extras.includes("related")) lines.push("When other sections of the lesson are closely related, end with one line: \"See also:\" followed by their section numbers in square brackets.");
  if (s.extras.includes("takeaway")) lines.push("Finish with a final line starting \"**Key takeaway:**\" giving the single most important point in one sentence.");
  if (s.length === "short") lines.push("Even with these extras, keep the whole answer brief.");
  return "Answer style chosen by this reader (apply it; the rules above still take priority):\n- " + lines.join("\n- ");
}
