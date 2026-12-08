import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db";
import data from "./modules.json";

// TEMPORARY — gives the AC joint injury page its first three video-lesson
// modules (Introduction, Anatomy and biomechanics, Mechanism), generated
// from the written lesson. Only writes when the page has no video lesson
// yet. POST {dryRun:true} reports without writing. Remove once run.

const SLUG = "acromioclavicular-joint-injury";

export async function POST(req: NextRequest) {
  const { dryRun } = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
  const { rows } = await pool.query<{ id: string; has: boolean }>(
    `SELECT d.id, (l.disease_id IS NOT NULL) AS has FROM disease d LEFT JOIN disease_lecture l ON l.disease_id = d.id WHERE d.slug = $1`,
    [SLUG]
  );
  if (rows.length !== 1) return NextResponse.json({ ok: false, error: "page not found" }, { status: 404 });
  if (rows[0].has) return NextResponse.json({ ok: true, skipped: "this page already has a video lesson" });
  const modules = data.modules.map((m, i) => ({ id: `ac-injury-m${i + 1}`, ...m }));
  const summary = modules.map((m) => `${m.title} (${m.blocks.length} slides)`);
  if (dryRun) return NextResponse.json({ ok: true, dryRun: true, would: summary });
  await pool.query(
    `INSERT INTO disease_lecture (disease_id, topic, published_at) VALUES ($1, $2, now()) ON CONFLICT (disease_id) DO NOTHING`,
    [rows[0].id, JSON.stringify({ modules })]
  );
  for (const l of ["en", "es", "pt-br", "pt-pt"]) {
    revalidatePath(`/${l}/learn/${SLUG}`);
    revalidatePath(`/${l}/conditions/${SLUG}/video`);
  }
  return NextResponse.json({ ok: true, wrote: summary });
}
