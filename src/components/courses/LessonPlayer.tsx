"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { saveLessonPositionAction, markLessonCompleteAction } from "@/lib/actions/courses";

interface AdjacentLesson {
  id: string;
  title: string;
}

// Progress is saved two ways: throttled on `timeupdate` (every ~5s of
// playback, not every event — timeupdate fires several times a
// second) so a resume position exists even if the visitor never
// finishes, and unconditionally on `ended` (with completion) so
// finishing the video always counts even if the last throttled save
// hadn't fired yet. Both are fire-and-forget, same idiom
// recordReviewAction uses — the player never blocks on them.
export function LessonPlayer({
  courseSlug,
  courseId,
  lessonId,
  videoUrl,
  interactive = false,
  lessonTitle,
  initialPositionSeconds,
  isCompleted,
  isSignedIn,
  prevLesson,
  nextLesson,
}: {
  courseSlug: string;
  courseId: string;
  lessonId: string;
  videoUrl: string | null;
  // Interactive (Topic Player) lesson: the player runs in an iframe
  // from /player/[lessonId] and posts "tp-lesson-done" when the learner
  // reaches the end, which counts as completing the lesson.
  interactive?: boolean;
  lessonTitle: string;
  initialPositionSeconds: number | null;
  isCompleted: boolean;
  isSignedIn: boolean;
  prevLesson: AdjacentLesson | null;
  nextLesson: AdjacentLesson | null;
}) {
  const t = useTranslations("courses");
  const lastSavedAt = useRef(0);
  // The player reports its content height ("tp-height") so the frame
  // grows to fit its controls instead of scrolling inside the iframe.
  const [frameHeight, setFrameHeight] = useState<number | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  // Ask the player to (re)send its height: it may have loaded before
  // this listener was attached.
  const requestHeight = () =>
    frameRef.current?.contentWindow?.postMessage({ type: "tp-measure" }, window.location.origin);

  function saveProgress(seconds: number) {
    if (!isSignedIn) return;
    const now = Date.now();
    if (now - lastSavedAt.current < 5000) return;
    lastSavedAt.current = now;
    saveLessonPositionAction(courseId, lessonId, seconds);
  }

  useEffect(() => {
    if (!interactive) return;
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { type?: string; lessonId?: string; height?: unknown } | null;
      if (data?.lessonId !== lessonId) return;
      if (data.type === "tp-height" && typeof data.height === "number" && data.height > 0) {
        setFrameHeight(Math.min(4000, Math.ceil(data.height) + 2)); // + the 1px border top and bottom
      } else if (data.type === "tp-lesson-done" && isSignedIn && !isCompleted) {
        markLessonCompleteAction(lessonId);
      }
    }
    window.addEventListener("message", onMessage);
    frameRef.current?.contentWindow?.postMessage({ type: "tp-measure" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [interactive, isSignedIn, isCompleted, lessonId]);

  return (
    <div className="flex flex-col gap-4">
      {interactive ? (
        <iframe
          key={lessonId}
          ref={frameRef}
          onLoad={requestHeight}
          src={`/player/${lessonId}?mode=narrate`}
          title={t("interactiveLessonFrame", { title: lessonTitle })}
          allow="fullscreen; autoplay"
          allowFullScreen
          style={frameHeight ? { height: frameHeight } : undefined}
          className={`w-full rounded-xl border border-border bg-navy-fill ${frameHeight ? "" : "h-[560px]"}`}
        />
      ) : videoUrl ? (
      <video
        key={lessonId}
        controls
        src={videoUrl}
        className="w-full rounded-xl bg-black"
        onLoadedMetadata={(e) => {
          if (initialPositionSeconds) e.currentTarget.currentTime = initialPositionSeconds;
        }}
        onTimeUpdate={(e) => saveProgress(e.currentTarget.currentTime)}
        onPause={(e) => saveProgress(e.currentTarget.currentTime)}
        onEnded={() => {
          if (!isSignedIn) return;
          saveLessonPositionAction(courseId, lessonId, 0);
          markLessonCompleteAction(lessonId);
        }}
      />
      ) : null}

      {isSignedIn && (
        <button
          type="button"
          onClick={() => markLessonCompleteAction(lessonId)}
          disabled={isCompleted}
          className="flex w-fit items-center gap-1.5 rounded-md border border-border px-3 py-1.5 font-ui text-sm text-primary disabled:cursor-default disabled:opacity-60"
        >
          <CheckCircle2 className={`size-4 ${isCompleted ? "text-accent" : "text-secondary"}`} aria-hidden="true" />
          {isCompleted ? t("lessonCompleted") : t("markComplete")}
        </button>
      )}

      <div className="flex items-center justify-between border-t border-border pt-4">
        {prevLesson ? (
          <Link
            href={`/courses/${courseSlug}/${prevLesson.id}`}
            className="flex min-w-0 items-center gap-1.5 font-ui text-sm text-secondary hover:text-accent"
          >
            <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{prevLesson.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {nextLesson ? (
          <Link
            href={`/courses/${courseSlug}/${nextLesson.id}`}
            className="flex min-w-0 items-center gap-1.5 font-ui text-sm text-secondary hover:text-accent"
          >
            <span className="truncate">{nextLesson.title}</span>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}
