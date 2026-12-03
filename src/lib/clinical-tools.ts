import { cache } from "react";
import { unstable_cache } from "next/cache";
import { pool } from "@/lib/db";
import type { CardColor } from "@/lib/editorial-blocks";

// Clinical Tools v1 — a generic, data-driven calculator engine (see
// db/migrations/0034_clinical_calculators.sql). Same "plain
// pool.query, no ORM" shape as study-planner.ts. Public content, no
// user_id scoping anywhere in this file — unlike study_task, a
// calculator isn't owned by anyone.

export interface CalculatorItemOption {
  value: number;
  label: string;
  description?: string;
}

export interface CalculatorItem {
  id: string;
  label: string;
  instructions?: string;
  options: CalculatorItemOption[];
  // Optional grouping label for scales organized into subsections —
  // e.g. FIM's 6 official subscales (Self-Care, Sphincter Control,
  // Transfers, Locomotion, Communication, Social Cognition). Consecutive
  // items sharing the same section render under one subsection heading
  // with its own subtotal; Barthel has none, so it renders as a single
  // flat list.
  section?: string;
  // Optional coarser grouping *above* section — e.g. FIM's Motor vs.
  // Cognitive split, which itself contains several sections. Used only
  // for the calculation-detail summary line's per-domain subtotal
  // (e.g. "Motor: 70 | Cognitive: 27"); the item-by-item "Score by
  // item" card groups by section, not domain.
  domain?: string;
  // True for a long numeric rating scale where every option's label is
  // just its own value (e.g. SPADI/PRWE's 0-10 pain/difficulty scales)
  // and only the two endpoints carry real wording, via description.
  // Renders as a single non-wrapping row of small numbered buttons
  // instead of the standard descriptive option cards — those cards
  // assume a handful of options each with its own real label, which
  // reads badly at 11 options that are all just numerals. Not inferred
  // from option count alone: RASS also has 10 options, but each carries
  // a distinct, meaningful label (not a plain numeral) that still needs
  // the full card treatment.
  numericScale?: boolean;
}

export interface CalculatorInterpretationBand {
  min: number;
  max: number;
  label: string;
  description?: string;
  severity?: "good" | "warning" | "serious" | "critical";
}

// For scales with no published severity cut-offs (e.g. FIM) — a
// fallback shown in place of a band-specific interpretation, paired
// with a continuous gradient range bar instead of discrete colored
// segments. Ignored when `interpretation` bands are present.
export interface CalculatorResultNote {
  label: string;
  description?: string;
  lowLabel: string;
  highLabel: string;
}

export type CalculatorScoring =
  | { method: "sum" }
  | { method: "formula"; formula: string };

export interface CalculatorSource {
  citation: string;
  url?: string;
}

export interface CalculatorDefinition {
  items: CalculatorItem[];
  scoring: CalculatorScoring;
  // For "sum"-scored calculators, min/max are always derivable from the
  // items themselves (and almost never set) — CalculatorRunner falls
  // back to that derivation. A "formula"-scored calculator's result
  // lives on a different scale than its raw item values (e.g. DASH's
  // 1-5 items produce a 0-100 result), so both bounds must be stated
  // explicitly; minScore has no derived fallback at all, unlike maxScore.
  minScore?: number;
  maxScore?: number;
  interpretation?: CalculatorInterpretationBand[];
  // Fallback shown only when `interpretation` is absent — see
  // CalculatorResultNote.
  resultNote?: CalculatorResultNote;
  // Plain-language description of the scoring method, authored per
  // calculator (and per locale, like item/option text) rather than
  // derived from scoring.method — a formula-scored scale needs prose
  // no generic renderer could produce from the formula name alone.
  calculationExplanation?: string;
  // The citation text is carried unchanged across every locale's
  // translation row (scientific citations aren't translated); only
  // calculationExplanation actually varies per locale.
  source?: CalculatorSource;
  // True for scales that are themselves proprietary/licensed instruments
  // (e.g. FIM, owned by UDSMR) — triggers a generic "not an official/
  // certified implementation" notice distinct from the unofficial-
  // translation notice, and shown regardless of locale.
  proprietary?: boolean;
  // True when a LOWER score is clinically better — e.g. the modified
  // Rankin Scale (0 = no symptoms, 6 = dead). Every other calculator so
  // far is ascending-good (higher = more independent), which the
  // per-item severity bar and the resultNote gradient bar both assume
  // by default; this flips both so "low" still renders as good/green
  // instead of red. Discrete `interpretation` bands are unaffected —
  // their severity is authored explicitly per band regardless of order.
  descendingGood?: boolean;
}

