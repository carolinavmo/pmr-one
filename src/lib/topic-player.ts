import { createWriteStream } from "fs";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import path from "path";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";

// The Topic Player (src/player/topic-player.html) is a self-contained
// authoring + playback app. The site serves it as-is and injects a
// window.TP_SITE config ahead of its script — the player reads that to
// switch into the locked-down visitor build or the admin editor with
// Publish (see the "website integration" notes inside the file).

let cachedHtml: string | null = null;
async function playerHtml(): Promise<string> {
  if (cachedHtml && process.env.NODE_ENV === "production") return cachedHtml;
  cachedHtml = await readFile(path.join(process.cwd(), "src", "player", "topic-player.html"), "utf8");
  return cachedHtml;
}

export type PlayerSiteConfig =
  | { viewer: true; lessonId: string; topic: unknown; topicTitle?: string }
  // Video lessons: an ordered list of modules, each one Topic Player topic.
  // draftKey: an admin opening Visitor view from the editor sees their unpublished draft.
  | { viewer: true; lessonId: string; modules: unknown[]; topicTitle?: string; draftKey?: string }
  | {
      admin: true;
      lessonId: string;
      title: string;
      modules: unknown[] | null;
      draftKey: string;
      publishUrl: string;
      audioUploadUrl: string;
      noun: "lecture";
      // Links shown in the editor's own top bar (the lesson page has no title row above it).
      lessonUrl?: string;
      writtenUrl?: string;
      visitorUrl?: string;
      // ElevenLabs voice generation for this lecture (see /api/lectures/[slug]/voice).
      voiceGenUrl?: string;
      voiceGenReady?: boolean;
    }
  | {
      admin: true;
      lessonId: string;
      title: string;
      topic: unknown | null;
      draftKey: string;
      publishUrl: string;
      audioUploadUrl: string;
      // Omitted when the editor is embedded in a site page (video lectures).
      backUrl?: string;
      // Wording in the editor chrome: "Publish to lesson" vs "Publish to lecture".
      noun?: "lesson" | "lecture";
    };

export async function renderPlayer(config: PlayerSiteConfig, pageTitle: string): Promise<Response> {
  const html = await playerHtml();
  // JSON inside a <script>: escape "<" so a "</script>" in topic text
  // can't end the tag early.
  const json = JSON.stringify(config).replace(/</g, "\\u003c");
  const out = html
    // Function replacements: a "$&" or "$'" in topic text must stay literal.
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(pageTitle)}</title>`)
    .replace("<script>\n{", () => `<script>window.TP_SITE=${json};</script>\n<script>\n{`);
  return new Response(out, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      // Only this site may frame the player (course lesson pages).
      "Content-Security-Policy": "frame-ancestors 'self'",
      "X-Robots-Tag": "noindex",
    },
  });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

export async function sessionRole() {
  const session = await auth();
  return session?.user.role ?? null;
}

// The lesson editor and everything that writes a lesson's topic or
// voiceovers is admin-only (not editor): an explicit product decision
// for the Topic Player, stricter than the rest of the course editor.
export async function isAdmin() {
  return (await sessionRole()) === "admin";
}

// Minimal shape check before a topic is stored: an object with a
// blocks array, each block a typed object. The player itself owns the
// finer schema.
export function isTopicShape(value: unknown): value is { title?: unknown; blocks: { type: string }[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const blocks = (value as { blocks?: unknown }).blocks;
  return (
    Array.isArray(blocks) &&
    blocks.every((b) => b && typeof b === "object" && typeof (b as { type?: unknown }).type === "string")
  );
}

// Topic JSON carries its pictures as data URLs, so it can be a few MB;
// voiceovers are uploaded separately (saveVoiceover) and referenced by URL.
const MAX_TOPIC_BYTES = 40 * 1024 * 1024;

async function readJsonBody(request: Request): Promise<{ value: unknown } | { error: Response }> {
  const text = await request.text();
  if (text.length > MAX_TOPIC_BYTES) {
    return { error: NextResponse.json({ error: "This lesson is too large to publish (40MB max). Use smaller pictures." }, { status: 413 }) };
  }
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { error: invalidLesson() };
  }
}

const invalidLesson = () => NextResponse.json({ error: "That isn't a valid lesson file." }, { status: 400 });

// Recordings must already be uploaded: an IndexedDB key means one was missed.
function stripLocalAudio(topic: { blocks: { type: string }[] }) {
  for (const block of topic.blocks as Record<string, unknown>[]) delete block.audio;
}

// Body of a lesson Publish request → the topic to store, or the error response.
export async function readPublishedTopic(request: Request): Promise<{ topic: object } | { error: Response }> {
  const body = await readJsonBody(request);
  if ("error" in body) return body;
  if (!isTopicShape(body.value)) return { error: invalidLesson() };
  stripLocalAudio(body.value);
  return { topic: body.value };
}

// Body of a video-lesson Publish request ({ modules: [topic, ...] }) →
// the modules to store, or the error response.
export async function readPublishedModules(request: Request): Promise<{ modules: object[] } | { error: Response }> {
  const body = await readJsonBody(request);
  if ("error" in body) return body;
  const modules = (body.value as { modules?: unknown } | null)?.modules;
  if (!Array.isArray(modules) || modules.length === 0 || !modules.every(isTopicShape)) return { error: invalidLesson() };
  modules.forEach(stripLocalAudio);
  return { modules };
}

// One voiceover recording, streamed to the uploads volume the same way
// lesson videos are. Responds with the URL the player stores as
// block.audioUrl.
const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
const AUDIO_EXT_BY_MIME: Record<string, string> = {
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac": ".aac",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/wave": ".wav",
  "audio/ogg": ".ogg",
  "audio/webm": ".weba",
};

// Save generated audio (e.g. ElevenLabs output) next to uploaded recordings; returns its URL.
export async function saveAudioBuffer(buf: Buffer, folder: "lesson-audio" | "lecture-audio", namePrefix: string, ext: string): Promise<string> {
  const filename = `${namePrefix}-${randomUUID()}${ext}`;
  const dir = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), buf);
  return `/api/uploads/${folder}/${filename}`;
}

export async function saveVoiceover(request: Request, folder: "lesson-audio" | "lecture-audio", namePrefix: string): Promise<Response> {
  const contentType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const ext = AUDIO_EXT_BY_MIME[contentType];
  if (!ext) {
    return NextResponse.json({ error: "Unsupported recording format. Use MP3, M4A, WAV, OGG or WebM." }, { status: 400 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "Recording is too large (200MB max)." }, { status: 413 });
  }
  if (!request.body) return NextResponse.json({ error: "No file provided." }, { status: 400 });

  const filename = `${namePrefix}-${randomUUID()}${ext}`;
  const dir = path.join(process.cwd(), "public", "uploads", folder);
  const filePath = path.join(dir, filename);
  let bytesWritten = 0;
  try {
    await mkdir(dir, { recursive: true });
    const source = Readable.fromWeb(request.body as import("stream/web").ReadableStream);
    source.on("data", (chunk: Buffer) => {
      bytesWritten += chunk.length;
      if (bytesWritten > MAX_AUDIO_BYTES) source.destroy(new Error("Recording is too large (200MB max)."));
    });
    await pipeline(source, createWriteStream(filePath));
  } catch (err) {
    await unlink(filePath).catch(() => {});
    console.error(`voiceover upload: failed writing to ${filePath}`, err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save the recording." }, { status: 500 });
  }
  return NextResponse.json({ url: `/api/uploads/${folder}/${filename}` });
}
