import type { KeyboardEvent as ReactKeyboardEvent } from "react";

// Typing shortcut for rich-text (contentEditable) fields: "->" or "-->"
// turns into "→" the moment the ">" is typed. Goes through
// execCommand("insertText") so it fires the field's input event (autosave)
// and a single Ctrl+Z brings the typed characters back.
// Returns true when it handled the key.
export function replaceArrowOnKey(e: KeyboardEvent | ReactKeyboardEvent): boolean {
  if (e.key !== ">" || e.ctrlKey || e.metaKey || e.altKey) return false;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  const { startContainer: node, startOffset: offset } = sel.getRangeAt(0);
  if (node.nodeType !== Node.TEXT_NODE) return false;
  const dashes = (node as Text).data.slice(0, offset).match(/-{1,2}$/);
  if (!dashes) return false;

  e.preventDefault();
  const range = document.createRange();
  range.setStart(node, offset - dashes[0].length);
  range.setEnd(node, offset);
  sel.removeAllRanges();
  sel.addRange(range);
  document.execCommand("insertText", false, "→");
  return true;
}