export interface CalculatorCategory {
  id: string;
  slug: string;
  name: string;
  color: CardColor;
  position: number;
}

export interface CalculatorSummary {
  id: string;
  slug: string;
  categorySlug: string;
  categoryName: string;
  categoryColor: CardColor;
  name: string;
  abbreviation: string | null;
  description: string;
  population: string | null;
  itemCount: number;
  estimatedMinutesMin: number | null;
  estimatedMinutesMax: number | null;
  // True for the small set of free-preview instruments a signed-out
  // visitor can actually run — every other calculator still shows its
  // card here (browsable, not hidden), but its detail page gates the
  // interactive runner itself behind a session (see
  // /clinical-tools/[slug]/page.tsx).
  isPublic: boolean;
}

export interface Calculator extends CalculatorSummary {
  definition: CalculatorDefinition;
}

function mapCategoryRow(r: {
  id: string;
  slug: string;
  name: string;
  color: string;
  position: number;
}): CalculatorCategory {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    color: r.color as CardColor,
    position: r.position,
  };
}

// Now read on every route (Pass 3 — the /clinical-tools sidebar
// replaces the topic tree there, but Sidebar.tsx has no server-side
// way to know it's on that route without middleware, so it always
// fetches both). 10 categories, near-static reference content with no
// live edit path (seeded only by migrations 0034-0038) — cheap to
// cache with a plain time-based TTL, same shape as library-home.ts's
// getLibraryForest, no invalidation tag needed since nothing ever
// writes to this table at runtime.
const getCalculatorCategoriesCached = unstable_cache(
  async (): Promise<CalculatorCategory[]> => {
    const { rows } = await pool.query(
      `SELECT id, slug, name, color, position
       FROM clinical_calculator_category
       ORDER BY position, name`
    );
    return rows.map(mapCategoryRow);
  },
  ["clinical-tools-categories"],
  { revalidate: 300 }
);

export const getCalculatorCategories = cache(getCalculatorCategoriesCached);

// English (`locale === "en"`) always reads the source columns directly.
// Any other locale LEFT JOINs the translation row for that locale and
// falls back to the source column when no translation exists yet —
// never blank, never a 404 for an untranslated calculator. Cached the
// same way as getCalculatorCategories above (see its comment) — this
// one's cache key is keyed by `locale` automatically (unstable_cache
// incorporates its call arguments), so each locale gets its own entry.
const getAllCalculatorsCached = unstable_cache(
  async (locale: string): Promise<CalculatorSummary[]> => {
    const { rows } = await pool.query(
      `SELECT
         c.id, c.slug,
         cat.slug AS category_slug, cat.name AS category_name, cat.color AS category_color,
         COALESCE(t.name, c.name) AS name,
         c.abbreviation,
         COALESCE(t.description, c.description) AS description,
         c.population, c.estimated_minutes_min, c.estimated_minutes_max, c.is_public,
         jsonb_array_length(COALESCE(t.definition, c.definition) -> 'items') AS item_count
       FROM clinical_calculator c
       JOIN clinical_calculator_category cat ON cat.id = c.category_id
       LEFT JOIN clinical_calculator_translation t
         ON t.calculator_id = c.id AND t.locale = $1
       WHERE c.status = 'published'
       ORDER BY cat.position, c.position, c.name`,
      [locale]
    );
    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      categorySlug: r.category_slug,
      categoryName: r.category_name,
      categoryColor: r.category_color as CardColor,
      name: r.name,
      abbreviation: r.abbreviation,
      description: r.description,
      population: r.population,
      itemCount: r.item_count,
      estimatedMinutesMin: r.estimated_minutes_min,
      estimatedMinutesMax: r.estimated_minutes_max,
      isPublic: r.is_public,
    }));
  },
  ["clinical-tools-all-calculators"],
  { revalidate: 300 }
);

