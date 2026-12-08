"use client";

import { useEffect, useRef, useState } from "react";

// The visitor build of the Topic Player (/player/...) in an iframe that
// grows to the player's own height: the player posts "tp-height" with
// its content height, so slide + narration controls are never clipped
// or scrolled inside the frame. "tp-lesson-done" fires once when the
// learner reaches the end. `frameId` is the id the player echoes back
// in its messages (SITE.lessonId), so two frames never cross wires.
export function TopicPlayerFrame({
  src,
  frameId,
  title,
  onDone,
}: {
  src: string;
  frameId: string;
  title: string;
  onDone?: () => void;
}) {
  const [frameHeight, setFrameHeight] = useState<number | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  // Ask the player to (re)send its height: it may have loaded before
  // the listener below was attached.
  const requestHeight = () =>
    frameRef.current?.contentWindow?.postMessage({ type: "tp-measure" }, window.location.origin);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { type?: string; lessonId?: string; height?: unknown } | null;
      if (data?.lessonId !== frameId) return;
      if (data.type === "tp-height" && typeof data.height === "number" && data.height > 0) {
        setFrameHeight(Math.min(4000, Math.ceil(data.height) + 2)); // + the 1px border top and bottom
      } else if (data.type === "tp-lesson-done") {
        onDoneRef.current?.();
      }
    }
    window.addEventListener("message", onMessage);
    frameRef.current?.contentWindow?.postMessage({ type: "tp-measure" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [frameId]);

  return (
    <iframe
      key={src}
      ref={frameRef}
      onLoad={requestHeight}
      src={src}
      title={title}
      allow="fullscreen; autoplay"
      allowFullScreen
      style={frameHeight ? { height: frameHeight } : undefined}
      className={`w-full rounded-xl border border-border bg-navy-fill ${frameHeight ? "" : "h-[560px]"}`}
    />
  );
}
