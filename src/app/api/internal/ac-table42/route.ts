import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";

// TEMPORARY read-only diagnostic: lists headings and the blocks under any heading mentioning Rockwood/ISAKOS.
const SLUG = "acromioclavicular-joint-injury";
export async function POST(_req: NextRequest) {
  const { rows: d } = await pool.query<{ id: string }>(`SELECT id FROM disease WHERE slug = $1`, [SLUG]);
  const id = d[0].id;
  const { rows } = await pool.query(
    `SELECT position, block_type, left(regexp_replace(COALESCE(content_config->>'text', content_config->>'body', content_config->'columns'->>0, content_config->>'label', ''), '<[^>]*>', ' ', 'g'), 110) AS t
     FROM editorial_block WHERE disease_id = $1 ORDER BY position`,
    [id]
  );
  const heads = rows.filter((r) => /heading/.test(r.block_type)).map((r) => `${r.position} ${r.block_type.replace("_heading", "")}: ${r.t}`);
  const ix = rows.findIndex((r) => /heading/.test(r.block_type) && /rockwood|isakos/i.test(r.t));
  return NextResponse.json({ heads, around: rows.slice(Math.max(0, ix - 2), ix + 30).map((r) => `${r.position} ${r.block_type}: ${r.t}`) });
}
