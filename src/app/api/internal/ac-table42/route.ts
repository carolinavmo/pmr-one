import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";

// TEMPORARY read-only diagnostic: raw blocks in 4.2 (positions 620-630).
const SLUG = "acromioclavicular-joint-injury";
export async function POST(_req: NextRequest) {
  const { rows: d } = await pool.query<{ id: string }>(`SELECT id FROM disease WHERE slug = $1`, [SLUG]);
  const { rows } = await pool.query(
    `SELECT id, position, block_type, content_config, display_config FROM editorial_block WHERE disease_id = $1 AND position BETWEEN 615 AND 635 ORDER BY position`,
    [d[0].id]
  );
  return NextResponse.json({ rows });
}
