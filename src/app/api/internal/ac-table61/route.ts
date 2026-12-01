import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { pool } from "@/lib/db";
import { revalidateShellSurfaces } from "@/lib/revalidation";

// TEMPORARY — adds the Rockwood type / Inspection findings table to 6.1
// "Inspection" on the Acromioclavicular Joint Injury draft, right after the
// paragraph ending "...vary according to injury severity:". Also removes the
// empty trailing placeholder bullet in that paragraph. POST {dryRun:true} reports
// and rolls back. Remove once run.

const SLUG = "acromioclavicular-joint-injury";
const COLUMNS = ["Rockwood type", "Inspection findings"];
const ROWS = [
  ["<strong>I</strong>", "Localized swelling without deformity."],
  ["<strong>II</strong>", "Possible mild distal clavicular prominence."],
  ["<strong>III</strong>", "Visible step-off deformity."],
  ["<strong>IV</strong>", "Posterior prominence of the distal clavicle, potentially more apparent from above or behind."],
  ["<strong>V</strong>", "Marked superior clavicular prominence and shoulder girdle depression."],
  ["<strong>VI</strong>", "Abnormal inferior position of the distal clavicle and altered shoulder contour."],
];
const EMPTY_LI = "<li><strong><p></p></strong></li>";

export async function POST(req: NextRequest) {
  const { dryRun } = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: d } = await client.query<{ id: string }>(`SELECT id FROM disease WHERE slug = $1`, [SLUG]);
    if (d.length !== 1) throw new Error(`expected one page, found ${d.length}`);
    const diseaseId = d[0].id;

    const { rows: dup } = await client.query(
      `SELECT id FROM editorial_block WHERE disease_id = $1 AND block_type = 'comparison_table' AND content_config->'columns'->>0 = 'Rockwood type' AND content_config->'columns'->>1 = 'Inspection findings'`,
      [diseaseId]
    );
    if (dup.length) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: true, skipped: "table already present" });
    }

    const { rows: head } = await client.query<{ position: number }>(
      `SELECT position FROM editorial_block WHERE disease_id = $1 AND block_type = 'subsection_heading' AND content_config->>'text' = 'Inspection'`,
      [diseaseId]
    );
    if (head.length !== 1) throw new Error(`expected one Inspection heading, found ${head.length}`);
    const { rows: after } = await client.query<{ id: string; position: number; block_type: string; content_config: Record<string, unknown> }>(
      `SELECT id, position, block_type, content_config FROM editorial_block WHERE disease_id = $1 AND position > $2 ORDER BY position LIMIT 2`,
      [diseaseId, head[0].position]
    );
    const [anchor, next] = after;
    const body = String(anchor?.content_config?.body ?? "");
    if (!anchor || anchor.block_type !== "paragraph" || !body.includes("vary according to injury severity")) throw new Error(`unexpected anchor at ${anchor?.position}`);

    const { rows: tr } = await client.query(`SELECT 1 FROM editorial_block_translation WHERE block_id = $1 LIMIT 1`, [anchor.id]);
    const { rows: an } = await client.query(`SELECT 1 FROM annotation WHERE block_id = $1 LIMIT 1`, [anchor.id]);
    const guarded = tr.length > 0 || an.length > 0;

    // drop the empty placeholder bullet only if it's there
    const hasEmpty = body.includes(EMPTY_LI);
    const newBody = hasEmpty && !guarded ? body.replace(EMPTY_LI, "") : body;

    const gap = next ? next.position - anchor.position : 10;
    const info = { heading: head[0].position, anchor: anchor.position, next: next && { position: next.position, type: next.block_type }, gap, hasEmptyPlaceholder: hasEmpty, guarded, bodyTail: newBody.slice(-220) };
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
    if (newBody !== body) {
      await client.query(`UPDATE editorial_block SET content_config = $1 WHERE id = $2`, [JSON.stringify({ ...anchor.content_config, body: newBody }), anchor.id]);
    }
    await client.query(
      `INSERT INTO editorial_block (disease_id, position, block_type, content_config) VALUES ($1, $2, 'comparison_table', $3)`,
      [diseaseId, at, JSON.stringify({ columns: COLUMNS, rows: ROWS })]
    );
    await client.query("COMMIT");

    revalidateShellSurfaces();
    revalidateTag("library-tree", { expire: 0 });
    revalidatePath("/[locale]/conditions/[slug]", "page");
    return NextResponse.json({ ok: true, info, insertedAt: at, removedPlaceholder: newBody !== body });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  } finally {
    client.release();
  }
}
