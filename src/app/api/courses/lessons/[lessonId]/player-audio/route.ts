import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isAdmin, saveVoiceover } from "@/lib/topic-player";

// One voiceover recording for an interactive lesson slide.
export async function POST(request: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { lessonId } = await params;
  const { rows } = await pool.query(`SELECT id FROM course_lesson WHERE id = $1`, [lessonId]);
  if (!rows[0]) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  return saveVoiceover(request, "lesson-audio", lessonId);
}
