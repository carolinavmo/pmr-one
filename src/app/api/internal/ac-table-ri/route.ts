import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { pool } from "@/lib/db";
import { revalidateShellSurfaces } from "@/lib/revalidation";

// TEMPORARY — adds the "Injury grade / Suggested duration" table to the
// "Relative immobilization" subsubsection on the Acromioclavicular Joint
// Injury page. POST {dryRun:true} lists the blocks there and rolls back;
// POST {after:<position>} inserts after that block (must be inside it;
// default: its last block). Remove once run.

const SLUG = "acromioclavicular-joint-injury";
const COLUMNS = ["Injury grade", "Suggested duration"];
const ROWS = [
  ["<strong>Type I</strong>", "3–7 days"],
  ["<strong>Type II</strong>", "7–14 days"],
  ["<strong>Type III</strong>", "Approximately 1–2 weeks, longer if clinically necessary"],
];
type Row = { id: string; position: number; block_type: string; content_config: Record<string, unknown> };
const txt = (r: Row) => String(r.content_config.text ?? r.content_config.body ?? r.content_config.title ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const rank: Record<string, number> = { section_heading: 1, subsection_heading: 2, subsubsection_heading: 3 };

export async function POST(req: NextRequest) {
  const { dryRun, after } = (await req.json().catch(() => ({}))) as { dryRun?: boolean; after?: number };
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

    const hits = rows.map((r, i) => [r, i] as const).filter(([r]) => /heading/.test(r.block_type) && /relative immobili[sz]ation/i.test(txt(r)));
    if (hits.length !== 1) throw new Error(`expected one "Relative immobilization" heading, found ${hits.length}: ${hits.map(([r]) => r.position + " " + txt(r)).join(" | ")}`);
    const [head, hi] = hits[0];
    const level = rank[head.block_type];
    let last = hi;
    for (let i = hi + 1; i < rows.length && (rank[rows[i].block_type] ?? 9) > level; i++) last = i;
    // where it sits: nearest section / subsection above
    let parent = "";
    for (let i = hi - 1; i >= 0; i--) if ((rank[rows[i].block_type] ?? 9) < level) { parent = txt(rows[i]); break; }
    const inside = rows.slice(hi, last + 1);
    const info = {
      parent, heading: txt(head), headingType: head.block_type,
      blocks: rows.slice(hi, last + 2).map((r) => ({ pos: r.position, type: r.block_type, text: txt(r).slice(0, 160) + (txt(r).length > 160 ? "…" : "") })),
    };
    if (dryRun) { await client.query("ROLLBACK"); return NextResponse.json({ ok: true, dryRun: true, info }); }

    const ai = after == null ? last : rows.findIndex((r) => r.position === after);
    if (ai < 0 || !inside.includes(rows[ai])) throw new Error(`position ${after} is not inside Relative immobilization`);
    const anchor = rows[ai];
    await client.query(`UPDATE editorial_block SET position = position + 1000000 WHERE disease_id = $1 AND position > $2`, [diseaseId, anchor.position]);
    await client.query(`UPDATE editorial_block SET position = position - 999990 WHERE disease_id = $1 AND position > 1000000`, [diseaseId]);
    const at = anchor.position + 5;
    await client.query(
      `INSERT INTO editorial_block (disease_id, position, block_type, content_config) VALUES ($1, $2, 'comparison_table', $3)`,
      [diseaseId, at, JSON.stringify({ columns: COLUMNS, rows: ROWS })]);
    await client.query("COMMIT");
    revalidateShellSurfaces();
    revalidateTag("library-tree", { expire: 0 });
    revalidatePath("/[locale]/conditions/[slug]", "page");
    return NextResponse.json({ ok: true, info, insertedAfter: anchor.position, insertedAt: at });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  } finally {
    client.release();
  }
}
