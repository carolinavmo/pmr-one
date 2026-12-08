import { getLecturePage } from "@/lib/lectures";
import { renderPlayer, sessionRole } from "@/lib/topic-player";

// The visitor build of a page's video lecture, framed by
// /conditions/<slug>/video. 404 when the page has no lecture.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/i.test(slug)) return new Response("Not found", { status: 404 });
  const role = await sessionRole();
  const page = await getLecturePage(slug, role === "editor" || role === "admin");
  // Visitor view from the editor (?draft=1): admins see their unpublished draft from this browser.
  const draft = new URL(request.url).searchParams.get("draft") === "1" && role === "admin";
  if (!page || (!page.modules && !draft)) return new Response("Not found", { status: 404 });
  return renderPlayer(
    { viewer: true, lessonId: slug, modules: page.modules ?? [], topicTitle: page.name, ...(draft ? { draftKey: `tp-lecture-draft-${slug}` } : {}) },
    `${page.name} · Video lesson`
  );
}
