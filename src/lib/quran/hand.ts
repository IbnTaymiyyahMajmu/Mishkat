"use client";

import { useEffect, useState } from "react";
import { fetchHandPage } from "./api";
import { loadIndoPakFont, INDOPAK_FAMILY } from "./prints";

/**
 * The words of a surah in another hand's spelling, laid over the text the
 * reader already has.
 *
 * The reader's words come in the Uthmānī spelling, with their meanings,
 * transliterations and timings — a large answer, and one that is not asked for
 * again to change how the Arabic is spelled. A reader of the IndoPak hand is
 * given the same words in the IndoPak spelling, a page of fifty ayat at a
 * time, each laid on as it arrives, exactly as the colours of tajweed are
 * (`useSurahTajweed`). The words are the corpus's: the same words at the same
 * positions, spelled as the muṣḥafs of the subcontinent and South Africa spell
 * them. Until they arrive the Uthmānī text is shown, so nothing is ever
 * missing.
 */

/** For each ayah, each word's IndoPak spelling by its position (from 1). */
export type SurahHand = Map<string, string[]>;

export function useSurahIndoPak(surah: number, on: boolean): SurahHand | null {
  const [held, setHeld] = useState<{ surah: number; map: SurahHand } | null>(null);

  useEffect(() => {
    if (!on) return;
    let alive = true;
    (async () => {
      let map: SurahHand = new Map();
      for (let page = 1, total = 1; page <= total; page++) {
        const next = await fetchHandPage(surah, page, "text_indopak");
        if (!alive) return;
        total = next.totalPages;
        map = new Map(map);
        for (const v of next.verses) {
          const words: string[] = [];
          for (const w of v.words) if (w.char_type_name === "word") words[w.position] = w.text ?? "";
          map.set(v.verse_key, words);
        }
        setHeld({ surah, map });
      }
    })().catch(() => {
      /* the Uthmānī text stays; nothing the reader needs is missing */
    });
    return () => {
      alive = false;
    };
  }, [surah, on]);

  return on && held?.surah === surah ? held.map : null;
}

/**
 * Whether the IndoPak face has arrived. Text in the IndoPak spelling is not
 * shown in any other face: its waqf marks are drawn from the face's own
 * private letters, and another face would leave gaps where they stand.
 */
export function useIndoPakFace(on: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    loadIndoPakFont().then(
      () => alive && setReady(true),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [on]);
  return on && ready;
}

export { INDOPAK_FAMILY };
