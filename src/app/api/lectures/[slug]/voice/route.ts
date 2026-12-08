import { NextResponse } from "next/server";
import { getLecturePage } from "@/lib/lectures";
import { isAdmin, saveAudioBuffer } from "@/lib/topic-player";

// Generate one slide's voiceover with ElevenLabs (admin only).
// Called only when an admin presses "Generate voice" in the lecture editor; the MP3 is
// saved like an uploaded recording and visitors just play that file, so credits are
// spent once per generation, never per view.
// Server env: ELEVENLABS_API_KEY (required), ELEVENLABS_VOICE_ID (required),
// ELEVENLABS_MODEL_ID (optional, default eleven_v4_turbo).
const MAX_CHARS = 10_000;
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(-n) : undefined);

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { slug } = await params;
  const page = await getLecturePage(slug, true);
  if (!page) return NextResponse.json({ error: "Page not found." }, { status: 404 });

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  const modelId = process.env.ELEVENLABS_MODEL_ID || "eleven_v4_turbo";
  if (!apiKey || !voiceId) {
    return NextResponse.json(
      { error: "ElevenLabs isn't set up on the server yet: add ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID to the Railway variables." },
      { status: 503 }
    );
  }

  let body: { text?: unknown; previousText?: unknown; nextText?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return NextResponse.json({ error: "This slide's script is empty." }, { status: 400 });
  if (text.length > MAX_CHARS) return NextResponse.json({ error: `Script is too long (${text.length} characters, ${MAX_CHARS} max per slide).` }, { status: 400 });
  // Neighbouring slides' text keeps the tone continuous across slides; it is context only.
  const previousText = clip(body.previousText, 1000);
  const nextText = typeof body.nextText === "string" ? body.nextText.slice(0, 1000) : undefined;

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: modelId, ...(previousText ? { previous_text: previousText } : {}), ...(nextText ? { next_text: nextText } : {}) }),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 400);
    console.error(`ElevenLabs ${res.status} (model ${modelId}): ${detail}`);
    let msg = "";
    try {
      const j = JSON.parse(detail);
      msg = typeof j?.detail === "string" ? j.detail : typeof j?.detail?.message === "string" ? j.detail.message : "";
    } catch {}
    return NextResponse.json({ error: `ElevenLabs refused the request (${res.status})${msg ? `: ${msg}` : "."}`, model: modelId }, { status: 502 });
  }
  const out = (await res.json()) as {
    audio_base64?: string;
    alignment?: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } | null;
    normalized_alignment?: unknown;
  };
  if (!out.audio_base64) return NextResponse.json({ error: "ElevenLabs returned no audio." }, { status: 502 });
  const url = await saveAudioBuffer(Buffer.from(out.audio_base64, "base64"), "lecture-audio", `${page.diseaseId}-tts`, ".mp3");
  return NextResponse.json({ url, model: modelId, characters: text.length, alignment: out.alignment ?? null });
}

// Credits left on the ElevenLabs plan (admin only), shown in the editor's voice box.
// Read-only call: it costs no credits.
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Not set up." }, { status: 503 });
  const res = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": apiKey }, cache: "no-store" });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    console.error(`ElevenLabs subscription ${res.status}: ${detail}`);
    return NextResponse.json(
      { error: res.status === 401 ? "The API key can't read the plan's usage (give it the User: Read permission in ElevenLabs)." : `ElevenLabs answered ${res.status}.` },
      { status: 502 }
    );
  }
  const s = (await res.json()) as { character_count?: number; character_limit?: number; next_character_count_reset_unix?: number; tier?: string };
  const used = Number(s.character_count) || 0, limit = Number(s.character_limit) || 0;
  return NextResponse.json({ used, limit, left: Math.max(0, limit - used), resetAt: s.next_character_count_reset_unix ?? null, tier: s.tier ?? null });
}
