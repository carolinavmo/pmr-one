import type { CardColor } from "@/lib/editorial-blocks";
import { CARD_COLOR_ORDER, CARD_COLOR_LABEL, CARD_COLOR_SWATCH } from "@/lib/card-colors";

// A single 20-swatch popover of the decorative CardColor palette —
// shared by every picker that offers those colors as a choice
// (ParagraphBlockView's card-style and per-badge pickers,
// RichEditableText's text-color and background-color pickers). One
// popover, positioned by the caller (via a wrapping `relative`
// ancestor), not a component that owns its own trigger button — each
// consumer's trigger looks different enough (a palette icon, a small
// swatch dot, a toolbar button) that forcing one shared trigger would
// cost more than the popover body itself saves. 5 columns (not the
// original 4) so the widened 20-color palette lands in 4 even rows
// instead of 5 — a slightly smaller swatch (size-6, was size-7) keeps
// the popover from getting noticeably wider.
// `extraOptions` lets one picker offer a choice outside the shared
// palette (Highlight Card's "Dark navy" fill) without adding a new
// CardColor that every other picker and lookup table would then need.
export type ExtraSwatchOption = { value: string; label: string; swatchClass: string };

export function ColorSwatchPicker({
  onPick,
  className = "absolute top-6 right-0 z-10 w-48",
  extraOptions,
  extraOptionsTitle,
  onPickExtra,
}: {
  onPick: (color: CardColor) => void;
  className?: string;
  extraOptions?: ExtraSwatchOption[];
  extraOptionsTitle?: string;
  onPickExtra?: (value: string) => void;
}) {
  return (
    <div className={`${className} rounded-lg border border-border bg-surface-raised p-2 shadow-md`}>
      <div className="grid grid-cols-5 gap-1.5">
        {CARD_COLOR_ORDER.map((color) => (
          <button
            key={color}
            type="button"
            title={CARD_COLOR_LABEL[color]}
            onClick={() => onPick(color)}
            className={`size-6 rounded-full ${CARD_COLOR_SWATCH[color]} transition-transform duration-base hover:scale-110`}
          />
        ))}
      </div>
      {extraOptions && extraOptions.length > 0 && (
        <div className="mt-2 border-t border-border pt-2">
          {extraOptionsTitle && (
            <p className="mb-1.5 font-ui text-[11px] font-semibold text-secondary">{extraOptionsTitle}</p>
          )}
          <div className="grid grid-cols-5 gap-1.5">
            {extraOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                title={option.label}
                aria-label={option.label}
                onClick={() => onPickExtra?.(option.value)}
                className={`size-6 rounded-full ${option.swatchClass} transition-transform duration-base hover:scale-110`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
