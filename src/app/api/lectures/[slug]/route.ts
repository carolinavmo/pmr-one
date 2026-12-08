import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getLecturePage, setLectureTopic } from "@/lib/lectures";
import { isAdmin, readPublishedTopic } from "@/lib/topic-player";

function revalidateLectureSurfaces() {
  revalidatePath("/[locale]/learn/[slug]", "page");
  revalidatePath("/[locale]/conditions/[slug]/video", "page");
}

// Publish: replaces the page's video lecture (admin only).
export async function PUT(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { slug } = await params;
  const page = await getLecturePage(slug, true);
  if (!page) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  const parsed = await readPublishedTopic(request);
  if ("error" in parsed) return parsed.error;
  await setLectureTopic(page.diseaseId, parsed.topic);
  revalidateLectureSurfaces();
  return NextResponse.json({ ok: true });
}

// Remove the page's lecture.
export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { slug } = await params;
  const page = await getLecturePage(slug, true);
  if (!page) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  await setLectureTopic(page.diseaseId, null);
  revalidateLectureSurfaces();
  return NextResponse.json({ ok: true });
}
