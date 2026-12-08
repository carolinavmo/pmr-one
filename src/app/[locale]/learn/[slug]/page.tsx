import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BookOpenText, MonitorPlay } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { getDiseaseBySlug } from "@/lib/disease-loader";
import { getLecturePage } from "@/lib/lectures";
import { estimateReadingMinutes } from "@/lib/reading-time";

interface ChooserPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

// What a topic opens to from the library (sidebar, search, browse
// cards): a choice between the written page (/conditions/<slug>) and
// its video lesson (/conditions/<slug>/video). Direct links to either
// still go straight there.
export default async function LessonChooserPage({ params }: ChooserPageProps) {
  const { slug, locale } = await params;
  const session = await auth();
  const role = session?.user.role;
  const canSeeUnpublished = role === "editor" || role === "admin";
  const isAdmin = role === "admin";
  const [disease, lecture] = await Promise.all([getDiseaseBySlug(slug, locale), getLecturePage(slug, canSeeUnpublished)]);
  if (!disease || !lecture) notFound();
  if (disease.status !== "published" && !canSeeUnpublished) notFound();
  const t = await getTranslations("lessonChooser");

  const minutes = estimateReadingMinutes(disease.blocks);
  const slides = slideCount(lecture.topic);
  const hasVideo = lecture.topic !== null;
  const videoOpen = hasVideo || isAdmin;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-16">
      <h1 className="font-heading text-3xl font-black text-balance text-primary">
        {t("chooseTitle", { title: disease.canonicalName })}
      </h1>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Choice
          href={`/conditions/${slug}`}
          icon={BookOpenText}
          title={t("written")}
          description={t("writtenDesc")}
          meta={t("writtenMeta", { minutes })}
        />
        {videoOpen ? (
          <Choice
            href={`/conditions/${slug}/video`}
            icon={MonitorPlay}
            title={t("video")}
            description={t("videoDesc")}
            meta={hasVideo ? t("videoMeta", { count: slides }) : t("notCreated")}
            action={isAdmin ? (hasVideo ? t("editVideo") : t("createVideo")) : undefined}
          />
        ) : (
          <div
            aria-disabled="true"
            className="flex flex-col gap-3 rounded-2xl border border-dashed border-border bg-surface-card p-6 opacity-75"
          >
            <span className="flex size-11 items-center justify-center rounded-full bg-border/40 text-secondary">
              <MonitorPlay className="size-5" aria-hidden="true" />
            </span>
            <span className="font-heading text-xl font-semibold text-primary">{t("video")}</span>
            <span className="font-ui text-sm text-secondary">{t("videoDesc")}</span>
            <span className="font-ui text-xs font-semibold text-secondary">{t("comingSoon")}</span>
          </div>
        )}
      </div>
    </main>
  );
}

function Choice({
  href,
  icon: Icon,
  title,
  description,
  meta,
  action,
}: {
  href: string;
  icon: typeof MonitorPlay;
  title: string;
  description: string;
  meta: string;
  action?: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-2xl border border-border bg-surface-card p-6 transition-colors duration-base hover:border-accent focus-visible:border-accent"
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-accent/10 text-accent">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="font-heading text-xl font-semibold text-primary group-hover:text-accent">{title} →</span>
      <span className="font-ui text-sm text-secondary">{description}</span>
      <span className="font-ui text-xs font-semibold text-accent">{action ?? meta}</span>
    </Link>
  );
}

function slideCount(topic: unknown): number {
  const blocks = (topic as { blocks?: unknown } | null)?.blocks;
  return Array.isArray(blocks) ? blocks.length : 0;
}
