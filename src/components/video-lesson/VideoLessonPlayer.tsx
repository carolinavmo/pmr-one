"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { TopicPlayerFrame } from "./TopicPlayerFrame";

// A video lesson: the module stepper above the narrated player. The
// player reports which module is playing ("tp-module"); clicking a step
// jumps the player there ("tp-goto"). Modules the learner has reached
// the end of are ticked for this visit.
export function VideoLessonPlayer({
  slug,
  modules,
  frameTitle,
  modulesLabel,
}: {
  slug: string;
  modules: { title: string }[];
  frameTitle: string;
  modulesLabel: string;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [current, setCurrent] = useState(0);
  const [finished, setFinished] = useState<Set<number>>(() => new Set());

  function goTo(index: number) {
    setCurrent(index);
    iframeRef.current?.contentWindow?.postMessage({ type: "tp-goto", index }, window.location.origin);
  }

  return (
    <div className="flex flex-col gap-4">
      {modules.length > 1 && (
        <nav aria-label={modulesLabel}>
          <ol className="flex flex-wrap gap-2">
            {modules.map((m, i) => {
              const isCurrent = i === current;
              const isDone = finished.has(i);
              return (
                <li key={i} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`flex max-w-[280px] items-center gap-2 rounded-full border py-1.5 pr-3.5 pl-1.5 font-ui text-sm transition-colors duration-base ${
                      isCurrent
                        ? "border-accent bg-accent/10 font-semibold text-primary"
                        : "border-border bg-surface-card text-secondary hover:border-accent hover:text-primary"
                    }`}
                  >
                    <span
                      className={`flex size-6 shrink-0 items-center justify-center rounded-full font-ui text-xs font-bold tabular-nums ${
                        isDone ? "bg-accent text-white" : isCurrent ? "bg-accent text-white" : "bg-border/50 text-secondary"
                      }`}
                    >
                      {isDone ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
                    </span>
                    <span className="truncate">{m.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      <TopicPlayerFrame
        src={`/player/lecture/${slug}?mode=narrate`}
        frameId={slug}
        title={frameTitle}
        iframeRef={iframeRef}
        onModule={(index, done) => {
          setCurrent(index);
          if (done) setFinished((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
        }}
      />
    </div>
  );
}
