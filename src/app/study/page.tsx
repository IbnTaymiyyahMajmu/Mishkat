import type { Metadata } from "next";
import { Suspense } from "react";
import { Forward } from "@/components/Forward";

export const metadata: Metadata = {
  title: "Study a word",
  description: "One word of the Qur'an in full, on the tafsir page.",
  robots: { index: false },
};

/**
 * `/study/?w=1:2:3&work=4#occurrences`, as the study of a word used to be
 * addressed. It is a room of the tafsir page now, and this sends the reader to
 * the same word there, with the same lexicon or section open.
 *
 * `useSearchParams` suspends on a statically rendered page, so the boundary is
 * required rather than decorative: without it the export fails.
 */
export default function StudyPage() {
  return (
    <Suspense fallback={null}>
      <Forward from="word" />
    </Suspense>
  );
}
