"use client";

import { TopicPlayerFrame } from "./TopicPlayerFrame";

// A video lesson: the narrated player. With several modules the player
// draws them itself, as a progress rail beside the slide in the same
// container (design/video-modules-rail-options.html, B3), so the page
// adds nothing around it.
export function VideoLessonPlayer({ slug, frameTitle }: { slug: string; frameTitle: string }) {
  return <TopicPlayerFrame src={`/player/lecture/${slug}?mode=narrate`} frameId={slug} title={frameTitle} />;
}
