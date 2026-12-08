"use client";

import { useRef, useState } from "react";
import { Check, Play } from "lucide-react";
import { TopicPlayerFrame } from "./TopicPlayerFrame";

// A video lesson: the narrated player with the module list beside it
// (below it on narrow screens). The player reports which module is
// playing ("tp-module"); choosing a module jumps the player there
// ("tp-goto"). Modules the learner has reached the end of are ticked for
// this visit. The list is dark like the player, whatever the site theme.
export function VideoLessonPlayer({
  slug,
  modules,
  frameTitle,
  modulesLabel,
  nowPlayingLabel,
  doneLabel,
}: {
  slug: string;
  modules: { title: string; meta: string }[];
  frameTitle: string;
  modulesLabel: string;
  nowPlayingLabel: string;
  doneLabel: string;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [current, setCurrent] = useState(0);
  const [finished, setFinished] = useState<Set<number>>(() => new Set());

  function goTo(index: number) {
    setCurrent(index);
    iframeRef.current?.contentWindow?.postMessage({ type: "tp-goto", index }, window.location.origin);
  }

  const player = (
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
  );

  if (modules.length < 2) return player;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0">{player}</div>
      <nav aria-label={modulesLabel} className="rounded-xl border border-[#24324A] bg-[#131C2C] p-3 text-white lg:sticky lg:top-24">
        <h2 className="px-2 pt-1 pb-2 font-ui text-xs font-bold tracking-[0.14em] text-[#A7B4C6] uppercase">
          {modulesLabel}
        </h2>
        <ol className="flex flex-col gap-1">
          {modules.map((m, i) => {
            const isCurrent = i === current;
            const isDone = finished.has(i);
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-left transition-colors duration-base ${
                    isCurrent ? "bg-[#7FCBD1]/12" : "hover:bg-[#1B2639]"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full font-ui text-xs font-bold tabular-nums ${
                      isCurrent ? "bg-[#7FCBD1] text-[#0E1726]" : isDone ? "bg-[#7FCBD1]/18 text-[#7FCBD1]" : "bg-[#24324A] text-[#A7B4C6]"
                    }`}
                  >
                    {isDone && !isCurrent ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className={`font-ui text-sm leading-snug text-white ${isCurrent ? "font-semibold" : ""}`}>
                      {m.title}
                    </span>
                    <span className="flex items-center gap-1.5 font-ui text-xs text-[#8C9AB0]">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#7FCBD1]">
                          <Play className="size-3 fill-current" aria-hidden="true" />
                          {nowPlayingLabel}
                        </span>
                      ) : isDone ? (
                        <span className="font-semibold text-[#7FCBD1]">{doneLabel}</span>
                      ) : null}
                      {(isCurrent || isDone) && <span aria-hidden="true">·</span>}
                      <span>{m.meta}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
