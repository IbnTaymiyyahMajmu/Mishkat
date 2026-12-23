import type { Metadata } from "next";
import { Suspense } from "react";
import { TafsirPage } from "@/components/tafsir/TafsirPage";

export const metadata: Metadata = {
  title: "Tafsir",
  description:
    "One ayah of the Qur'an and everything held on it: what the scholars said, in Arabic and in English; what each of its words means; and its occasion, reports, rulings and connections.",
};

/**
 * One page for everything on an ayah, reached as `/tafsir/?v=2:255`: its tafsir,
 * its words (`&in=words&word=7`) and what goes deeper (`&in=deep`). See
 * `lib/tafsirHref.ts` for the rest of what the address can say.
 *
 * The ayah is a query rather than a path segment because the site is exported as static files, and a route parameter
 * would mean prerendering 6,236 pages to serve one of them.
 *
 * `useSearchParams` suspends on a statically rendered page, so the boundary is
 * required rather than decorative: without it the export fails.
 */
export default function Tafsir() {
  return (
    <Suspense fallback={null}>
      <TafsirPage />
    </Suspense>
  );
}
