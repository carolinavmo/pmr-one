import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { getCourseBySlug } from "@/lib/courses";
import { LessonPlayer } from "@/components/courses/LessonPlayer";

interface LessonPageProps {
  params: Promise<{ slug: string; lessonId: string }>;
}

export default async function LessonPage({ params }: LessonPageProps) {
  const { slug, lessonId } = await params;
  const session = await auth();
  const isEditor = session?.user.role === "editor" || session?.user.role === "admin";
  const course = await getCourseBySlug(slug, session?.user.id ?? null, isEditor);
  if (!course) notFound();

  // Flatten every module's lessons in display order to find the
  // current lesson and its prev/next neighbors — cheap over an
  // already-fetched tree, no extra query needed.
  const flatLessons = course.modules.flatMap((m) => m.lessons);
  const index = flatLessons.findIndex((l) => l.id === lessonId);
  const lesson = flatLessons[index];
  if (!lesson) notFound();
  if (!lesson.videoUrl && !lesson.hasInteractive && !isEditor) notFound();
  const isAdmin = session?.user.role === "admin";

  const t = await getTranslations("courses");

  return (
    <main
      className={`mx-auto flex w-full flex-col gap-6 px-6 py-16 ${lesson.hasInteractive ? "max-w-6xl" : "max-w-3xl"}`}
    >
      <Link href={`/courses/${course.slug}`} className="font-ui text-sm text-secondary hover:text-accent">
        {t("backToCourse", { title: course.title })}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl text-primary">{lesson.title}</h1>
          {lesson.description && <p className="mt-1 font-ui text-sm text-secondary">{lesson.description}</p>}
        </div>
        {isAdmin && (
          // Plain <a>: /player is a standalone document outside the [locale] app.
          <a
            href={`/player/${lesson.id}/edit`}
            target="_blank"
            rel="noopener"
            className="shrink-0 rounded-md border border-border px-3 py-1.5 font-ui text-sm text-primary hover:border-accent hover:text-accent"
          >
            {lesson.hasInteractive ? t("editInteractive") : t("createInteractive")} ↗
          </a>
        )}
      </div>

      {lesson.videoUrl || lesson.hasInteractive ? (
        <LessonPlayer
          courseSlug={course.slug}
          courseId={course.id}
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          interactive={lesson.hasInteractive}
          videoUrl={lesson.videoUrl}
          initialPositionSeconds={lesson.lastPositionSeconds}
          isCompleted={Boolean(lesson.completedAt)}
          isSignedIn={Boolean(session)}
          prevLesson={index > 0 ? flatLessons[index - 1] : null}
          nextLesson={index < flatLessons.length - 1 ? flatLessons[index + 1] : null}
        />
      ) : (
        <p className="rounded-xl border border-dashed border-border p-8 text-center font-ui text-sm text-secondary">
          {t("noVideoYet")}
        </p>
      )}
    </main>
  );
}
