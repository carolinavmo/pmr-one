import { NextResponse } from "next/server";
import { setLessonPlayerTopic } from "@/lib/courses";
import { isAdmin, isTopicShape } from "@/lib/topic-player";
import { revalidateCourseSurfaces } from "@/lib/revalidation";

// Topic JSON carries its pictures as data URLs, so it can be a few MB;
// voiceovers are uploaded separately (player-audio) and referenced by URL.
const MAX_TOPIC_BYTES = 40 * 1024 * 1024;

// Publish: replaces the lesson's interactive topic.
export async function PUT(request: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { lessonId } = await params;
  const text = await request.text();
  if (text.length > MAX_TOPIC_BYTES) {
    return NextResponse.json({ error: "This lesson is too large to publish (40MB max). Use smaller pictures." }, { status: 413 });
  }
  let topic: unknown;
  try {
    topic = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "That isn't a valid lesson file." }, { status: 400 });
  }
  if (!isTopicShape(topic)) {
    return NextResponse.json({ error: "That isn't a valid lesson file." }, { status: 400 });
  }
  // Recordings must already be uploaded: an IndexedDB key means one was missed.
  for (const block of topic.blocks as Record<string, unknown>[]) delete block.audio;
  const ok = await setLessonPlayerTopic(lessonId, topic);
  if (!ok) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  revalidateCourseSurfaces();
  return NextResponse.json({ ok: true });
}

// Remove the interactive version from the lesson.
export async function DELETE(_request: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { lessonId } = await params;
  const ok = await setLessonPlayerTopic(lessonId, null);
  if (!ok) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  revalidateCourseSurfaces();
  return NextResponse.json({ ok: true });
}
