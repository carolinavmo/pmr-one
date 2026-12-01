import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";

// TEMPORARY read-only diagnostic: section headings + blocks under "Inspection".
const SLUG = "acromioclavicular-joint-injury";
export async function POST(_req: NextRequest) {
  const { rows: d } = await pool.query<{ id: string }>(`SELECT id FROM disease WHERE slug = $1`, [SLUG]);
  const { rows } = await pool.query(
    `SELECT position, block_type, content_config, display_config FROM editorial_block WHERE disease_id = $1 ORDER BY position`,
    [d[0].id]
  );
  const sections = rows.filter((r) => r.block_type === "section_heading").map((r) => `${r.position} ${r.content_config.text}`);
  const ix = rows.findIndex((r) => r.block_type === "subsection_heading" && r.content_config.text === "Inspection");
  const under: unknown[] = [];
  for (let i = ix; i >= 0 && i < rows.length; i++) {
    if (i > ix && /heading/.test(rows[i].block_type) && rows[i].block_type !== "subsubsection_heading") break;
    under.push(rows[i]);
  }
  const subs = rows.filter((r) => r.block_type === "subsection_heading" && /inspection/i.test(String(r.content_config.text))).map((r) => r.position);
  return NextResponse.json({ sections, subs, under });
}
