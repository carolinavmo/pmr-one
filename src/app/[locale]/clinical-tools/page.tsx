import { getLocale } from "next-intl/server";
import { auth } from "@/auth";
import { getCalculatorCategories, getAllCalculators, getCalculatorPreviews } from "@/lib/clinical-tools";
import { getFavoritedCalculatorIds } from "@/lib/workspace";
import { ClinicalToolsBrowser } from "@/components/clinical-tools/ClinicalToolsBrowser";

// The browse/search part is public (a reference tool, not personal
// data, unlike the session-gated Study Planner) — only favoriting
// itself needs a session, so this still doesn't gate the whole page
// the way Study Planner does.
export default async function ClinicalToolsPage() {
  const locale = await getLocale();
  const session = await auth();
  const [categories, calculators, previews, favoritedIds] = await Promise.all([
    getCalculatorCategories(),
    getAllCalculators(locale),
    getCalculatorPreviews(locale),
    session ? getFavoritedCalculatorIds(session.user.id) : Promise.resolve(new Set<string>()),
  ]);

  return (
    // Full-bleed: the title and panes fill the space under the navbar
    // (ClinicalToolsPanes draws its own title in the left pane).
    <main className="flex w-full flex-col">
      <ClinicalToolsBrowser
        categories={categories}
        calculators={calculators}
        favoritedIds={favoritedIds}
        previews={previews}
        isSignedIn={Boolean(session)}
      />
    </main>
  );
}
