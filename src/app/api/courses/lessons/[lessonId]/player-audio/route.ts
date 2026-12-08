import { NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir, unlink } from "fs/promises";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import path from "path";
import { randomUUID } from "crypto";
import { pool } from "@/lib/db";
import { isAdmin } from "@/lib/topic-player";

// One voiceover recording for an interactive lesson slide, streamed to
// the uploads volume the same way lesson videos are (see the video
// route's comment). Returns the URL the player stores as block.audioUrl.
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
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

export async function POST(request: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { lessonId } = await params;

  const { rows } = await pool.query(`SELECT id FROM course_lesson WHERE id = $1`, [lessonId]);
  if (!rows[0]) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });

  const contentType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const ext = EXT_BY_MIME[contentType];
  if (!ext) {
    return NextResponse.json({ error: "Unsupported recording format. Use MP3, M4A, WAV, OGG or WebM." }, { status: 400 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Recording is too large (200MB max)." }, { status: 413 });
  }
  if (!request.body) return NextResponse.json({ error: "No file provided." }, { status: 400 });

  const filename = `${lessonId}-${randomUUID()}${ext}`;
  const dir = path.join(process.cwd(), "public", "uploads", "lesson-audio");
  const filePath = path.join(dir, filename);
  let bytesWritten = 0;
  try {
    await mkdir(dir, { recursive: true });
    const source = Readable.fromWeb(request.body as import("stream/web").ReadableStream);
    source.on("data", (chunk: Buffer) => {
      bytesWritten += chunk.length;
      if (bytesWritten > MAX_UPLOAD_BYTES) source.destroy(new Error("Recording is too large (200MB max)."));
    });
    await pipeline(source, createWriteStream(filePath));
  } catch (err) {
    await unlink(filePath).catch(() => {});
    console.error(`lesson audio upload: failed writing to ${filePath}`, err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save the recording." }, { status: 500 });
  }
  return NextResponse.json({ url: `/api/uploads/lesson-audio/${filename}` });
}
