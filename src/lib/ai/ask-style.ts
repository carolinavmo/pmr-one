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
  student: "Level: a medical student. Use clear sentences and briefly explain technical terms the first time they appear, but keep the proper medical and anatomical terms themselves.",
  resident: "Level: a PM&R resident. Assume clinical knowledge; focus on assessment, decision points and management.",
  board: "Level: board-exam preparation. Use high-yield framing: lead with the testable fact, flag classic pitfalls and look-alikes when the lesson covers them.",
};

// In Explain mode the voice is fixed (professor teaching a student), so the
// reader's tone and length choices are left out; level and extras still apply.
export function askStyleInstructions(s: AskStyle, opts: { explain?: boolean } = {}): string {
  const lines = opts.explain ? [LEVEL[s.level]] : [TONE[s.tone], LENGTH[s.length], LEVEL[s.level]];
  if (s.extras.includes("mnemonic")) lines.push("If a short, accurate mnemonic genuinely helps remember the answer, add one (label it \"Mnemonic:\"). Do not force one.");
  if (s.extras.includes("related") && !opts.explain) lines.push("When other sections of the lesson are closely related, end with one line: \"See also:\" followed by their section numbers in square brackets.");
  if (s.extras.includes("takeaway") && !opts.explain) lines.push("Finish with a final line starting \"**Key takeaway:**\" giving the single most important point in one sentence.");
  if (s.length === "short" && !opts.explain) lines.push("Even with these extras, keep the whole answer brief.");
  return "Answer style chosen by this reader (apply it; the rules above still take priority):\n- " + lines.join("\n- ");
}

// "Explain" mode: re-teach something from the lesson in a different way.
export const EXPLAIN_APPROACHES = [
  { value: "simpler", label: "Even simpler" },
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
    "Keep it as simple as you can: short sentences, one idea at a time, simple sentence structure (keep the proper anatomical terms). If this is a repeat request, go even simpler than your last explanation.",
  analogy:
    "Teach it through ONE everyday analogy (mechanical, household, sport…): introduce the analogy, then map each part of it back to the real anatomy or clinical idea, and say briefly where the analogy stops working.",
  steps:
    "Teach it as a short numbered sequence the student can follow (structure → function → what happens in the patient), one line per step.",
  picture:
    "Teach it by guiding the student to draw a simple sketch in their head or on paper (shapes, positions, arrows), walking through it in order, then tie it back to the idea.",
  why:
    "Teach it starting from why it matters: what goes wrong, what you would see in a patient, or why exams ask it, then work back to the idea itself.",
  different:
    "Teach it from a starting point the lesson does NOT use (the opposite case, a comparison with a look-alike, or the patient's experience). Do not reuse the lesson's wording.",
};

export function explainInstructions(approach: ExplainApproach): string {
  return `Mode: EXPLAIN. A student selected a phrase or passage from this lesson because they don't fully understand it. Teach it to them.
Voice: you are their professor in a one-to-one tutorial, explaining at the whiteboard. Speak directly to the student ("you", "let's", "notice that…"), warm, patient and clear. Never condescending, never a dry summary.
How to teach it:
- Start by saying in one or two plain sentences what the phrase actually means.
- Then unpack it: explain each technical word or idea in it, simply, and build up the reasoning step by step so the student sees WHY it is true, not just what it says.
- Where it helps, give one concrete clinical example that makes it click (a patient, a movement, an examination finding). Use real anatomy and clinical situations, NOT analogies, metaphors or everyday comparisons ("think of it like…", "imagine a…"), unless the student explicitly asked for an analogy.
- Explain it as your own teaching. Never refer to the lesson or the text in your sentences: no "the lesson says", "according to the lesson", "the passage", "this section explains", "as mentioned". Just teach.
- No section numbers at all: this overrides the rule above about citing sections. Never write [6.2]-style citations, "section 6.2", "See also" lines or any other reference to where something sits in the lesson.
- Keep it focused on the selected phrase: around 80–140 words in total (including the key takeaway), two or three short paragraphs, bullets only where they truly help. Be economical: no warm-up sentence, no repetition.
- Put the key terms and the most important words in **bold** (about 3–6 per explanation, a word or short phrase each, never whole sentences), so the student can scan the essentials at a glance.
- Terminology: always use correct medical and anatomical terms, the way a clinician teaches: clavicle (not "collarbone"), scapula (not "shoulder blade"), humerus (not "upper arm bone"), sternum (not "breastbone"), patella (not "kneecap"), and likewise for every structure, movement (abduction, flexion, external rotation) and finding. Make it simple through the explanation, never by swapping a term for its everyday name. Do not add lay synonyms in brackets.
- Facts must come from the lesson's content; any extra fact goes on a line starting "Outside this lesson:".
- End with one final line starting "**Key takeaway:**" — the single most important point in one sentence. Do not add any quiz or "check yourself" question.
- If the student asks a follow-up, keep teaching the same idea in the same voice unless they change topic.
- ${APPROACH[approach]}`;
}
