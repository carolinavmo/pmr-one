import { readFile } from "fs/promises";
import path from "path";
import { auth } from "@/auth";

// The Topic Player (src/player/topic-player.html) is a self-contained
// authoring + playback app. The site serves it as-is and injects a
// window.TP_SITE config ahead of its script — the player reads that to
// switch into the locked-down visitor build or the admin editor with
// Publish (see the "website integration" notes inside the file).

let cachedHtml: string | null = null;
async function playerHtml(): Promise<string> {
  if (cachedHtml && process.env.NODE_ENV === "production") return cachedHtml;
  cachedHtml = await readFile(path.join(process.cwd(), "src", "player", "topic-player.html"), "utf8");
  return cachedHtml;
}

export type PlayerSiteConfig =
  | { viewer: true; lessonId: string; topic: unknown }
  | {
      admin: true;
      lessonId: string;
      title: string;
      topic: unknown | null;
      draftKey: string;
      publishUrl: string;
      audioUploadUrl: string;
      backUrl: string;
    };

export async function renderPlayer(config: PlayerSiteConfig, pageTitle: string): Promise<Response> {
  const html = await playerHtml();
  // JSON inside a <script>: escape "<" so a "</script>" in topic text
  // can't end the tag early.
  const json = JSON.stringify(config).replace(/</g, "\\u003c");
  const out = html
    // Function replacements: a "$&" or "$'" in topic text must stay literal.
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(pageTitle)}</title>`)
    .replace("<script>\n{", () => `<script>window.TP_SITE=${json};</script>\n<script>\n{`);
  return new Response(out, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      // Only this site may frame the player (course lesson pages).
      "Content-Security-Policy": "frame-ancestors 'self'",
      "X-Robots-Tag": "noindex",
    },
  });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

export async function sessionRole() {
  const session = await auth();
  return session?.user.role ?? null;
}

// The lesson editor and everything that writes a lesson's topic or
// voiceovers is admin-only (not editor): an explicit product decision
// for the Topic Player, stricter than the rest of the course editor.
export async function isAdmin() {
  return (await sessionRole()) === "admin";
}

// Minimal shape check before a topic is stored: an object with a
// blocks array, each block a typed object. The player itself owns the
// finer schema.
export function isTopicShape(value: unknown): value is { title?: unknown; blocks: { type: string }[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const blocks = (value as { blocks?: unknown }).blocks;
  return (
    Array.isArray(blocks) &&
    blocks.every((b) => b && typeof b === "object" && typeof (b as { type?: unknown }).type === "string")
  );
}
