// "Label card" presets for Highlight Card (founder request, modelled on a
// "Key takeaways" box): a fixed fill with a larger, normal-case label in
// a matching colour, no star chip. Stored in the block's `color` field
// as one of these values. They are a Highlight Card-only extra in the
// colour picker, not CardColors, so no other palette consumer has to
// handle them.
//
// The colours are fixed hex, not theme tokens, so a card looks the same
// in light and dark site mode (light cards keep their dark ink on a pale
// fill; dark cards keep white text). The one exception is "dark" (Dark
// navy), which uses bg-navy-fill: that token already has a dark-mode
// step lighter than the page. Every class is written out in full so
// Tailwind generates it.
//
// While a field is being edited it gets the editor's own background, so
// the body text goes back to normal ink there ([&[contenteditable]]).

export type HighlightPreset = {
  value: string;
  label: string;
  /** Card fill (+ border for light cards). */
  card: string;
  /** "header" chrome's label strip. */
  strip: string;
  /** "framed" chrome's outer mount. */
  mount: string;
  labelText: string;
  body: string;
  /** Picker swatch. */
  swatch: string;
};

const DARK_BODY = "text-white/90 [&[contenteditable]]:text-primary";
const LIGHT_BODY = "text-[#27344a] [&[contenteditable]]:text-primary";

