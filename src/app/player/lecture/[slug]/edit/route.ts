import { getLecturePage } from "@/lib/lectures";
import { isAdmin, renderPlayer } from "@/lib/topic-player";

// Only same-site paths ("/en/learn/x"), never another origin.
const sitePath = (v: string | null) => (v && /^\/(?!\/)[\w\-/]*$/.test(v) ? v : undefined);

// Admin-only lecture editor, embedded on /conditions/<slug>/video.
// Anyone else gets a plain 404 — the route shouldn't advertise itself.
// The page passes its own (locale-prefixed) links in the query: ?back=…&written=…
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/i.test(slug) || !(await isAdmin())) return new Response("Not found", { status: 404 });
  const page = await getLecturePage(slug, true);
  if (!page) return new Response("Not found", { status: 404 });
  const q = new URL(request.url).searchParams;
  return renderPlayer(
    {
      admin: true,
      lessonId: slug,
      title: page.name,
      modules: page.modules,
      draftKey: `tp-lecture-draft-${slug}`,
      publishUrl: `/api/lectures/${slug}`,
      audioUploadUrl: `/api/lectures/${slug}/audio`,
      noun: "lecture",
      lessonUrl: sitePath(q.get("back")),
      writtenUrl: sitePath(q.get("written")),
      visitorUrl: `/player/lecture/${slug}?mode=narrate&draft=1`,
      voiceGenUrl: `/api/lectures/${slug}/voice`,
      voiceGenReady: !!(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID),
    },
    `Edit · ${page.name}`
  );
}
