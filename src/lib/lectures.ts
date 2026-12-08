import { pool } from "@/lib/db";

// Video lessons (db/migrations/0076): one Topic Player lecture per
// library page, keyed by the page's disease id and addressed by its slug.

export interface LecturePage {
  diseaseId: string;
  slug: string;
  name: string;
  status: string;
  topic: unknown | null;
}

// A library page plus its lecture (if any). Unpublished pages only
// resolve for callers who can review drafts, same rule as the page itself.
export async function getLecturePage(slug: string, canSeeUnpublished: boolean): Promise<LecturePage | null> {
  const { rows } = await pool.query(
    `SELECT d.id, d.slug, d.canonical_name, d.status, l.topic
       FROM disease d
       LEFT JOIN disease_lecture l ON l.disease_id = d.id
      WHERE d.slug = $1`,
    [slug]
  );
  const row = rows[0];
  if (!row) return null;
  if (row.status !== "published" && !canSeeUnpublished) return null;
  return { diseaseId: row.id, slug: row.slug, name: row.canonical_name, status: row.status, topic: row.topic ?? null };
}

// Slugs of pages that have a lecture, for the "ready" marks on the index.
export async function getLectureSlugs(): Promise<Set<string>> {
  const { rows } = await pool.query(
    `SELECT d.slug FROM disease_lecture l JOIN disease d ON d.id = l.disease_id`
  );
  return new Set(rows.map((r: { slug: string }) => r.slug));
}

// Publish (topic) or remove (null) a page's lecture.
export async function setLectureTopic(diseaseId: string, topic: unknown | null): Promise<void> {
  if (topic === null) {
    await pool.query(`DELETE FROM disease_lecture WHERE disease_id = $1`, [diseaseId]);
    return;
  }
  await pool.query(
    `INSERT INTO disease_lecture (disease_id, topic, published_at) VALUES ($1, $2, now())
     ON CONFLICT (disease_id) DO UPDATE SET topic = EXCLUDED.topic, published_at = now()`,
    [diseaseId, JSON.stringify(topic)]
  );
}
