"use client";

import { useEffect, useState } from "react";
import { loadPageFont } from "@/lib/quran/pages";
import { INDOPAK_FAMILY, loadIndoPakFont, printOf, type PrintId } from "@/lib/quran/prints";

/**
 * Al-Fātiḥah 1:2 as each print draws it, so a reader choosing one sees the
 * hand they know rather than reads a name.
 *
 * The Complex's prints draw a word with a glyph of the page's own font, and
 * these are the glyphs of the first page: the 1421 print's in its second
 * drawing (v2), the 1405 print's in its first (v1). The IndoPak prints are
 * text, in the spelling of the subcontinent.
 */
const SAMPLE: Record<"v2" | "v1" | "indopak", string> = {
  v2: [0xfc46, 0xfc47, 0xfc48, 0xfc49, 0xfc4a].map((c) => String.fromCharCode(c)).join(" "),
  v1: [0xfb56, 0xfb57, 0xfb58, 0xfb59, 0xfb5a].map((c) => String.fromCharCode(c)).join(" "),
  // Without the ayah's number: the face has no ring to set it in.
  indopak: "اَلۡحَمۡدُ لِلّٰهِ رَبِّ الۡعٰلَمِيۡنَۙ",
};
/** What a screen reader is given, and what is drawn while a font is on its way. */
const PLAIN = "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ";

export function PrintSample({ print, className }: { print: PrintId; className?: string }) {
  const drawing = printOf(print).drawing;
  const [family, setFamily] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const loading = drawing === "indopak" ? loadIndoPakFont() : loadPageFont(1, false, print);
    loading.then(
      (f) => alive && setFamily(f),
      () => alive && setFamily(null),
    );
    return () => {
      alive = false;
    };
  }, [drawing, print]);

  const drawn = family && (drawing !== "indopak" || family === INDOPAK_FAMILY);
  return (
    <span
      className={className}
      lang="ar"
      dir="rtl"
      aria-label={PLAIN}
      style={drawn ? { fontFamily: `"${family}"` } : undefined}
      data-drawn={drawn ? "" : undefined}
    >
      <span aria-hidden="true">{drawn ? SAMPLE[drawing] : PLAIN}</span>
    </span>
  );
}
