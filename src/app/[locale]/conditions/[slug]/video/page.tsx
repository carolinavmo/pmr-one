import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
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

  return (
    // Admins get the editor across the whole window: a single compact row
    // above it, no width cap (the library rail is hidden here too, see SidebarFrame).
    <main className={`mx-auto flex w-full flex-col ${isAdmin ? "max-w-none gap-2 px-3 pt-2 pb-0" : "max-w-7xl gap-5 px-6 py-10"}`}>
      {!isAdmin && (
        <Link href={`/learn/${page.slug}`} className="font-ui text-sm text-secondary hover:text-accent">
          {t("backToChoice")}
        </Link>
      )}

      <div className={`flex flex-wrap justify-between gap-3 ${isAdmin ? "items-center" : "items-end"}`}>
        {isAdmin ? (
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <Link href={`/learn/${page.slug}`} className="font-ui text-sm text-secondary hover:text-accent">
              {t("backToChoice")}
            </Link>
            <h1 className="font-heading text-lg font-black text-primary">{page.name}</h1>
            <span className="font-ui text-xs text-secondary">{t("editorNote")}</span>
          </div>
        ) : (
          <h1 className="font-heading text-2xl font-black text-primary">{page.name}</h1>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && page.modules !== null && (
            // Plain <a>: /player is a standalone document outside the [locale] app.
            <a
              href={`/player/lecture/${page.slug}?mode=narrate`}
              target="_blank"
              rel="noopener"
              className="rounded-md border border-border px-3 py-1.5 font-ui text-sm text-primary hover:border-accent hover:text-accent"
            >
              {t("previewVisitor")} ↗
            </a>
          )}
          <Link
            href={`/conditions/${page.slug}`}
            className="rounded-md border border-border px-3 py-1.5 font-ui text-sm text-primary hover:border-accent hover:text-accent"
          >
            {t("switchToWritten")}
          </Link>
        </div>
      </div>

      {isAdmin ? (
        <LectureEditorFrame src={`/player/lecture/${page.slug}/edit`} title={t("editorTitle", { title: page.name })} />
      ) : page.modules !== null ? (
        <VideoLessonPlayer
          slug={page.slug}
          modules={page.modules.map((m, i) => ({
            title: m.title || t("moduleN", { n: i + 1 }),
            meta: t("moduleSlides", { n: Array.isArray(m.blocks) ? m.blocks.length : 0 }),
          }))}
          frameTitle={t("frameTitle", { title: page.name })}
          modulesLabel={t("modulesLabel")}
          nowPlayingLabel={t("nowPlaying")}
          doneLabel={t("moduleDone")}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-surface-card px-6 py-12 text-center">
          <p className="font-ui text-sm text-secondary">{t("noVideo")}</p>
        </div>
      )}
    </main>
  );
}
