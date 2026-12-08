"use client";

import { useEffect, useRef, useState } from "react";

const NAV_KEY = "tp-nav-hidden";

// The admin Topic Player editor, embedded in the page. The editor lays
// itself out to its own viewport (slide canvas + panels), so the frame
// fills the rest of the window below where it starts (site top bar and
// the page's title row) instead of growing to its content.
//
// The editor's own top bar has a "Hide navbar" toggle for more editing
// room: it saves the choice and posts { type: "tp-nav", hidden } here,
// and this page hides the site navbar (the <header>) to match. The
// navbar comes back when leaving the editor.
export function LectureEditorFrame({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const header = document.querySelector("header");
    const update = () => {
      const top = frame.getBoundingClientRect().top + window.scrollY;
      // Fill exactly to the bottom of the window; the page's bottom padding
      // keeps the site footer below the fold, never across the editor.
      setHeight(Math.max(520, window.innerHeight - top));
    };
    const setNavHidden = (hidden: boolean) => {
      if (header) header.style.display = hidden ? "none" : "";
      update();
    };
    let saved = false;
    try {
      saved = localStorage.getItem(NAV_KEY) === "1";
    } catch {}
    setNavHidden(saved);

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.contentWindow) return;
      if (e.data?.type === "tp-nav") setNavHidden(!!e.data.hidden);
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    if (header) observer.observe(header);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("resize", update);
      observer.disconnect();
      if (header) header.style.display = "";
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
      className="block w-full border-0"
    />
  );
}