export const getAllCalculators = cache(getAllCalculatorsCached);

export async function getCalculatorBySlug(
  slug: string,
  locale: string
): Promise<Calculator | null> {
  const { rows } = await pool.query(
    `SELECT
       c.id, c.slug,
       cat.slug AS category_slug, cat.name AS category_name, cat.color AS category_color,
       COALESCE(t.name, c.name) AS name,
       c.abbreviation,
       COALESCE(t.description, c.description) AS description,
       c.population, c.estimated_minutes_min, c.estimated_minutes_max, c.is_public,
       COALESCE(t.definition, c.definition) AS definition
     FROM clinical_calculator c
     JOIN clinical_calculator_category cat ON cat.id = c.category_id
     LEFT JOIN clinical_calculator_translation t
       ON t.calculator_id = c.id AND t.locale = $2
     WHERE c.slug = $1 AND c.status = 'published'`,
    [slug, locale]
  );
  const r = rows[0];
  if (!r) return null;
  const definition = r.definition as CalculatorDefinition;
  return {
    id: r.id,
    slug: r.slug,
    categorySlug: r.category_slug,
    categoryName: r.category_name,
    categoryColor: r.category_color as CardColor,
    name: r.name,
    abbreviation: r.abbreviation,
    description: r.description,
    population: r.population,
    itemCount: definition.items.length,
    estimatedMinutesMin: r.estimated_minutes_min,
    estimatedMinutesMax: r.estimated_minutes_max,
    isPublic: r.is_public,
    definition,
  };
}

// Just enough of each definition for the /clinical-tools index's
// preview pane (score range + interpretation bands) — kept separate
// from getAllCalculators, which every route's sidebar also reads, so
// the full item lists and this extra payload never ride along there.
export interface CalculatorPreview {
  scoreMin: number;
  scoreMax: number;
  bands: Pick<CalculatorInterpretationBand, "min" | "max" | "label" | "severity">[];
  resultNote: Pick<CalculatorResultNote, "lowLabel" | "highLabel"> | null;
  descendingGood: boolean;
}

function previewFromDefinition(definition: CalculatorDefinition): CalculatorPreview {
  const items = definition.items ?? [];
  const optionValues = (item: CalculatorItem) => item.options.map((o) => o.value);
  return {
    scoreMin: definition.minScore ?? items.reduce((sum, item) => sum + Math.min(...optionValues(item)), 0),
    scoreMax: definition.maxScore ?? items.reduce((sum, item) => sum + Math.max(...optionValues(item)), 0),
    bands: (definition.interpretation ?? []).map(({ min, max, label, severity }) => ({ min, max, label, severity })),
    resultNote: definition.resultNote
      ? { lowLabel: definition.resultNote.lowLabel, highLabel: definition.resultNote.highLabel }
      : null,
    descendingGood: Boolean(definition.descendingGood),
  };
}

const getCalculatorPreviewsCached = unstable_cache(
  async (locale: string): Promise<Record<string, CalculatorPreview>> => {
    const { rows } = await pool.query(
      `SELECT c.id, COALESCE(t.definition, c.definition) AS definition
       FROM clinical_calculator c
       LEFT JOIN clinical_calculator_translation t
         ON t.calculator_id = c.id AND t.locale = $1
       WHERE c.status = 'published'`,
      [locale]
    );
    const previews: Record<string, CalculatorPreview> = {};
    for (const r of rows) previews[r.id] = previewFromDefinition(r.definition as CalculatorDefinition);
    return previews;
  },
  ["clinical-tools-previews"],
  { revalidate: 300 }
);

export const getCalculatorPreviews = cache(getCalculatorPreviewsCached);
