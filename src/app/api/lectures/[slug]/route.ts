import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getLecturePage, setLectureModules } from "@/lib/lectures";
import { isAdmin, readPublishedModules } from "@/lib/topic-player";

function revalidateLectureSurfaces() {
  revalidatePath("/[locale]/learn/[slug]", "page");
  revalidatePath("/[locale]/conditions/[slug]/video", "page");
}

// Publish: replaces the page's video lesson, all modules at once (admin only).
export async function PUT(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { slug } = await params;
  const page = await getLecturePage(slug, true);
  if (!page) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  const parsed = await readPublishedModules(request);
  if ("error" in parsed) return parsed.error;
  await setLectureModules(page.diseaseId, parsed.modules);
  revalidateLectureSurfaces();
  return NextResponse.json({ ok: true });
}

// Remove the page's lecture.
export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { slug } = await params;
  const page = await getLecturePage(slug, true);
  if (!page) return NextResponse.json({ error: "Page not found." }, { status: 404 });
  await setLectureModules(page.diseaseId, null);
  revalidateLectureSurfaces();
  return NextResponse.json({ ok: true });
}
