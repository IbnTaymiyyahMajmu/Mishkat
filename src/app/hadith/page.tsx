import type { Metadata } from "next";
import { Suspense } from "react";
import { HadithPage } from "@/components/sunnah/HadithPage";

export const metadata: Metadata = {
  title: "Check a hadith",
  description:
    "Where a hadith stands and how it is graded, by whom: some forty-five thousand from sunnah.com's collections, and the hadith the collectors filed under each ayah of the Qur'an or that quote it.",
};

/**
 * The hadith, as a page: `/hadith/` to check one, `/hadith/?v=2:255` for those
 * on an ayah. The ayah is a query for the reason the study page gives, and the
 * boundary is there because reading one suspends.
 */
export default function Hadith() {
  return (
    <Suspense fallback={null}>
      <HadithPage />
    </Suspense>
  );
}
