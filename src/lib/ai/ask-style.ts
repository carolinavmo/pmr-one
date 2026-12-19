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

// "Explain" mode: re-teach something from the lesson in a different way.
export const EXPLAIN_APPROACHES = [
  { value: "simpler", label: "Simpler" },
  { value: "analogy", label: "With an analogy" },
  { value: "steps", label: "Step by step" },
  { value: "picture", label: "As a picture" },
  { value: "why", label: "Why it matters" },
  { value: "different", label: "A different angle" },
] as const;
export type ExplainApproach = (typeof EXPLAIN_APPROACHES)[number]["value"];

export function parseApproach(raw: unknown): ExplainApproach {
  return EXPLAIN_APPROACHES.some((a) => a.value === raw) ? (raw as ExplainApproach) : "simpler";
}

const APPROACH: Record<ExplainApproach, string> = {
  simpler:
    "Approach — simpler: re-explain in the plainest words possible, as to someone meeting the topic for the first time. Replace or define every technical term; short sentences; one idea at a time.",
  analogy:
    "Approach — analogy: build ONE vivid everyday analogy (mechanical, household, sport…), then map each part of the analogy back to the real anatomy or clinical idea, and say briefly where the analogy breaks down.",
  steps:
    "Approach — step by step: break it into a short numbered sequence (cause → effect, or structure → function → clinical consequence). Each step one line.",
  picture:
    "Approach — as a picture: describe a simple mental image or sketch the reader could draw (shapes, positions, arrows), walking through it in order, then tie it back to the concept.",
  why:
    "Approach — why it matters: start from the practical consequence (what goes wrong, what you see in a patient, why an exam asks it), then work back to the underlying idea.",
  different:
    "Approach — a different angle: explain it from a starting point the lesson does NOT use (e.g. the opposite case, a comparison with a look-alike, or the patient's experience). Do not repeat the lesson's own wording.",
};

export function explainInstructions(approach: ExplainApproach): string {
  return `Mode: EXPLAIN. The reader found something in this lesson hard to understand and wants it taught again, more simply or in a different way than the lesson does.
- Teach, don't summarise: never just paraphrase the lesson's sentences in the same order.
- Facts must come from the lesson (cite sections as usual). Analogies, images and everyday comparisons may come from general knowledge, but must not introduce new clinical claims; any extra fact goes on a line starting "Outside this lesson:".
- If the reader quoted a passage, explain that passage. If they ask a follow-up, keep explaining the same thing unless they change topic.
- Finish with one short line starting "**Check yourself:**" — a quick question the reader can answer to test their understanding (no answer given).
- ${APPROACH[approach]}`;
}
