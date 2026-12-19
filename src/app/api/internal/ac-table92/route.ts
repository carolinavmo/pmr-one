import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { pool } from "@/lib/db";
import { revalidateShellSurfaces } from "@/lib/revalidation";

// TEMPORARY — adds the "Activity / Reason" table to the end of "Activity
// modification" under 9.2 on the Acromioclavicular Joint Injury page.
// POST {dryRun:true} lists the blocks there and rolls back; POST {after:<position>}
// inserts after that block (must be inside the subsection; default: its last block).
// Remove once run.

const SLUG = "acromioclavicular-joint-injury";
const COLUMNS = ["Activity", "Reason"];
const ROWS = [
  ["Carrying heavy objects", "Increases downward traction on the girdle"],
  ["Cross-body adduction", "Compression and shear across the AC joint"],
  ["Reaching behind the back", "Stresses injured capsuloligamentous structures"],
  ["Push-ups, dips, bench press", "Increase load transmission across the joint"],
  ["Heavy overhead lifting", "Increased muscular and joint loading"],
  ["Contact sport", "Risk of repeat direct trauma"],
  ["Sleeping on the affected side", "Direct compression"],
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

    // section 9, its 2nd subsection
    const secs = rows.map((r, i) => [r, i] as const).filter(([r]) => r.block_type === "section_heading");
    const sec9 = secs[8];
    if (!sec9) throw new Error(`only ${secs.length} sections`);
    const subs: number[] = [];
    for (let i = sec9[1] + 1; i < rows.length && rows[i].block_type !== "section_heading"; i++) if (rows[i].block_type === "subsection_heading") subs.push(i);
    const s92 = subs[1];
    if (s92 == null) throw new Error(`no 9.2 under ${txt(sec9[0])}; subsections: ${subs.map((i) => txt(rows[i])).join(" | ")}`);
    let s92end = s92;
    for (let i = s92 + 1; i < rows.length && (rank[rows[i].block_type] ?? 9) > 2; i++) s92end = i;

    // the "Activity modification" heading inside 9.2 (any heading level below it)
    let am = -1;
    for (let i = s92 + 1; i <= s92end; i++) if (/heading/.test(rows[i].block_type) && /activity modification/i.test(txt(rows[i]))) { am = i; break; }
    if (am < 0) throw new Error(`"Activity modification" not found in 9.2 ${txt(rows[s92])}; headings: ${rows.slice(s92 + 1, s92end + 1).filter((r) => /heading/.test(r.block_type)).map(txt).join(" | ")}`);
    let last = am;
    for (let i = am + 1; i <= s92end && (rank[rows[i].block_type] ?? 9) > 3; i++) last = i;
    const inside = rows.slice(am, last + 1);
    const info = {
      s9: txt(sec9[0]), s92: txt(rows[s92]), heading: txt(rows[am]),
      blocks: rows.slice(am, last + 2).map((r) => ({ pos: r.position, type: r.block_type, text: txt(r).slice(0, 160) + (txt(r).length > 160 ? "…" : "") })),
    };
    if (dryRun) { await client.query("ROLLBACK"); return NextResponse.json({ ok: true, dryRun: true, info }); }

    const ai = after == null ? last : rows.findIndex((r) => r.position === after);
    if (ai < 0 || !inside.includes(rows[ai])) throw new Error(`position ${after} is not inside Activity modification`);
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
