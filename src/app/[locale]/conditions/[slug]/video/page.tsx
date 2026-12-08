import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link, getPathname } from "@/i18n/navigation";
import { getLecturePage } from "@/lib/lectures";
import { VideoLessonPlayer } from "@/components/video-lesson/VideoLessonPlayer";
import { LectureEditorFrame } from "@/components/video-lesson/LectureEditorFrame";

interface VideoLessonPageProps {
  params: Promise<{ slug: string }>;
}

// A library page's video lesson. Visitors get the narrated player;
// admins get the Topic Player editor right here (Publish inside it
// updates what visitors see).
export default async function VideoLessonPage({ params }: VideoLessonPageProps) {
  const { slug } = await params;
  const session = await auth();
  const role = session?.user.role;
  const isAdmin = role === "admin";
  const page = await getLecturePage(slug, role === "editor" || isAdmin);
  if (!page) notFound();
  const t = await getTranslations("lessonChooser");

  if (isAdmin) {
    // The editor fills the window. The way back, the lesson name and the links
    // to the written lesson and the visitor view are in the editor's own top bar,
    // so the page passes it its locale-prefixed links.
    const locale = await getLocale();
    const back = getPathname({ href: `/learn/${page.slug}`, locale });
    const written = getPathname({ href: `/conditions/${page.slug}`, locale });
    const src = `/player/lecture/${page.slug}/edit?${new URLSearchParams({ back, written })}`;
    return (
      <main className="mx-auto flex w-full max-w-none flex-col px-3 pt-3 pb-10">
        <h1 className="sr-only">{page.name}</h1>
        <LectureEditorFrame src={src} title={t("editorTitle", { title: page.name })} />
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-6 pt-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* The lesson name is in the player's own title bar, so here it is for screen readers only. */}
        <div className="flex items-center">
          <Link href={`/learn/${page.slug}`} className="font-ui text-sm text-secondary hover:text-accent">
            {t("backToChoice")}
          </Link>
          <h1 className="sr-only">{page.name}</h1>
        </div>
        <Link
          href={`/conditions/${page.slug}`}
          className="rounded-md border border-border px-3 py-1.5 font-ui text-sm text-primary hover:border-accent hover:text-accent"
        >
          {t("switchToWritten")}
        </Link>
      </div>

      {page.modules !== null ? (
        <VideoLessonPlayer slug={page.slug} frameTitle={t("frameTitle", { title: page.name })} />
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-surface-card px-6 py-12 text-center">
          <p className="font-ui text-sm text-secondary">{t("noVideo")}</p>
        </div>
      )}
    </main>
  );
}
