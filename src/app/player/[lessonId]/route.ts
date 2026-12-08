import { getLessonPlayerTopic } from "@/lib/courses";
import { renderPlayer, sessionRole } from "@/lib/topic-player";

// Visitor build of the Topic Player for one course lesson — no Edit
// tab, no topic picker, nothing read from localStorage. Embedded by
// the lesson page (InteractiveLesson.tsx); ?mode= and #s= deep links
// are handled inside the player.
export async function GET(_request: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) return new Response("Not found", { status: 404 });
  const role = await sessionRole();
  const lesson = await getLessonPlayerTopic(lessonId, role === "editor" || role === "admin");
  if (!lesson?.topic) return new Response("Not found", { status: 404 });
  return renderPlayer({ viewer: true, lessonId, topic: lesson.topic, topicTitle: lesson.title }, lesson.title);
}
