import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { pool } from "@/lib/db";

// TEMPORARY — applies migration 0075 (course_lesson.player_topic and
// player_published_at for Topic Player lessons) to production.
// Remove this route once run.
export async function POST() {
  const sql = await readFile(path.join(process.cwd(), "db/migrations/0075_course_lesson_player_topic.sql"), "utf8");
  try {
    await pool.query(sql);
    const { rows } = await pool.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_name = 'course_lesson' AND column_name IN ('player_topic', 'player_published_at')
        ORDER BY column_name`
    );
    return NextResponse.json({ ok: true, columns: rows.map((r) => r.column_name) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
