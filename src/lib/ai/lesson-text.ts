import type { EditorialBlock } from "@/lib/editorial-blocks";
import { extractSnapshot } from "@/components/disease-page/DiseaseSnapshot";
import { richTextToPlainText } from "@/lib/rich-text";
import { stripLeadingNumber } from "@/lib/heading-number";
import { slugify } from "@/lib/slugify";

// Turns a lesson's resolved blocks into plain text for "Ask this lesson",
// numbering sections the same way the page does (BlockSequence: the n-th
// section heading after the snapshot is section n, and its subsections are
// n.1, n.2 …), so an answer can cite "[6.2]" and the reader can jump there.

export interface LessonSection {
  number: string; // "6" or "6.2"
  title: string;
  anchor: string; // element id on the page
}

const SKIP_KEYS = new Set([
  "id", "type", "color", "layout", "display", "src", "url", "href", "assetUrl", "asset_url", "imageUrl", "image",
  "width", "height", "tone", "variant", "icon", "attachmentCount", "slug", "orientation", "hideHeader",
  "captionBelow", "groupRows", "position", "align", "style", "status", "kind",
]);

const plain = (s: string) => richTextToPlainText(s).replace(/\s+/g, " ").trim();

function collectStrings(value: unknown, out: string[], key = "") {
  if (SKIP_KEYS.has(key)) return;
  if (typeof value === "string") {
    if (/^(https?:|\/api\/|\/uploads\/|data:)/.test(value)) return;
    const t = plain(value);
    if (t && !out.includes(t)) out.push(t);
  } else if (Array.isArray(value)) {
    for (const v of value) collectStrings(v, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) collectStrings(v, out, k);
  }
}

function tableText(columns: string[], rows: string[][]): string {
  const line = (cells: string[]) => "| " + cells.map((c) => plain(c).replace(/\|/g, "/")).join(" | ") + " |";
  return [line(columns), line(columns.map(() => "---")), ...rows.map(line)].join("\n");
}

function blockText(block: EditorialBlock): string {
  const b = block as unknown as Record<string, unknown>;
  if (block.type === "comparison_table") {
    const cols = (b.columns as string[]) ?? [];
    const rows = (b.rows as string[][]) ?? [];
    const cap = typeof b.caption === "string" && plain(b.caption) ? plain(b.caption) + "\n" : "";
    return cap + tableText(cols, rows);
  }
  if (block.type === "rich_table" || block.type === "highlight_table") {
    const cols = ((b.columns as { title?: string }[]) ?? []).map((c) => c.title ?? "");
    const rows = ((b.rows as { cells?: string[] }[]) ?? []).map((r) => r.cells ?? []);
    const head = [b.label, b.title].filter((x) => typeof x === "string" && plain(x as string)).map((x) => plain(x as string)).join(" — ");
    return (head ? head + "\n" : "") + tableText(cols, rows);
  }
  const parts: string[] = [];
  collectStrings(b, parts);
  const label =
    block.type === "clinical_pearl" ? "Clinical pearl: " :
    block.type === "warning_pitfall" ? "Pitfall: " :
    block.type === "key_point" ? "Key point: " :
    block.type === "self_check" ? "Self-check: " : "";
  return parts.length ? label + parts.join("\n") : "";
}

export function buildLessonText(name: string, blocks: EditorialBlock[]): { text: string; sections: LessonSection[] } {
  const snapshot = extractSnapshot(blocks);
  const body = snapshot ? snapshot.rest : blocks;
  const lines: string[] = [`# ${name}`];
  const sections: LessonSection[] = [];
  if (snapshot) {
    const ov = blockText(snapshot.overview);
    if (ov) lines.push("## Overview", ov);
  }
  let sec = 0;
  let sub = 0;
  for (const block of body) {
    if (block.type === "section_heading") {
      sec += 1;
      sub = 0;
      const title = stripLeadingNumber(block.text);
      sections.push({ number: String(sec), title, anchor: slugify(block.text) });
      lines.push("", `## [${sec}] ${title}`);
    } else if (block.type === "subsection_heading") {
      if (sec === 0) {
        lines.push("", `### ${stripLeadingNumber(block.text)}`);
        continue;
      }
      sub += 1;
      const title = stripLeadingNumber(block.text);
      sections.push({ number: `${sec}.${sub}`, title, anchor: slugify(block.text) });
      lines.push("", `### [${sec}.${sub}] ${title}`);
    } else if (block.type === "subsubsection_heading") {
      lines.push("", `#### ${stripLeadingNumber(block.text)}`);
    } else {
      const t = blockText(block);
      if (t) lines.push(t);
    }
  }
  return { text: lines.join("\n"), sections };
}
