import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db";

// TEMPORARY — adds a Module start slide to each AC joint injury video-lesson
// module and a Sources slide to the one module whose written section cites
// references. Edits the stored lesson in place; slides already there are
// left alone, so running it twice changes nothing. POST {dryRun:true}
// reports without writing. Remove once run.

const SLUG = "acromioclavicular-joint-injury";

const START: Record<string, string[]> = {
  "Introduction": ["What this injury is", "Why this lands in a PM&R clinic", "Terminology"],
  "Anatomy and biomechanics": ["The joint and the two ligament systems", "What happens when you cut them", "Conoid versus trapezoid", "The clavicle as a strut", "Why horizontal instability is the harder problem"],
  "Mechanism": ["The usual mechanism", "Why the grades form a sequence", "The indirect mechanism"],
};

const SOURCES: Record<string, string[]> = {
  "Anatomy and biomechanics": [
    "Fraipont GM, Beyer RS, McGarry MH, Lee TQ. Acromioclavicular joint biomechanics: a systematic review. JSES Rev Rep Tech. 2024;4(4):668–675. doi:10.1016/j.xrrt.2024.06.009",
    "Hattori F, Ochiai N, Hashimoto E, et al. Effects of acromioclavicular and coracoclavicular ligament stability on acromioclavicular joint dislocation: insights from a cadaveric study. Clin Shoulder Elb. 2025;28:276–282. doi:10.5397/cise.2025.00157",
    "Jung KH. Critical role of the acromioclavicular ligament in posterior stability: a paradigm shift in acromioclavicular joint reconstruction. Clin Shoulder Elb. 2025;28(3):263–265. doi:10.5397/cise.2025.00843",
    "Dawson PA, et al.; Debski RE, et al.; Mazzocca AD, et al. — as reported in Fraipont 2024.",
    "Scheibel M, et al.; Morikawa D, et al.; Saier T, et al.; Jordan RW, et al. — as reported in Jung 2025.",
  ],
};

type Block = { type?: string } & Record<string, unknown>;
type Mod = { title?: string; blocks: Block[] } & Record<string, unknown>;

export async function POST(req: NextRequest) {
  const { dryRun } = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
  const { rows } = await pool.query<{ id: string; topic: { modules?: Mod[] } | null }>(
    `SELECT d.id, l.topic FROM disease d JOIN disease_lecture l ON l.disease_id = d.id WHERE d.slug = $1`,
    [SLUG]
  );
  const modules = rows[0]?.topic?.modules;
  if (!Array.isArray(modules)) return NextResponse.json({ ok: false, error: "no video lesson with modules" }, { status: 404 });
  const changes: string[] = [];
  for (const m of modules) {
    const t = m.title ?? "";
    if (!Array.isArray(m.blocks)) continue;
    if (START[t] && m.blocks[0]?.type !== "section") { m.blocks.unshift({ type: "section", title: t, items: START[t] }); changes.push(`${t}: + Module start`); }
    if (SOURCES[t] && !m.blocks.some((b) => b.type === "sources")) { m.blocks.push({ type: "sources", title: "Sources", refs: SOURCES[t] }); changes.push(`${t}: + Sources`); }
  }
  const summary = modules.map((m) => `${m.title} (${m.blocks.length} slides)`);
  if (dryRun || !changes.length) return NextResponse.json({ ok: true, dryRun: !!dryRun, changes, summary });
  await pool.query(`UPDATE disease_lecture SET topic = $2, published_at = now() WHERE disease_id = $1`, [rows[0].id, JSON.stringify({ modules })]);
  for (const l of ["en", "es", "pt-br", "pt-pt"]) {
    revalidatePath(`/${l}/learn/${SLUG}`);
    revalidatePath(`/${l}/conditions/${SLUG}/video`);
  }
  return NextResponse.json({ ok: true, changes, summary });
}
