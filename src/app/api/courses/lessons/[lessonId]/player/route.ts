import { NextResponse } from "next/server";
import { setLessonPlayerTopic } from "@/lib/courses";
import { isAdmin, readPublishedTopic } from "@/lib/topic-player";
import { revalidateCourseSurfaces } from "@/lib/revalidation";

// Publish: replaces the lesson's interactive topic.
export async function PUT(request: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { lessonId } = await params;
  const parsed = await readPublishedTopic(request);
  if ("error" in parsed) return parsed.error;
  const ok = await setLessonPlayerTopic(lessonId, parsed.topic);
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
