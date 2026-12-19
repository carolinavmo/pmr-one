import { getClaude, CLAUDE_MODEL, FALLBACK_BETA } from "@/lib/ai/claude";

export interface ExtractedTable {
  columns: string[];
  rows: string[][];
}

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
type AllowedType = (typeof ALLOWED_TYPES)[number];
export const MAX_TABLE_IMAGE_BYTES = 5 * 1024 * 1024;

const SCHEMA = {
  type: "object",
  properties: {
    columns: { type: "array", items: { type: "string" } },
    rows: { type: "array", items: { type: "array", items: { type: "string" } } },
  },
  required: ["columns", "rows"],
  additionalProperties: false,
};

const PROMPT = `This image is a screenshot of a table from a medical teaching document. Transcribe it exactly.

Rules:
- "columns" are the header cells, left to right. "rows" are the body rows; every row has exactly as many cells as there are columns (use "" for an empty cell).
- Copy the wording, spelling (keep British or American spelling as shown), punctuation, symbols (→, ≥, %, +) and dashes exactly. Do not correct, summarise or add anything.
- A cell that wraps onto several lines in the image is one cell: join its lines with a single space.
- Text shown in bold inside a cell: wrap it in <strong>…</strong>. Italic: <em>…</em>. No other HTML or markdown.
- Do not bold whole first-column cells unless they are bold in the image.
- If the image contains no table, return {"columns": [], "rows": []}.`;

export async function extractTableFromImage(bytes: Buffer, mediaType: string): Promise<ExtractedTable> {
  if (!ALLOWED_TYPES.includes(mediaType as AllowedType)) throw new Error("Use a PNG, JPEG, WebP or GIF image.");
  if (bytes.length > MAX_TABLE_IMAGE_BYTES) throw new Error("The image is larger than 5 MB.");

  const response = await getClaude().beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType as AllowedType, data: bytes.toString("base64") } },
          { type: "text", text: PROMPT },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new Error("The table could not be read from this image.");
  if (response.stop_reason === "max_tokens") throw new Error("The table is too large to read in one go — try a smaller screenshot.");
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new Error("The table could not be read from this image.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.text);
  } catch {
    throw new Error("The table could not be read from this image.");
  }
  const p = parsed as Partial<ExtractedTable>;
  if (!Array.isArray(p.columns) || !Array.isArray(p.rows)) throw new Error("The table could not be read from this image.");
  const columns = p.columns.map((c) => String(c ?? "").trim());
  if (columns.length === 0) throw new Error("No table was found in this image.");
  const rows = p.rows
    .filter(Array.isArray)
    .map((r) => columns.map((_, i) => String(r[i] ?? "").trim()))
    .filter((r) => r.some(Boolean));
  if (rows.length === 0) throw new Error("No table rows were found in this image.");
  return { columns, rows };
}
