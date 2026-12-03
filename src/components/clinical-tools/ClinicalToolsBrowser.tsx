"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import type { CalculatorCategory, CalculatorPreview, CalculatorSummary } from "@/lib/clinical-tools";
import { ClinicalToolsPanes } from "@/components/clinical-tools/ClinicalToolsPanes";
import { CalculatorListView } from "@/components/clinical-tools/CalculatorListView";

// Cards vs. List — per-browser UI chrome, same localStorage-backed
// useSyncExternalStore shape as the sidebar's own toggles
// (ClinicalToolsSidebar.tsx), "remembers the choice" (Pass 4) without
// a DB round-trip.
const VIEW_STORAGE_KEY = "pmr-atlas:clinical-tools-view";
let viewListeners: (() => void)[] = [];
function subscribeView(onChange: () => void) {
  viewListeners.push(onChange);
  return () => {
    viewListeners = viewListeners.filter((l) => l !== onChange);
  };
}
function getViewSnapshot(): "cards" | "list" {
  return localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "cards";
}
function getViewServerSnapshot(): "cards" | "list" {
  return "cards";
}
function setView(value: "cards" | "list") {
  localStorage.setItem(VIEW_STORAGE_KEY, value);
  for (const l of viewListeners) l();
}

// Server-fetched data handed down as props (same "page.tsx fetches,
// one client component owns the interactive part" split
// StudyPlannerBoard already uses) — the calculator list is small
// enough that filtering happens entirely client-side against the
// already-fetched array, no separate search API route.
export function ClinicalToolsBrowser({
  categories,
  calculators,
  previews,
  favoritedIds,
  isSignedIn,
}: {
  categories: CalculatorCategory[];
  calculators: CalculatorSummary[];
  previews: Record<string, CalculatorPreview>;
  favoritedIds: Set<string>;
  isSignedIn: boolean;
}) {
  const t = useTranslations("clinicalTools");
  const [query, setQuery] = useState("");
  const view = useSyncExternalStore(subscribeView, getViewSnapshot, getViewServerSnapshot);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return calculators;
    return calculators.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.abbreviation?.toLowerCase().includes(q) ?? false) ||
        c.description.toLowerCase().includes(q)
    );
  }, [calculators, query]);


  const toolbar = (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          className="w-full rounded-[10px] border border-border bg-surface-raised py-2 pr-3 pl-9 font-ui text-sm text-primary outline-none focus:border-accent"
        />
      </div>
      <div className="flex shrink-0 rounded-[10px] border border-border bg-surface-raised p-[3px]">
          <button
            type="button"
            onClick={() => setView("cards")}
            aria-pressed={view === "cards"}
            className={`rounded-[8px] px-3 py-1.5 font-ui text-[12.5px] font-extrabold transition-colors duration-base ${
              view === "cards" ? "bg-surface text-navy shadow-[0_1px_3px_rgba(20,40,74,0.1)]" : "text-secondary"
            }`}
          >
            {t("browseView")}
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            aria-pressed={view === "list"}
            className={`rounded-[8px] px-3 py-1.5 font-ui text-[12.5px] font-extrabold transition-colors duration-base ${
              view === "list" ? "bg-surface text-navy shadow-[0_1px_3px_rgba(20,40,74,0.1)]" : "text-secondary"
            }`}
          >
            {t("listView")}
          </button>
      </div>
    </div>
  );

  return (
    <ClinicalToolsPanes
      categories={categories}
      calculators={filtered}
      previews={previews}
      favoritedIds={favoritedIds}
      isSignedIn={isSignedIn}
      totalCount={calculators.length}
      toolbar={toolbar}
      renderList={
        view === "list"
          ? (visible) =>
              visible.length === 0 ? (
                <p className="font-ui text-sm text-secondary">{t("noResults")}</p>
              ) : (
                <CalculatorListView calculators={visible} favoritedIds={favoritedIds} isSignedIn={isSignedIn} />
              )
          : undefined
      }
    />
  );
}
