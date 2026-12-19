import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { COURSES_ENABLED } from "@/lib/features";

// Courses is hidden from readers for now (src/lib/features.ts). Editors
// and admins still reach it, since lectures are built and edited from here.
export default async function CoursesLayout({ children }: { children: ReactNode }) {
  if (!COURSES_ENABLED) {
    const session = await auth();
    const canReview = session?.user.role === "editor" || session?.user.role === "admin";
    if (!canReview) notFound();
  }
  return children;
}
