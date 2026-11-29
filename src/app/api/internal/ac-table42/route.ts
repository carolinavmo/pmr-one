import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { pool } from "@/lib/db";
import { revalidateShellSurfaces } from "@/lib/revalidation";

// TEMPORARY — adds the IIIA/IIIB table to 4.2 "Modified Rockwood Type III —
// ISAKOS Classification" on the Acromioclavicular Joint Injury draft, right after
// the "...two subgroups:" paragraph. POST {dryRun:true} reports and rolls back.
// Remove once run.

const SLUG = "acromioclavicular-joint-injury";
const HEADING = "Modified Rockwood Type III — ISAKOS Classification";
const COLUMNS = ["", "Type IIIA", "Type IIIB"];
const ROWS = [
  ["<strong>Stability</strong>", "Relatively stable", "Unstable"],
  ["<strong>Cross-body adduction view</strong>", "No significant clavicular overriding", "Clavicular overriding may be present"],
  ["<strong>Scapular dysfunction</strong>", "Absent or limited", "Persistent, clinically significant dysfunction"],
  ["<strong>Treatment</strong>", "Usually conservative", "Surgery may be considered if symptoms and dysfunction persist"],
];

export async function POST(req: NextRequest) {
  const { dryRun } = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: d } = await client.query<{ id: string }>(`SELECT id FROM disease WHERE slug = $1`, [SLUG]);
    if (d.length !== 1) throw new Error(`expected one page, found ${d.length}`);
    const diseaseId = d[0].id;

    const { rows: dup } = await client.query(
      `SELECT id FROM editorial_block WHERE disease_id = $1 AND block_type = 'comparison_table' AND content_config->'columns'->>1 = 'Type IIIA'`,
      [diseaseId]
    );
    if (dup.length) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: true, skipped: "table already present" });
    }

    const { rows: head } = await client.query<{ position: number }>(
      `SELECT position FROM editorial_block WHERE disease_id = $1 AND block_type = 'subsection_heading' AND content_config->>'text' = $2`,
      [diseaseId, HEADING]
    );
    if (head.length !== 1) throw new Error(`expected one heading, found ${head.length}`);
    const { rows: after } = await client.query<{ position: number; block_type: string; t: string }>(
      `SELECT position, block_type, left(regexp_replace(COALESCE(content_config->>'text', content_config->>'body', ''), '<[^>]*>', ' ', 'g'), 100) AS t
       FROM editorial_block WHERE disease_id = $1 AND position > $2 ORDER BY position LIMIT 2`,
      [diseaseId, head[0].position]
    );
    const [anchor, next] = after;
    if (!anchor || anchor.block_type !== "paragraph" || !/heterogeneous/.test(anchor.t)) throw new Error(`unexpected anchor: ${JSON.stringify(anchor)}`);
    const gap = next ? next.position - anchor.position : 10;
    const info = { heading: head[0].position, anchor, next, gap };
    if (dryRun) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: true, dryRun: true, info });
    }

    let at: number;
    if (gap >= 2) at = anchor.position + Math.floor(gap / 2);
    else {
      at = anchor.position + 10;
      await client.query(`UPDATE editorial_block SET position = position + 1000000 WHERE disease_id = $1 AND position > $2`, [diseaseId, anchor.position]);
      await client.query(`UPDATE editorial_block SET position = position - 999990 WHERE disease_id = $1 AND position > 1000000`, [diseaseId]);
    }
    await client.query(
      `INSERT INTO editorial_block (disease_id, position, block_type, content_config) VALUES ($1, $2, 'comparison_table', $3)`,
      [diseaseId, at, JSON.stringify({ columns: COLUMNS, rows: ROWS })]
    );
    await client.query("COMMIT");

    revalidateShellSurfaces();
    revalidateTag("library-tree", { expire: 0 });
    revalidatePath("/[locale]/conditions/[slug]", "page");
    return NextResponse.json({ ok: true, info, insertedAt: at });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  } finally {
    client.release();
  }
}
