import type { Metadata } from "next";
import { Suspense } from "react";
import { Forward } from "@/components/Forward";

export const metadata: Metadata = {
  title: "Study an ayah",
  description: "One ayah of the Qur'an through its sciences, on the tafsir page.",
  robots: { index: false },
};

/**
 * `/ayah/?v=2:255&w=7`, as the study of an ayah used to be addressed. It is two
 * rooms of the tafsir page now, and this sends the reader to the right one.
 *
 * `useSearchParams` suspends on a statically rendered page, so the boundary is
 * required rather than decorative: without it the export fails.
 */
export default function AyahStudyPage() {
  return (
    <Suspense fallback={null}>
      <Forward from="ayah" />
    </Suspense>
  );
}
