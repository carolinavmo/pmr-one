import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { STUDY_PLANNER_ENABLED } from "@/lib/features";

// Study Planner is hidden for now (src/lib/features.ts): every planner
// page answers "not found" until the switch is turned back on.
export default function StudyPlannerLayout({ children }: { children: ReactNode }) {
  if (!STUDY_PLANNER_ENABLED) notFound();
  return children;
}
