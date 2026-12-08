import { getLessonPlayerTopic } from "@/lib/courses";
import { isAdmin, renderPlayer } from "@/lib/topic-player";

// Admin-only lesson editor: the full Topic Player, opened on this
// lesson's published topic (or a local draft / a new topic). Anyone
// else gets a plain 404, not a "forbidden" — the route shouldn't
// advertise itself.
export async function GET(_request: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(lessonId) || !(await isAdmin())) {
    return new Response("Not found", { status: 404 });
  }
  const lesson = await getLessonPlayerTopic(lessonId, true);
  if (!lesson) return new Response("Not found", { status: 404 });
  return renderPlayer(
    {
      admin: true,
      lessonId,
      title: lesson.title,
      topic: lesson.topic,
      draftKey: `tp-lesson-draft-${lessonId}`,
      publishUrl: `/api/courses/lessons/${lessonId}/player`,
      audioUploadUrl: `/api/courses/lessons/${lessonId}/player-audio`,
      backUrl: `/courses/${lesson.courseSlug}/${lessonId}`,
    },
    `Edit · ${lesson.title}`
  );
}
