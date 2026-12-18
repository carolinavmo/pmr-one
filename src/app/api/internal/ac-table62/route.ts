import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { pool } from "@/lib/db";
import { revalidateShellSurfaces } from "@/lib/revalidation";

// TEMPORARY — adds the "Finding / What it means" palpation table to the end of
// subsubsection "1) Find the joint" under 6.2 on the Acromioclavicular Joint
// Injury page. POST {dryRun:true} reports the blocks there and rolls back.
// Remove once run.

const SLUG = "acromioclavicular-joint-injury";
const COLUMNS = ["Finding", "What it means"];
const ROWS = [
  ["<strong>Localised tenderness</strong>", "The joint is involved — nothing more (see below)"],
  ["<strong>Step</strong>", "Vertical displacement. Note it, then test the horizontal plane separately"],
  ["<strong>Gap or widening</strong>", "AC capsular disruption"],
  ["<strong>Crepitus</strong>", "Articular surface damage — more typical of degenerative disease than acute injury"],
  ["<strong>Soft swelling vs hard prominence</strong>", "Acute haematoma over the joint feels boggy; a firm, well-defined prominence suggests chronic change or distal clavicle displacement"],
];
type Row = { id: string; position: number; block_type: string; content_config: Record<string, unknown> };
const txt = (r: Row) => String(r.content_config.text ?? r.content_config.body ?? r.content_config.title ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const rank: Record<string, number> = { section_heading: 1, subsection_heading: 2, subsubsection_heading: 3 };

export async function POST(req: NextRequest) {
  const { dryRun } = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: d } = await client.query<{ id: string }>(`SELECT id FROM disease WHERE slug = $1`, [SLUG]);
    if (d.length !== 1) throw new Error(`expected one page, found ${d.length}`);
    const diseaseId = d[0].id;
    const { rows } = await client.query<Row>(
      `SELECT id, position, block_type, content_config FROM editorial_block WHERE disease_id = $1 ORDER BY position`, [diseaseId]);

    const dup = rows.find((r) => r.block_type === "comparison_table" && JSON.stringify(r.content_config.columns) === JSON.stringify(COLUMNS));
    if (dup) { await client.query("ROLLBACK"); return NextResponse.json({ ok: true, skipped: "table already present", at: dup.position }); }

    // 6.2 = the subsection after "Inspection" within the Physical examination section
    const insp = rows.findIndex((r) => r.block_type === "subsection_heading" && txt(r) === "Inspection");
    if (insp < 0) throw new Error("Inspection heading not found");
    let s62 = -1;
    for (let i = insp + 1; i < rows.length; i++) {
      if (rows[i].block_type === "section_heading") break;
      if (rows[i].block_type === "subsection_heading") { s62 = i; break; }
    }
    if (s62 < 0) throw new Error("6.2 heading not found");
    const subs = rows.slice(s62 + 1).filter((r) => r.block_type === "subsubsection_heading");
    let find = -1;
    for (let i = s62 + 1; i < rows.length; i++) {
      if ((rank[rows[i].block_type] ?? 9) <= 2) break;
      if (rows[i].block_type === "subsubsection_heading" && /find the joint/i.test(txt(rows[i]))) { find = i; break; }
    }
    if (find < 0) throw new Error(`"Find the joint" not found under ${txt(rows[s62])}; subheadings: ${subs.slice(0, 6).map(txt).join(" | ")}`);
    let last = find;
    for (let i = find + 1; i < rows.length && (rank[rows[i].block_type] ?? 9) > 3; i++) last = i;
    const anchor = rows[last], next = rows[last + 1];
    const gap = next ? next.position - anchor.position : 10;
    const info = {
      s62: txt(rows[s62]), heading: txt(rows[find]),
      blocks: rows.slice(find, last + 2).map((r) => ({ pos: r.position, type: r.block_type, text: txt(r).slice(0, 140) + (txt(r).length > 140 ? "…" : "") })),
      insertAfter: anchor.position, gap,
    };
    if (dryRun) { await client.query("ROLLBACK"); return NextResponse.json({ ok: true, dryRun: true, info }); }

    let at: number;
    if (gap >= 2) at = anchor.position + Math.floor(gap / 2);
    else {
      at = anchor.position + 10;
      await client.query(`UPDATE editorial_block SET position = position + 1000000 WHERE disease_id = $1 AND position > $2`, [diseaseId, anchor.position]);
      await client.query(`UPDATE editorial_block SET position = position - 999990 WHERE disease_id = $1 AND position > 1000000`, [diseaseId]);
    }
    await client.query(
      `INSERT INTO editorial_block (disease_id, position, block_type, content_config) VALUES ($1, $2, 'comparison_table', $3)`,
      [diseaseId, at, JSON.stringify({ columns: COLUMNS, rows: ROWS })]);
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
