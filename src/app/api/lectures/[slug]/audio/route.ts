import { NextResponse } from "next/server";
import { getLecturePage } from "@/lib/lectures";
import { isAdmin, saveVoiceover } from "@/lib/topic-player";

// One voiceover recording for a video lecture slide (admin only).
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { slug } = await params;
  const page = await getLecturePage(slug, true);
  if (!page) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  return saveVoiceover(request, "lecture-audio", page.diseaseId);
}
