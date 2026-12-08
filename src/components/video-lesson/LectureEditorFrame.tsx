"use client";

import { useEffect, useRef, useState } from "react";

// The admin Topic Player editor, embedded in the page. The editor lays
// itself out to its own viewport (slide canvas + panels), so the frame
// fills the rest of the window below where it starts (site top bar and
// the page's title row) instead of growing to its content.
export function LectureEditorFrame({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const update = () => {
      const top = frame.getBoundingClientRect().top + window.scrollY;
      // Leave a gap under the frame so the site footer starts below the
      // visible window, never across the editor.
      setHeight(Math.max(520, window.innerHeight - top - 16));
    };
    update();
    window.addEventListener("resize", update);
    const header = document.querySelector("header");
    const observer = new ResizeObserver(update);
    if (header) observer.observe(header);
    return () => {
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, []);

  return (
    <iframe
      ref={ref}
      src={src}
      title={title}
      allow="fullscreen; autoplay; microphone"
      allowFullScreen
      style={{ height: height ? `${height}px` : "calc(100vh - 140px)" }}
      className="w-full rounded-lg border border-border bg-surface-card"
    />
  );
}
