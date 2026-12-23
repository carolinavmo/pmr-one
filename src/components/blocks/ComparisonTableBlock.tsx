"use client";

import { useState } from "react";
import { Plus, X, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Bold } from "lucide-react";
import type { ComparisonTableBlock } from "@/lib/editorial-blocks";
import { useEditMode } from "@/components/disease-page/EditMode";
import {
  updateComparisonTableAction,
  setComparisonTableHeaderHiddenAction,
  setComparisonTableCaptionBelowAction,
  setComparisonTableGroupRowsAction,
} from "@/lib/actions/authoring";
import { RichEditableText, LIST_CONTENT_CLASS } from "@/components/ui/RichEditableText";
import { sanitizeRichText, richTextToPlainText, BOLD_CLASS } from "@/lib/rich-text";
import { TEXT_ALIGN_CLASS } from "@/lib/block-alignment";
import { preserveScrollAcrossSave } from "@/lib/preserve-scroll";

// With "Group label rows" on, a row with text only in its first cell
// (every other cell empty) is a group separator — a full-width label row
// that divides a long table into labelled bands (e.g. "Back muscles —
// superficial group"), rather than a data row with missing values. It is
// opt-in per table: otherwise any half-filled row (a new row mid-typing)
// would suddenly render as a band. Reader view only: the edit view still
// shows it as an ordinary row so it stays editable cell by cell.
function isSeparatorRow(row: string[]): boolean {
  if (row.length < 2) return false;
  const text = (cell: string) => richTextToPlainText(cell).trim();
  return text(row[0]) !== "" && row.slice(1).every((cell) => text(cell) === "");
}

// "Bold column" (founder request): bold or un-bold every cell of one
// column in a single click. A cell counts as bold when every word in it
// sits inside <b>/<strong>/the toolbar's font-bold span; the button
// un-bolds the column only when all its non-empty cells already are.
const isBoldEl = (el: Element) => el.tagName === "B" || el.tagName === "STRONG" || el.classList.contains(BOLD_CLASS);

function parseCell(html: string): HTMLElement {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  return doc.body.firstElementChild as HTMLElement;
}

function cellIsBold(html: string): boolean {
  const root = parseCell(html);
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let any = false;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!(n as Text).data.trim()) continue;
    any = true;
    let el = n.parentElement;
    while (el && el !== root && !isBoldEl(el)) el = el.parentElement;
    if (!el || el === root) return false;
  }
  return any;
}

function stripBold(html: string): string {
  const root = parseCell(html);
  for (const el of Array.from(root.querySelectorAll("b, strong"))) el.replaceWith(...Array.from(el.childNodes));
  for (const el of Array.from(root.querySelectorAll(`.${BOLD_CLASS}`))) {
    el.classList.remove(BOLD_CLASS);
    if (!el.getAttribute("class")) el.removeAttribute("class");
  }
  return root.innerHTML;
}

function setCellBold(html: string, bold: boolean): string {
  if (!richTextToPlainText(html).trim()) return html;
  const plain = stripBold(html);
  return bold ? `<strong>${plain}</strong>` : plain;
}

