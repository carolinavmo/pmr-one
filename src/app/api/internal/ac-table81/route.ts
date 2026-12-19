import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { pool } from "@/lib/db";
import { revalidateShellSurfaces } from "@/lib/revalidation";

// TEMPORARY — adds two tables to 8.1 ("Rockwood type / Preferred treatment /
// Rationale", then "Grade / Pathology / Management / Why") on the Acromioclavicular Joint Injury page. POST {dryRun:true} lists the
// blocks in 8.1 and rolls back; POST {after:<position>} inserts after that block
// (it must be inside 8.1; default: the last block of 8.1). Remove once run.

const SLUG = "acromioclavicular-joint-injury";
const COLUMNS = ["Rockwood type", "Preferred treatment", "Rationale"];
const ROWS = [
  ["<strong>I</strong>", "Conservative", "Preserved ligamentous stability"],
  ["<strong>II</strong>", "Conservative", "Preserved vertical stability despite AC ligament disruption"],
  ["<strong>III</strong>", "Initially conservative in most cases", "Good functional outcomes are possible despite persistent displacement"],
  ["<strong>IV</strong>", "Generally surgical", "Significant posterior displacement"],
  ["<strong>V</strong>", "Generally surgical", "Extensive ligamentous and deltotrapezial disruption"],
  ["<strong>VI</strong>", "Generally surgical", "Abnormal inferior displacement, often with associated injuries"],
];
const COLUMNS2 = ["Grade", "Pathology", "Management", "Why"];
const ROWS2 = [
  ["<strong>I</strong>", "AC sprain, CC intact", "Non-operative", "Nothing structural to restore"],
  ["<strong>II</strong>", "AC torn, CC sprained", "Non-operative", "Suspensory system intact; horizontal laxity is the residual issue"],
  ["<strong>IIIA</strong>", "AC + CC torn; stable, no override, no scapular dysfunction", "Non-operative", "Behaves like a type II functionally"],
  ["<strong>IIIB</strong>", "AC + CC torn; override on cross-body view + <strong>therapy-resistant</strong> scapular dysfunction", "Surgery considered <strong>after</strong> failed rehabilitation", "By definition, defined by its failure to respond"],
  ["<strong>IV</strong>", "Clavicle displaced posteriorly through deltotrapezial fascia", "Operative", "Irreducible — rest cannot relocate a buttonholed clavicle"],
  ["<strong>V</strong>", "CC distance >100% increase, fascia stripped, skin tented", "Operative (but see below)", "Soft-tissue envelope compromised"],
  ["<strong>VI</strong>", "Clavicle inferior, subacromial or subcoracoid", "Operative", "Rare; check neurovascular status"],
];
const TABLES = [{ columns: COLUMNS, rows: ROWS }, { columns: COLUMNS2, rows: ROWS2 }];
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

    const has = (c: string[]) => rows.find((r) => r.block_type === "comparison_table" && JSON.stringify(r.content_config.columns) === JSON.stringify(c));
    const todo = TABLES.filter((t) => !has(t.columns));
    if (!todo.length) { await client.query("ROLLBACK"); return NextResponse.json({ ok: true, skipped: "both tables already present", at: TABLES.map((t) => has(t.columns)?.position) }); }

    // section 8 = the 8th section heading; 8.1 = its first subsection
    const secs = rows.map((r, i) => [r, i] as const).filter(([r]) => r.block_type === "section_heading");
    const sec8 = secs[7];
    if (!sec8) throw new Error(`only ${secs.length} sections`);
    let s81 = -1;
    for (let i = sec8[1] + 1; i < rows.length; i++) {
      if (rows[i].block_type === "section_heading") break;
      if (rows[i].block_type === "subsection_heading") { s81 = i; break; }
    }
    if (s81 < 0) throw new Error(`no subsection under ${txt(sec8[0])}`);
    let last = s81;
    for (let i = s81 + 1; i < rows.length && (rank[rows[i].block_type] ?? 9) > 2; i++) last = i;
    const inside = rows.slice(s81, last + 1);
    const info = {
      sections: secs.map(([r]) => txt(r)), s8: txt(sec8[0]), s81: txt(rows[s81]),
      blocks: rows.slice(s81, last + 2).map((r) => ({ pos: r.position, type: r.block_type, text: txt(r).slice(0, 160) + (txt(r).length > 160 ? "…" : "") })),
    };
    if (dryRun) { await client.query("ROLLBACK"); return NextResponse.json({ ok: true, dryRun: true, info }); }

    const ai = after == null ? last : rows.findIndex((r) => r.position === after);
    if (ai < 0 || !inside.includes(rows[ai])) throw new Error(`position ${after} is not inside 8.1`);
    const anchor = rows[ai];
    // make room: shift everything after the anchor by 20, then put the tables at +5 and +10
    await client.query(`UPDATE editorial_block SET position = position + 1000000 WHERE disease_id = $1 AND position > $2`, [diseaseId, anchor.position]);
    await client.query(`UPDATE editorial_block SET position = position - 999980 WHERE disease_id = $1 AND position > 1000000`, [diseaseId]);
    const at: number[] = [];
    for (const [k, t] of todo.entries()) {
      at.push(anchor.position + 5 * (k + 1));
      await client.query(
        `INSERT INTO editorial_block (disease_id, position, block_type, content_config) VALUES ($1, $2, 'comparison_table', $3)`,
        [diseaseId, at[k], JSON.stringify(t)]);
    }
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