export const HIGHLIGHT_PRESETS: HighlightPreset[] = [
  // Dark
  { value: "dark", label: "Dark navy", card: "bg-navy-fill", strip: "bg-white/5", mount: "bg-navy-fill/50", labelText: "text-[#7fd4dc]", body: DARK_BODY, swatch: "bg-navy-fill ring-2 ring-[#7fd4dc]/70" },
  { value: "dark-teal", label: "Deep teal", card: "bg-[#0d3b3f]", strip: "bg-white/5", mount: "bg-[#0d3b3f]/50", labelText: "text-[#8fe3cf]", body: DARK_BODY, swatch: "bg-[#0d3b3f] ring-2 ring-[#8fe3cf]/70" },
  { value: "dark-green", label: "Forest green", card: "bg-[#1d3b2a]", strip: "bg-white/5", mount: "bg-[#1d3b2a]/50", labelText: "text-[#a8dc8f]", body: DARK_BODY, swatch: "bg-[#1d3b2a] ring-2 ring-[#a8dc8f]/70" },
  { value: "dark-indigo", label: "Indigo", card: "bg-[#2a2350]", strip: "bg-white/5", mount: "bg-[#2a2350]/50", labelText: "text-[#b9b0ff]", body: DARK_BODY, swatch: "bg-[#2a2350] ring-2 ring-[#b9b0ff]/70" },
  { value: "dark-plum", label: "Plum", card: "bg-[#3b1f3d]", strip: "bg-white/5", mount: "bg-[#3b1f3d]/50", labelText: "text-[#f0a8d8]", body: DARK_BODY, swatch: "bg-[#3b1f3d] ring-2 ring-[#f0a8d8]/70" },
  { value: "dark-wine", label: "Wine", card: "bg-[#4a1d26]", strip: "bg-white/5", mount: "bg-[#4a1d26]/50", labelText: "text-[#ffb0a8]", body: DARK_BODY, swatch: "bg-[#4a1d26] ring-2 ring-[#ffb0a8]/70" },
  { value: "dark-umber", label: "Umber", card: "bg-[#3a2a1c]", strip: "bg-white/5", mount: "bg-[#3a2a1c]/50", labelText: "text-[#f2c48d]", body: DARK_BODY, swatch: "bg-[#3a2a1c] ring-2 ring-[#f2c48d]/70" },
  { value: "dark-mustard", label: "Mustard", card: "bg-[#3d3415]", strip: "bg-white/5", mount: "bg-[#3d3415]/50", labelText: "text-[#f5d76e]", body: DARK_BODY, swatch: "bg-[#3d3415] ring-2 ring-[#f5d76e]/70" },
  { value: "dark-charcoal", label: "Charcoal", card: "bg-[#26292e]", strip: "bg-white/5", mount: "bg-[#26292e]/50", labelText: "text-[#8ec5ff]", body: DARK_BODY, swatch: "bg-[#26292e] ring-2 ring-[#8ec5ff]/70" },
  // Light
  { value: "light-teal", label: "Soft teal", card: "bg-[#e6f4f5] border border-[#b7dfe2]", strip: "bg-[#b7dfe2]/50", mount: "bg-[#b7dfe2]", labelText: "text-[#0b6a72]", body: LIGHT_BODY, swatch: "bg-[#e6f4f5] ring-2 ring-[#0b6a72]/60" },
  { value: "light-navy", label: "Pale navy", card: "bg-[#e8eef8] border border-[#c3d2ec]", strip: "bg-[#c3d2ec]/50", mount: "bg-[#c3d2ec]", labelText: "text-[#14284a]", body: LIGHT_BODY, swatch: "bg-[#e8eef8] ring-2 ring-[#14284a]/60" },
  { value: "light-green", label: "Sage green", card: "bg-[#eaf5ea] border border-[#c4e3c4]", strip: "bg-[#c4e3c4]/50", mount: "bg-[#c4e3c4]", labelText: "text-[#2d6a33]", body: LIGHT_BODY, swatch: "bg-[#eaf5ea] ring-2 ring-[#2d6a33]/60" },
  { value: "light-lavender", label: "Lavender", card: "bg-[#efedfb] border border-[#d4cff3]", strip: "bg-[#d4cff3]/50", mount: "bg-[#d4cff3]", labelText: "text-[#4a3fa3]", body: LIGHT_BODY, swatch: "bg-[#efedfb] ring-2 ring-[#4a3fa3]/60" },
  { value: "light-blush", label: "Blush", card: "bg-[#f8ebf2] border border-[#ecc9db]", strip: "bg-[#ecc9db]/50", mount: "bg-[#ecc9db]", labelText: "text-[#8a2f5c]", body: LIGHT_BODY, swatch: "bg-[#f8ebf2] ring-2 ring-[#8a2f5c]/60" },
  { value: "light-coral", label: "Coral", card: "bg-[#fbece9] border border-[#f1cbc3]", strip: "bg-[#f1cbc3]/50", mount: "bg-[#f1cbc3]", labelText: "text-[#9a3b26]", body: LIGHT_BODY, swatch: "bg-[#fbece9] ring-2 ring-[#9a3b26]/60" },
  { value: "light-sand", label: "Sand", card: "bg-[#f6f0e6] border border-[#e6d6bb]", strip: "bg-[#e6d6bb]/50", mount: "bg-[#e6d6bb]", labelText: "text-[#7a5320]", body: LIGHT_BODY, swatch: "bg-[#f6f0e6] ring-2 ring-[#7a5320]/60" },
  { value: "light-butter", label: "Butter yellow", card: "bg-[#fdf6d8] border border-[#efdf9c]", strip: "bg-[#efdf9c]/50", mount: "bg-[#efdf9c]", labelText: "text-[#7a5a00]", body: LIGHT_BODY, swatch: "bg-[#fdf6d8] ring-2 ring-[#7a5a00]/60" },
  { value: "light-honey", label: "Honey", card: "bg-[#fcedc8] border border-[#f0d38a]", strip: "bg-[#f0d38a]/50", mount: "bg-[#f0d38a]", labelText: "text-[#8a5a00]", body: LIGHT_BODY, swatch: "bg-[#fcedc8] ring-2 ring-[#8a5a00]/60" },
  { value: "light-gray", label: "Cool gray", card: "bg-[#f1f3f5] border border-[#d8dde3]", strip: "bg-[#d8dde3]/50", mount: "bg-[#d8dde3]", labelText: "text-[#3b4656]", body: LIGHT_BODY, swatch: "bg-[#f1f3f5] ring-2 ring-[#3b4656]/60" },
];

const BY_VALUE = new Map(HIGHLIGHT_PRESETS.map((p) => [p.value, p]));

export function highlightPreset(color: string | undefined): HighlightPreset | undefined {
  return color ? BY_VALUE.get(color) : undefined;
}
