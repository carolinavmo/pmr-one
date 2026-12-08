import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { pool } from "@/lib/db";

// TEMPORARY — applies migration 0076 (disease_lecture: one video lesson
// per library page) to production. Remove this route once run.
export async function POST() {
  const sql = await readFile(path.join(process.cwd(), "db/migrations/0076_disease_lecture.sql"), "utf8");
  try {
    await pool.query(sql);
    const { rows } = await pool.query(`SELECT COUNT(*)::int AS lectures FROM disease_lecture`);
    return NextResponse.json({ ok: true, ...rows[0] });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
