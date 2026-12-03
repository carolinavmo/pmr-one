"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Lock, Star } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { CalculatorCategory, CalculatorPreview, CalculatorSummary } from "@/lib/clinical-tools";
import { CalculatorFavoriteStar } from "@/components/clinical-tools/CalculatorFavoriteStar";

// "Option M" of design/clinical-tools-options.html — categories, that
// category's calculators, then a preview of the selected one, side by
// side like a mail app. Every click only updates the pane to its right;
// nothing navigates away until "Open calculator". Below lg the category
// pane folds into a <select>; below md the preview pane drops out and
// each row links straight to its calculator instead.

// Same severity → semantic-token mapping as CalculatorRunner's range bar.
const SEVERITY_FILL_CLASS: Record<string, string> = {
  good: "bg-trust",
  warning: "bg-insight",
  serious: "bg-card-orange",
  critical: "bg-warning",
};
const DEFAULT_SEVERITY_FILL_CLASS = "bg-border";
const GRADIENT_STOPS = ["var(--color-warning)", "var(--color-card-orange)", "var(--color-insight)", "var(--color-trust)"];

type Selection = "all" | "favourites" | string;

export function ClinicalToolsPanes({
  categories,
  calculators,
  previews,
  favoritedIds,
  isSignedIn,
  totalCount,
  toolbar,
  renderList,
}: {
  // Already filtered by the search box (which lives in `toolbar`).
  categories: CalculatorCategory[];
  calculators: CalculatorSummary[];
  previews: Record<string, CalculatorPreview>;
  favoritedIds: Set<string>;
  isSignedIn: boolean;
  // Unfiltered count, for the "42 calculators" line under the title.
  totalCount: number;
  // Search + Browse/List toggle, placed on top of the list pane.
  toolbar: ReactNode;
  // Set when the List view is on: the sortable table replaces the list
  // and preview panes, still filtered by the chosen category.
  renderList?: (calculators: CalculatorSummary[]) => ReactNode;
}) {
  const t = useTranslations("clinicalTools");

  // "Option B" of design/clinical-tools-layout-options.html — a
  // full-bleed workspace under the navbar whose panes fill the rest of
  // the window and scroll on their own. The navbar's height varies by
  // locale and viewport, so it's measured (same ResizeObserver-on-the-
  // header approach SidebarFrame and CalculatorRunner use).
  const [headerHeight, setHeaderHeight] = useState(0);
  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;
    const update = () => setHeaderHeight(header.getBoundingClientRect().height);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const countFor = (selection: Selection) =>
    selection === "all"
      ? calculators.length
      : selection === "favourites"
        ? calculators.filter((c) => favoritedIds.has(c.id)).length
        : calculators.filter((c) => c.categorySlug === selection).length;

  const firstNonEmpty = categories.find((c) => countFor(c.slug) > 0)?.slug ?? "all";
  const [chosenCategory, setChosenCategory] = useState<Selection | null>(null);
  // A search that empties the chosen category falls back to the first
  // category that still has matches, rather than showing an empty pane.
  const category: Selection =
    chosenCategory && countFor(chosenCategory) > 0 ? chosenCategory : firstNonEmpty;

  const visible = useMemo(
    () =>
      category === "all"
        ? calculators
        : category === "favourites"
          ? calculators.filter((c) => favoritedIds.has(c.id))
          : calculators.filter((c) => c.categorySlug === category),
    [calculators, category, favoritedIds]
  );

  const [chosenId, setChosenId] = useState<string | null>(null);
  const selected = visible.find((c) => c.id === chosenId) ?? visible[0];

  const listRef = useRef<HTMLDivElement>(null);
  function onListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const index = visible.findIndex((c) => c.id === selected?.id);
    const next = visible[Math.max(0, Math.min(visible.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)))];
    if (!next) return;
    setChosenId(next.id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-id="${next.id}"]`)?.focus();
  }

  const categoryName = (selection: Selection) =>
    selection === "all"
      ? t("allCalculators")
      : selection === "favourites"
        ? t("favouritesHeading")
        : (categories.find((c) => c.slug === selection)?.name ?? "");

  const showFavourites = isSignedIn && favoritedIds.size > 0;
  const options: Selection[] = ["all", ...(showFavourites ? ["favourites"] : []), ...categories.map((c) => c.slug)];

  // The active category's highlight is one absolutely-placed element
  // that slides between rows (like the library tree's glider) instead of
  // each row painting its own. Until it's placed (first paint, or below
  // lg where this pane is hidden) the active row keeps its own fill.
  const navRef = useRef<HTMLElement>(null);
  const gliderRef = useRef<HTMLDivElement>(null);
  const [glideOn, setGlideOn] = useState(false);
  const glidePlaced = useRef(false);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const glider = gliderRef.current;
    if (!nav || !glider) return;
    const row = nav.querySelector<HTMLElement>(`[data-option="${category}"]`);
    if (!row || row.offsetParent !== nav) return;
    if (!glidePlaced.current) glider.style.transition = "none";
    glider.style.top = `${row.offsetTop}px`;
    glider.style.left = `${row.offsetLeft}px`;
    glider.style.width = `${row.offsetWidth}px`;
    glider.style.height = `${row.offsetHeight}px`;
    glider.style.opacity = "1";
    if (!glidePlaced.current) {
      void glider.offsetHeight;
      glider.style.transition = "";
      glidePlaced.current = true;
      setGlideOn(true);
    }
  }, [category, headerHeight, options.length]);

  function chooseCategory(selection: Selection) {
    setChosenCategory(selection);
    setChosenId(null);
  }

  const listHeader = (
    <div
      data-category={category !== "all" && category !== "favourites" ? category : undefined}
      className="flex items-center gap-2.5 border-b border-border px-4 py-3"
    >
      {category !== "all" && category !== "favourites" && (
        <span className="size-2 shrink-0 rounded-full" style={{ background: "var(--c)" }} aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 font-ui text-[15px] font-black text-navy">{categoryName(category)}</span>
      <span className="font-ui text-xs font-semibold text-secondary tabular-nums">{visible.length}</span>
    </div>
  );

  return (
    <div
      className="grid w-full grid-cols-1 bg-surface lg:grid-cols-[270px_minmax(0,1fr)]"
      style={{ minHeight: headerHeight ? `calc(100vh - ${headerHeight}px)` : undefined }}
    >
      {/* Below lg: title + category dropdown on top; from lg the left pane takes over. */}
      <div className="flex flex-col gap-3 border-b border-border bg-surface-sunken px-5 py-4 lg:hidden">
        <div className="">
            <h1 className="font-heading text-[23px] leading-tight font-black tracking-[-0.3px] text-navy">{t("pageTitle")}</h1>
            <p className="mt-0.5 font-ui text-[12.5px] text-secondary">{t("calculatorCount", { count: totalCount })}</p>
          </div>
        <label className="flex items-center gap-2.5">
          <span className="font-ui text-[11px] font-black tracking-[0.8px] text-secondary uppercase">
            {t("categoriesGroup")}
          </span>
          <select
            value={category}
            onChange={(e) => chooseCategory(e.target.value)}
            className="min-w-0 flex-1 rounded-[10px] border border-border bg-surface-raised px-3 py-2 font-ui text-sm font-bold text-navy outline-none focus:border-accent"
          >
            {options.map((option) => (
              <option key={option} value={option} disabled={countFor(option) === 0}>
                {categoryName(option)} ({countFor(option)})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Pane 1 — title + categories */}
      <nav
        ref={navRef}
        aria-label={t("categoriesGroup")}
        className="sticky hidden flex-col gap-0.5 self-start overflow-y-auto border-r border-border bg-surface-sunken px-2 py-5 lg:flex"
        style={{ top: headerHeight, height: headerHeight ? `calc(100vh - ${headerHeight}px)` : undefined }}
      >
        <div className="px-3 pb-4">
            <h1 className="font-heading text-[23px] leading-tight font-black tracking-[-0.3px] text-navy">{t("pageTitle")}</h1>
            <p className="mt-0.5 font-ui text-[12.5px] text-secondary">{t("calculatorCount", { count: totalCount })}</p>
          </div>
        <span className="px-2.5 pt-1 pb-2 font-ui text-[10.5px] font-black tracking-[1px] text-secondary uppercase">
          {t("categoriesGroup")}
        </span>
        <div
          ref={gliderRef}
          className="ct-glider"
          data-category={category !== "all" && category !== "favourites" ? category : undefined}
          style={{ opacity: 0 }}
          aria-hidden="true"
        />
          {options.map((option) => {
            const count = countFor(option);
            const isActive = option === category;
            const isRealCategory = option !== "all" && option !== "favourites";
            return (
              <button
                key={option}
                type="button"
                data-option={option}
                data-category={isRealCategory ? option : undefined}
                onClick={() => chooseCategory(option)}
                disabled={count === 0}
                aria-pressed={isActive}
                className={`relative z-[1] flex items-center gap-2.5 rounded-[9px] border-l-[3px] py-2 pr-2.5 pl-2 text-left font-ui text-[13px] font-bold transition-[color,background-color,transform] duration-base motion-safe:active:scale-[0.985] disabled:opacity-40 ${
                  isActive ? "border-transparent text-navy" : "border-transparent text-primary hover:bg-surface"
                }`}
                style={isActive && !glideOn ? { background: isRealCategory ? "var(--tint)" : "var(--color-surface)", borderColor: isRealCategory ? "var(--c)" : "var(--color-accent)" } : undefined}
              >
                {isRealCategory ? (
                  <span className="size-2 shrink-0 rounded-full" style={{ background: "var(--c)" }} aria-hidden="true" />
                ) : option === "favourites" ? (
                  <Star className="size-3 shrink-0" fill="currentColor" aria-hidden="true" />
                ) : null}
                <span className="min-w-0 flex-1 leading-tight">{categoryName(option)}</span>
                <span className="font-ui text-[11.5px] font-semibold text-secondary tabular-nums">{count}</span>
              </button>
            );
          })}
      </nav>

      {renderList ? (
        <div className="flex min-w-0 flex-col gap-4 p-4 lg:p-6">
          {toolbar}
          <div key={category} className="ct-rise">
            {renderList(visible)}
          </div>
        </div>
      ) : (
        <div
          className="grid min-w-0 grid-cols-1 md:grid-cols-[minmax(300px,410px)_minmax(0,1fr)] lg:sticky lg:self-start"
          style={{ top: headerHeight, height: headerHeight ? `calc(100vh - ${headerHeight}px)` : undefined }}
        >
          {/* Pane 2 — search, then the category's calculators */}
          <div className="flex min-h-0 min-w-0 flex-col border-border md:border-r">
            <div className="border-b border-border p-3.5">{toolbar}</div>
            {listHeader}
            {/* Keyed on the category so switching re-runs the row stagger; typing in search doesn't. */}
            <div key={category} ref={listRef} onKeyDown={onListKeyDown} className="min-h-0 flex-1 overflow-y-auto">
              {visible.length === 0 && (
                <p className="px-4 py-6 font-ui text-sm text-secondary">{t("noResults")}</p>
              )}
              {visible.map((calculator, index) => {
                const isSelected = calculator.id === selected?.id;
                const rowBody = (
                  <>
                    {calculator.abbreviation && (
                      <span
                        className="shrink-0 rounded-[6px] px-2 py-0.5 font-ui text-[10.5px] font-black tracking-[0.4px]"
                        style={{ background: "var(--tint)", color: "var(--c)" }}
                      >
                        {calculator.abbreviation}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 font-ui text-[13.5px] leading-snug font-bold text-navy">
                      {calculator.name}
                      {calculator.population && (
                        <span className="mt-0.5 block truncate text-[11.5px] font-normal text-secondary">
                          {calculator.population}
                        </span>
                      )}
                    </span>
                    {!calculator.isPublic && !isSignedIn && (
                      <Lock className="size-3 shrink-0 text-secondary" aria-label={t("membersOnly")} />
                    )}
                    {calculator.estimatedMinutesMax && (
                      <span className="shrink-0 font-ui text-[11px] font-semibold text-secondary tabular-nums">
                        ~{calculator.estimatedMinutesMin ?? calculator.estimatedMinutesMax}
                        {calculator.estimatedMinutesMin && calculator.estimatedMinutesMin !== calculator.estimatedMinutesMax
                          ? `–${calculator.estimatedMinutesMax}`
                          : ""}
                        ′
                      </span>
                    )}
                  </>
                );
                const rowClass = "flex w-full items-center gap-2.5 border-b border-l-[3px] border-b-border/60 px-3.5 py-3 text-left transition-[background-color,border-color] duration-base";
                return (
                  <div key={calculator.id} data-category={calculator.categorySlug} className="ct-slide" style={{ "--i": index } as CSSProperties}>
                    {/* md+: select into the preview pane */}
                    <button
                      type="button"
                      data-id={calculator.id}
                      onClick={() => setChosenId(calculator.id)}
                      aria-pressed={isSelected}
                      className={`${rowClass} hidden md:flex ${isSelected ? "" : "border-l-transparent hover:bg-surface-sunken"}`}
                      style={isSelected ? { background: "var(--tint)", borderLeftColor: "var(--c)" } : undefined}
                    >
                      {rowBody}
                    </button>
                    {/* below md there's no preview pane — go straight to the calculator */}
                    <Link href={`/clinical-tools/${calculator.slug}`} className={`${rowClass} border-l-transparent md:hidden`}>
                      {rowBody}
                    </Link>
                  </div>
                );
              })}
              </div>
          </div>

          {/* Pane 3 — preview */}
          <div className="hidden min-h-0 overflow-y-auto md:block">
            {selected && (
              <PreviewPane
                key={selected.id}
                calculator={selected}
                preview={previews[selected.id]}
                siblings={calculators.filter((c) => c.categorySlug === selected.categorySlug && c.id !== selected.id)}
                isFavorited={favoritedIds.has(selected.id)}
                isSignedIn={isSignedIn}
                onSelect={(id) => {
                  const sibling = calculators.find((c) => c.id === id);
                  if (sibling && category !== "all" && sibling.categorySlug !== category) chooseCategory(sibling.categorySlug);
                  setChosenId(id);
                }}
              />
            )}
            </div>
        </div>
      )}
    </div>
  );
}

function PreviewPane({
  calculator,
  preview,
  siblings,
  isFavorited,
  isSignedIn,
  onSelect,
}: {
  calculator: CalculatorSummary;
  preview: CalculatorPreview | undefined;
  siblings: CalculatorSummary[];
  isFavorited: boolean;
  isSignedIn: boolean;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations("clinicalTools");
  const isLocked = !calculator.isPublic && !isSignedIn;
  const time =
    calculator.estimatedMinutesMin && calculator.estimatedMinutesMax
      ? calculator.estimatedMinutesMin === calculator.estimatedMinutesMax
        ? t("estimatedMinutes", { minutes: calculator.estimatedMinutesMin })
        : t("estimatedMinutesRange", { min: calculator.estimatedMinutesMin, max: calculator.estimatedMinutesMax })
      : null;

  const facts: [string, string][] = [
    [t("previewItems"), calculator.itemCount > 0 ? String(calculator.itemCount) : t("fullExam")],
    ...(time ? [[t("previewTime"), time.replace(/^~/, "")] as [string, string]] : []),
    ...(preview && preview.scoreMax > preview.scoreMin
      ? [[t("previewScore"), `${preview.scoreMin}–${preview.scoreMax}`] as [string, string]]
      : []),
  ];

  return (
    <article data-category={calculator.categorySlug} className="flex flex-col gap-5 p-6 lg:p-7">
      <div className="ct-rise flex items-start justify-between gap-3" style={{ "--i": 0 } as CSSProperties}>
        {calculator.abbreviation ? (
          <span
            className="rounded-[7px] px-2.5 py-1 font-ui text-[11px] font-black tracking-[0.6px] text-white"
            style={{ background: "var(--c)" }}
          >
            {calculator.abbreviation}
          </span>
        ) : (
          <span />
        )}
        {isSignedIn && !isLocked && <CalculatorFavoriteStar calculatorId={calculator.id} isFavorited={isFavorited} />}
      </div>

      <div className="ct-rise -mt-2 flex flex-col gap-2" style={{ "--i": 1 } as CSSProperties}>
        <h2 className="font-heading text-[26px] leading-tight font-black tracking-[-0.4px] text-balance text-navy">
          {calculator.name}
        </h2>
        <p className="max-w-[62ch] font-ui text-[14px] leading-relaxed text-secondary">{calculator.description}</p>
      </div>

      <dl className="ct-rise grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2.5" style={{ "--i": 2 } as CSSProperties}>
        {facts.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-surface-sunken px-3.5 py-2.5">
            <dt className="font-ui text-[10.5px] font-black tracking-[0.8px] text-secondary uppercase">{label}</dt>
            <dd className="mt-0.5 font-ui text-[15px] font-black text-navy tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {preview && (preview.bands.length > 0 || preview.resultNote) && (
        <section className="ct-rise flex flex-col gap-2" style={{ "--i": 3 } as CSSProperties}>
          <h3 className="font-ui text-[10.5px] font-black tracking-[1px] text-secondary uppercase">
            {t("interpretationHeading")}
          </h3>
          {preview.bands.length > 0 ? (
            <>
              <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
                {preview.bands.map((band, bandIndex) => (
                  <div
                    key={`${band.min}-${band.max}-${band.label}`}
                    style={{ flexGrow: Math.max(band.max - band.min + 1, 3), "--i": bandIndex } as CSSProperties}
                    className={`ct-grow ${SEVERITY_FILL_CLASS[band.severity ?? ""] ?? DEFAULT_SEVERITY_FILL_CLASS}`}
                  />
                ))}
              </div>
              <ul className="mt-1 grid gap-x-5 gap-y-1 sm:grid-cols-2">
                {preview.bands.map((band) => {
                  const range = band.min === band.max ? String(band.min) : `${band.min}–${band.max}`;
                  return (
                  <li key={`${band.min}-${band.max}-${band.label}`} className="flex items-baseline gap-2 font-ui text-[13px]">
                    <span
                      className={`size-2 shrink-0 translate-y-[-1px] rounded-full ${
                        SEVERITY_FILL_CLASS[band.severity ?? ""] ?? DEFAULT_SEVERITY_FILL_CLASS
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-bold text-primary tabular-nums">{range}</span>
                    {/* Grade-style scales (Tardieu, MAS) label each band with its own number. */}
                    {band.label.trim() !== range && <span className="text-secondary">{band.label}</span>}
                  </li>
                  );
                })}
              </ul>
            </>
          ) : (
            preview.resultNote && (
              <>
                <div
                  className="h-2.5 rounded-full"
                  style={{
                    background: `linear-gradient(to right, ${(preview.descendingGood ? [...GRADIENT_STOPS].reverse() : GRADIENT_STOPS).join(", ")})`,
                  }}
                />
                <div className="flex justify-between font-ui text-[12px] text-secondary">
                  <span>{preview.resultNote.lowLabel}</span>
                  <span>{preview.resultNote.highLabel}</span>
                </div>
              </>
            )
          )}
        </section>
      )}

      {calculator.population && (
        <section className="ct-rise flex flex-col gap-1" style={{ "--i": 4 } as CSSProperties}>
          <h3 className="font-ui text-[10.5px] font-black tracking-[1px] text-secondary uppercase">{t("previewPopulation")}</h3>
          <p className="font-ui text-[14px] text-primary">{calculator.population}</p>
        </section>
      )}

      {siblings.length > 0 && (
        <section className="ct-rise flex flex-col gap-2" style={{ "--i": 5 } as CSSProperties}>
          <h3 className="font-ui text-[10.5px] font-black tracking-[1px] text-secondary uppercase">
            {t("alsoInCategory", { category: calculator.categoryName })}
          </h3>
          <div className="flex flex-wrap gap-2">
            {siblings.slice(0, 6).map((sibling) => (
              <button
                key={sibling.id}
                type="button"
                onClick={() => onSelect(sibling.id)}
                className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 font-ui text-[12.5px] font-bold text-navy transition-[background-color,transform] duration-base hover:bg-surface-sunken motion-safe:hover:-translate-y-px"
              >
                {sibling.abbreviation && (
                  <span className="font-black" style={{ color: "var(--c)" }}>
                    {sibling.abbreviation}
                  </span>
                )}
                <span className="max-w-[220px] truncate">{sibling.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="ct-rise flex flex-wrap items-center gap-3 pt-1" style={{ "--i": 6 } as CSSProperties}>
        <Link
          href={`/clinical-tools/${calculator.slug}`}
          className="group inline-flex items-center gap-2 rounded-[11px] bg-navy-fill px-5 py-3 font-ui text-sm font-black text-white transition-opacity duration-base hover:opacity-90"
        >
          {t("openCalculator")}
          <ArrowRight className="size-4 transition-transform duration-base group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        {isLocked && (
          <span className="flex items-center gap-1.5 font-ui text-[12.5px] text-secondary">
            <Lock className="size-3.5" aria-hidden="true" />
            {t("membersOnlyBody")}
          </span>
        )}
      </div>
    </article>
  );
}
