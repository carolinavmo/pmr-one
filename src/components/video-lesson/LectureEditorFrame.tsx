"use client";

import { useEffect, useState } from "react";

// The admin Topic Player editor, embedded in the page. The editor lays
// itself out to its own viewport (slide canvas + panels), so the frame
// takes the screen height left below the site's top bar instead of
// growing to its content.
export function LectureEditorFrame({ src, title }: { src: string; title: string }) {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;
    const update = () => setTop(header.getBoundingClientRect().height);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  return (
    <iframe
      src={src}
      title={title}
      allow="fullscreen; autoplay; microphone"
      allowFullScreen
      style={{ height: `max(720px, calc(100vh - ${top + 24}px))` }}
      className="w-full rounded-xl border border-border bg-surface-card"
    />
  );
}