// A grid, not a list — add/remove row and column controls sit at the
// grid's own edges rather than reusing the up/down reorder pattern
// every other multi-item block uses, since rows and columns don't
// have the same "step order" meaning a Timeline or algorithm does.
//
// Cells and column headers are RichEditableText, same toolbar
// (Bold/Italic/.../symbols) as every prose field — a table cell is
// still prose, just a short one, and a founder request specifically
// asked for the same formatting options here. Each cell's own
// onSave computes the *whole* next columns/rows array (RichEditableText
// only reports its own field's final value at blur, unlike an
// <input>'s per-keystroke onChange) and calls updateComparisonTableAction
// directly — commit() below stays for the add/delete row/column actions,
// which already operate on the full arrays.
export function ComparisonTableBlockView({
  block,
}: {
  block: ComparisonTableBlock;
}) {
  const { editing } = useEditMode();
  const [columns, setColumns] = useState<string[]>(block.columns);
  const [rows, setRows] = useState<string[][]>(block.rows);
  const [caption, setCaption] = useState<string>(block.caption ?? "");
  const [hideHeader, setHideHeader] = useState<boolean>(block.hideHeader ?? false);
  const [captionBelow, setCaptionBelow] = useState<boolean>(block.captionBelow ?? false);
  const [groupRows, setGroupRows] = useState<boolean>(block.groupRows ?? false);

  const commit = (nextColumns: string[], nextRows: string[][]) => {
    setColumns(nextColumns);
    setRows(nextRows);
    preserveScrollAcrossSave(() => updateComparisonTableAction(block.id, nextColumns, nextRows, caption));
  };

  // Reordering swaps two neighbours and saves the whole grid, like the
  // add/delete buttons. Moving a column moves that cell in every row too.
  const swap = <T,>(arr: T[], i: number, j: number): T[] => {
    const next = [...arr];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };
  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    commit(columns, swap(rows, index, target));
  };
  const moveColumn = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= columns.length) return;
    commit(
      swap(columns, index, target),
      rows.map((row) => swap(row, index, target))
    );
  };

  const toggleColumnBold = (colIndex: number) => {
    const filled = rows.map((r) => r[colIndex] ?? "").filter((c) => richTextToPlainText(c).trim());
    const makeBold = !(filled.length > 0 && filled.every(cellIsBold));
    commit(
      columns,
      rows.map((r) => r.map((c, j) => (j === colIndex ? setCellBold(c, makeBold) : c)))
    );
  };

  const saveColumn = async (colIndex: number, html: string) => {
    const nextColumns = columns.map((c, i) => (i === colIndex ? html : c));
    setColumns(nextColumns);
    await preserveScrollAcrossSave(() => updateComparisonTableAction(block.id, nextColumns, rows, caption));
  };

  const saveCell = async (rowIndex: number, colIndex: number, html: string) => {
    const nextRows = rows.map((r, i) =>
      i === rowIndex ? r.map((c, j) => (j === colIndex ? html : c)) : r
    );
    setRows(nextRows);
    await preserveScrollAcrossSave(() => updateComparisonTableAction(block.id, columns, nextRows, caption));
  };

  const saveCaption = async (html: string) => {
    setCaption(html);
    await preserveScrollAcrossSave(() => updateComparisonTableAction(block.id, columns, rows, html));
  };

  const toggleHeader = (hidden: boolean) => {
    setHideHeader(hidden);
    preserveScrollAcrossSave(() => setComparisonTableHeaderHiddenAction(block.id, hidden));
  };

  const toggleGroupRows = (on: boolean) => {
    setGroupRows(on);
    preserveScrollAcrossSave(() => setComparisonTableGroupRowsAction(block.id, on));
  };

  const toggleCaptionBelow = (below: boolean) => {
    setCaptionBelow(below);
    preserveScrollAcrossSave(() => setComparisonTableCaptionBelowAction(block.id, below));
  };

  const captionAlign = block.layout?.textAlign ?? "left";
  // Above the table the caption is a normal-size title; below it, it's a
  // small source / reference line.
  const captionSize = captionBelow ? "text-xs" : "text-sm";

  if (!editing) {
    // The caption is rich text (the editor saves HTML), so it has to be
    // rendered as HTML — printing it as text showed stray "<br>" — and an
    // emptied caption (just a <br>) counts as no caption.
    const captionEl =
      block.caption && richTextToPlainText(block.caption).trim() ? (
        <p
          className={`font-ui ${captionSize} text-secondary ${TEXT_ALIGN_CLASS[captionAlign]} ${LIST_CONTENT_CLASS}`}
          dangerouslySetInnerHTML={{ __html: sanitizeRichText(block.caption) }}
        />
      ) : null;
    return (
      <div className="flex flex-col gap-2">
        {!captionBelow && captionEl}
        <div className="overflow-hidden rounded-lg border border-navy">
          <table className="w-full border-collapse font-reading text-sm">
            {!hideHeader && (
              <thead>
                <tr className="bg-navy">
                  {block.columns.map((column, i) => (
                    <th
                      key={i}
                      className={`px-3 py-2 text-left font-ui text-xs font-bold tracking-wider text-white uppercase ${LIST_CONTENT_CLASS}`}
                      dangerouslySetInnerHTML={{ __html: sanitizeRichText(column) }}
                    />
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {block.rows.map((row, rowIndex) =>
                groupRows && isSeparatorRow(row) ? (
                  <tr key={rowIndex} className="border-b border-navy/25 bg-navy/10 last:border-0">
                    <td
                      colSpan={block.columns.length}
                      className={`px-3 py-1.5 font-ui text-xs font-bold tracking-wider text-navy uppercase ${LIST_CONTENT_CLASS}`}
                      dangerouslySetInnerHTML={{ __html: sanitizeRichText(row[0]) }}
                    />
                  </tr>
                ) : (
                  <tr key={rowIndex} className="border-b border-navy/25 last:border-0">
                    {row.map((cell, cellIndex) => (
                      <td
                        key={cellIndex}
                        className={`px-3 py-2 text-primary ${LIST_CONTENT_CLASS}`}
                        dangerouslySetInnerHTML={{ __html: sanitizeRichText(cell) }}
                      />
                    ))}
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
        {captionBelow && captionEl}
      </div>
    );
  }

  const captionEditor = (
    <RichEditableText
      value={caption}
      onSave={saveCaption}
      placeholder={captionBelow ? "Source / reference (optional)" : "Table caption (optional)"}
      className={`font-ui ${captionSize} text-secondary ${TEXT_ALIGN_CLASS[captionAlign]}`}
    />
  );

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
        {!captionBelow && captionEditor}
        <table className="w-full border-collapse font-ui text-sm">
          <thead>
            <tr className="border-b border-border">
              {columns.map((column, colIndex) => (
                <th key={colIndex} className="p-1">
                  <div className="flex items-start gap-1">
                    <RichEditableText
                      as="div"
                      value={column}
                      onSave={(html) => saveColumn(colIndex, html)}
                      className="min-w-24 flex-1 font-medium text-primary"
                    />
                    <button
                      type="button"
                      aria-label="Bold column"
                      title="Bold / un-bold every cell in this column"
                      onClick={() => toggleColumnBold(colIndex)}
                      className="flex size-5 shrink-0 items-center justify-center rounded text-secondary hover:bg-border/40 hover:text-primary"
                    >
                      <Bold className="size-3" aria-hidden="true" />
                    </button>
                    {columns.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Move column left"
                          disabled={colIndex === 0}
                          onClick={() => moveColumn(colIndex, -1)}
                          className="flex size-5 shrink-0 items-center justify-center rounded text-secondary hover:bg-border/40 hover:text-primary disabled:opacity-30"
                        >
                          <ChevronLeft className="size-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move column right"
                          disabled={colIndex === columns.length - 1}
                          onClick={() => moveColumn(colIndex, 1)}
                          className="flex size-5 shrink-0 items-center justify-center rounded text-secondary hover:bg-border/40 hover:text-primary disabled:opacity-30"
                        >
                          <ChevronRight className="size-3" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    {columns.length > 1 && (
                      <button
                        type="button"
                        aria-label="Delete column"
                        onClick={() =>
                          commit(
                            columns.filter((_, i) => i !== colIndex),
                            rows.map((row) => row.filter((_, i) => i !== colIndex))
                          )
                        }
                        className="flex size-5 shrink-0 items-center justify-center rounded text-secondary hover:bg-warning/10 hover:text-warning"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-[4.5rem]" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-b border-border last:border-0">
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="p-1 align-top">
                    <RichEditableText
                      as="div"
                      value={cell}
                      onSave={(html) => saveCell(rowIndex, cellIndex, html)}
                      className="min-w-24 text-secondary"
                    />
                  </td>
                ))}
                <td className="w-[4.5rem]">
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      aria-label="Move row up"
                      disabled={rowIndex === 0}
                      onClick={() => moveRow(rowIndex, -1)}
                      className="flex size-6 items-center justify-center rounded text-secondary hover:bg-border/40 hover:text-primary disabled:opacity-30"
                    >
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move row down"
                      disabled={rowIndex === rows.length - 1}
                      onClick={() => moveRow(rowIndex, 1)}
                      className="flex size-6 items-center justify-center rounded text-secondary hover:bg-border/40 hover:text-primary disabled:opacity-30"
                    >
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete row"
                      onClick={() => commit(columns, rows.filter((_, i) => i !== rowIndex))}
                      className="flex size-6 items-center justify-center rounded text-secondary hover:bg-warning/10 hover:text-warning"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      {captionBelow && captionEditor}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => commit(columns, [...rows, columns.map(() => "")])}
          className="flex items-center gap-1.5 rounded px-2 py-1 font-ui text-xs text-accent hover:bg-accent/10"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add row
        </button>
        <button
          type="button"
          onClick={() =>
            commit(
              [...columns, ""],
              rows.map((row) => [...row, ""])
            )
          }
          className="flex items-center gap-1.5 rounded px-2 py-1 font-ui text-xs text-accent hover:bg-accent/10"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add column
        </button>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          <label
            className="flex items-center gap-1.5 font-ui text-xs text-secondary"
            title="A row with text only in its first cell shows as a full-width band that labels the rows below it"
          >
            <input
              type="checkbox"
              checked={groupRows}
              onChange={(e) => toggleGroupRows(e.target.checked)}
              className="size-3.5 accent-accent"
            />
            Group label rows
          </label>
          <label className="flex items-center gap-1.5 font-ui text-xs text-secondary">
            <input
              type="checkbox"
              checked={captionBelow}
              onChange={(e) => toggleCaptionBelow(e.target.checked)}
              className="size-3.5 accent-accent"
            />
            Caption below table
          </label>
          <label className="flex items-center gap-1.5 font-ui text-xs text-secondary">
            <input
              type="checkbox"
              checked={!hideHeader}
              onChange={(e) => toggleHeader(!e.target.checked)}
              className="size-3.5 accent-accent"
            />
            Show header row
          </label>
        </div>
      </div>
    </div>
  );
}
