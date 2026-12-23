"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { fromAyahPage, fromWordPage } from "@/lib/tafsirHref";

/**
 * The study of an ayah and the study of a word had pages of their own before
 * they became rooms of the tafsir page. Their addresses were linked to, shared
 * and kept, so they still open: on the same ayah, the same word, and the same
 * section, in the room that has it now. The site is exported as static files,
 * with no server to send a redirect, so the page does it itself.
 */
export function Forward({ from }: { from: "ayah" | "word" }) {
  const router = useRouter();
  const params = useSearchParams();
  useEffect(() => {
    router.replace(from === "ayah" ? fromAyahPage(params) : fromWordPage(params, window.location.hash));
  }, [router, params, from]);
  return <div className="page-shell" aria-busy="true" />;
}
