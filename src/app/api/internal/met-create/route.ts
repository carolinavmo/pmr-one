import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { pool } from "@/lib/db";
import { revalidateShellSurfaces } from "@/lib/revalidation";
import { BLOCKS } from "./content";

// TEMPORARY — creates the Medial Elbow Tendinopathy (Medial Epicondylitis) page (draft) in the
// Elbow folder and fills it with the blocks converted from
// "Medial Elbow Tendinopathy (Medial Epicondylitis).md". POST {dryRun:true} reports what it would
// do (including the Elbow folder's subfolders) and rolls back. Pass
// {topicSlug} to put it in a subfolder instead. A page with this slug
// already there is left alone. Remove once run.

const NAME = "Medial Elbow Tendinopathy (Medial Epicondylitis)";
const SLUG = "medial-elbow-tendinopathy";
const ALIASES = ["Golfer's elbow", "Medial epicondylitis", "Medial epicondylalgia", "MET"];

export async function POST(req: NextRequest) {
  const { dryRun, topicSlug } = (await req.json().catch(() => ({}))) as { dryRun?: boolean; topicSlug?: string };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: topic } = await client.query<{ id: string; name: string }>(`SELECT id, name FROM topic WHERE slug = $1`, [topicSlug ?? "elbow"]);
    if (topic.length !== 1) throw new Error(`expected one ${topicSlug ?? "elbow"} topic, found ${topic.length}`);
    const topicId = topic[0].id;
    const { rows: subfolders } = await client.query(`SELECT slug, name FROM topic WHERE parent_id = $1 ORDER BY position`, [topicId]);

    const { rows: existing } = await client.query(`SELECT id FROM disease WHERE slug = $1`, [SLUG]);
    if (existing.length) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: true, skipped: "a page with this slug already exists" });
    }

    const { rows: pos } = await client.query<{ next: number }>(
      `SELECT COALESCE(MAX(position) + 1, 0) AS next FROM disease WHERE topic_id = $1`,
      [topicId]
    );
    const { rows: ins } = await client.query<{ id: string }>(
      `INSERT INTO disease (canonical_name, aliases, slug, topic_id, status, position) VALUES ($1, $2, $3, $4, 'draft', $5) RETURNING id`,
      [NAME, ALIASES, SLUG, topicId, pos[0].next]
    );
    const diseaseId = ins[0].id;

    for (const b of BLOCKS) {
      await client.query(
        `INSERT INTO editorial_block (disease_id, position, block_type, content_config, display_config) VALUES ($1, $2, $3, $4, $5)`,
        [diseaseId, b.position, b.block_type, JSON.stringify(b.content_config), JSON.stringify(b.display_config ?? {})]
      );
    }

    const counts: Record<string, number> = {};
    for (const b of BLOCKS) counts[b.block_type] = (counts[b.block_type] ?? 0) + 1;
    const summary = { folder: topic[0].name, subfolders, position: pos[0].next, blocks: BLOCKS.length, counts };

    if (dryRun) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: true, dryRun: true, summary });
    }

    await client.query("COMMIT");
    revalidateShellSurfaces();
    revalidateTag("library-tree", { expire: 0 });
    revalidatePath("/[locale]/conditions/[slug]", "page");
    return NextResponse.json({ ok: true, diseaseId, summary });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  } finally {
    client.release();
  }
}
