import { pool } from "@/lib/db";

// Video lessons (db/migrations/0076): one per library page, keyed by
// the page's disease id and addressed by its slug. A video lesson is an
// ordered list of modules, each one Topic Player topic (its own slides);
// disease_lecture.topic stores { modules: [...] }.

export interface LecturePage {
  diseaseId: string;
  slug: string;
  name: string;
  status: string;
  // null = no video lesson yet.
  modules: LectureModule[] | null;
}

// A module as the player stores it; only the fields the site reads are typed.
export interface LectureModule {
  id?: string;
  title?: string;
  blocks: unknown[];
}

// Rows written before modules existed hold a single topic: treat it as
// a one-module lesson.
function modulesOf(stored: unknown): LectureModule[] | null {
  if (!stored || typeof stored !== "object") return null;
  const modules = (stored as { modules?: unknown }).modules;
  if (Array.isArray(modules)) return modules.length ? (modules as LectureModule[]) : null;
  return Array.isArray((stored as { blocks?: unknown }).blocks) ? [stored as LectureModule] : null;
}

// A library page plus its video lesson (if any). Unpublished pages only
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
  return { diseaseId: row.id, slug: row.slug, name: row.canonical_name, status: row.status, modules: modulesOf(row.topic) };
}

// Publish (modules) or remove (null) a page's video lesson.
export async function setLectureModules(diseaseId: string, modules: object[] | null): Promise<void> {
  if (modules === null) {
    await pool.query(`DELETE FROM disease_lecture WHERE disease_id = $1`, [diseaseId]);
    return;
  }
  await pool.query(
    `INSERT INTO disease_lecture (disease_id, topic, published_at) VALUES ($1, $2, now())
     ON CONFLICT (disease_id) DO UPDATE SET topic = EXCLUDED.topic, published_at = now()`,
    [diseaseId, JSON.stringify({ modules })]
  );
}
