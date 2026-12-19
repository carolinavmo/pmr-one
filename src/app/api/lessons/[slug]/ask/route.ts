import { NextRequest } from "next/server";
import type Anthropic from "@anthropic-ai/sdk";
import { auth } from "@/auth";
import { getDiseaseBySlug } from "@/lib/disease-loader";
import { buildLessonText } from "@/lib/ai/lesson-text";
import { getClaude, modelFor, fallbackParams } from "@/lib/ai/claude";
import { parseAskStyle, askStyleInstructions, parseApproach, explainInstructions } from "@/lib/ai/ask-style";

// "Ask this lesson": a signed-in reader asks about the page they are on.
// Answers come from the lesson's own text (sent as a cached system block),
// cite sections as [6.2], and stream back as newline-delimited JSON:
//   {"t":"sections","sections":[...]}  once, first
//   {"t":"text","text":"..."}          many
//   {"t":"done"} | {"t":"error","message":"..."}

export const runtime = "nodejs";

const INSTRUCTIONS = `You answer questions from learners reading a lesson on PM&R Explained, a physical medicine and rehabilitation teaching platform. The full lesson follows this message.

How to answer:
- Base every answer on the lesson. Section headings are marked like "## [6] Physical examination" and "### [6.2] Palpation".
- After each claim taken from the lesson, cite the section in square brackets with its number only, e.g. [6.2] or [8.1]. Cite the most specific numbered section. Never invent a section number.
- If the lesson does not cover the question, say so plainly in one sentence. You may then add a brief, clearly labelled general note ("Outside this lesson:"), kept short and standard. Never present outside knowledge as if it came from the lesson.
- Keep the lesson's terminology. Length, tone and level follow the reader's chosen style below.
- Answer in the language the question is written in.
- This is education, not clinical advice. If someone asks what to do for a specific real patient, give the educational answer and remind them that decisions for a real patient belong with the treating clinician.
- Format with short paragraphs, "- " bullets and **bold** only. No headings, no tables.`;

const MAX_QUESTION = 1000;
const MAX_PASSAGE = 1600;
const MAX_TURNS = 8;
const LIMIT_PER_HOUR = 40;
const usage = new Map<string, number[]>();

function rateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (usage.get(userId) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= LIMIT_PER_HOUR) {
    usage.set(userId, recent);
    return true;
  }
  recent.push(now);
  usage.set(userId, recent);
  return false;
}

const json = (status: number, message: string) =>
  new Response(JSON.stringify({ t: "error", message }) + "\n", { status, headers: { "Content-Type": "application/x-ndjson" } });

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session) return json(401, "Sign in to ask questions about this lesson.");

  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as { question?: unknown; history?: unknown; locale?: unknown; style?: unknown; mode?: unknown; approach?: unknown } | null;
  const explain = body?.mode === "explain";
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) return json(400, "Type a question first.");
  // Explain turns may carry a quoted passage from the lesson.
  const limit = explain ? MAX_QUESTION + MAX_PASSAGE : MAX_QUESTION;
  if (question.length > limit) return json(400, `Keep questions under ${MAX_QUESTION} characters.`);
  const locale = typeof body?.locale === "string" ? body.locale : undefined;
  const style = parseAskStyle(body?.style);

  const disease = await getDiseaseBySlug(slug, locale);
  const canSeeUnpublished = session.user.role === "editor" || session.user.role === "admin";
  if (!disease || (disease.status !== "published" && !canSeeUnpublished)) return json(404, "This lesson could not be found.");

  if (rateLimited(session.user.id)) return json(429, "You've reached the limit of questions for this hour. Try again later.");

  // Earlier turns of this conversation, trimmed and validated.
  const history: Anthropic.Beta.BetaMessageParam[] = [];
  if (Array.isArray(body?.history)) {
    for (const turn of body.history.slice(-MAX_TURNS * 2)) {
      const t = turn as { role?: unknown; text?: unknown };
      if ((t.role === "user" || t.role === "assistant") && typeof t.text === "string" && t.text.trim()) {
        history.push({ role: t.role, content: t.text.slice(0, 6000) });
      }
    }
    while (history.length && history[0].role !== "user") history.shift();
    // Roles must alternate; drop a trailing user turn (it had no answer).
    if (history.length && history[history.length - 1].role === "user") history.pop();
  }

  const { text: lessonText, sections } = buildLessonText(disease.canonicalName, disease.blocks);
  const encoder = new TextEncoder();
  const send = (c: ReadableStreamDefaultController, obj: unknown) => {
    try {
      c.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
    } catch {
      // reader went away
    }
  };

  const model = modelFor("ask");
  const stream = new ReadableStream({
    async start(controller) {
      send(controller, { t: "sections", sections });
      try {
        const s = getClaude().beta.messages.stream(
          {
            model,
            max_tokens: 64000,
            ...fallbackParams(model),
            output_config: { effort: "low" },
            system: [
              { type: "text", text: INSTRUCTIONS },
              { type: "text", text: lessonText, cache_control: { type: "ephemeral" } },
              // after the cache breakpoint, so changing style keeps the lesson cached
              {
                type: "text",
                text: [askStyleInstructions(style, { explain }), explain ? explainInstructions(parseApproach(body?.approach)) : ""].filter(Boolean).join("\n\n"),
              },
            ],
            messages: [...history, { role: "user", content: question }],
          },
          { signal: req.signal }
        );
        for await (const ev of s) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") send(controller, { t: "text", text: ev.delta.text });
        }
        const final = await s.finalMessage();
        if (final.stop_reason === "refusal") send(controller, { t: "error", message: "This question can't be answered here. Try rephrasing it." });
        else send(controller, { t: "done" });
      } catch (err) {
        if (!req.signal.aborted) {
          console.error("ask-lesson", err);
          send(controller, { t: "error", message: "The answer could not be generated. Try again in a moment." });
        }
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
