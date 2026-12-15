"use client";

import { useEffect, useState } from "react";
import { fetchAyahHadith, fetchHadith, fetchSunnahIndex, type Hadith, type SunnahIndex } from "./data";

export interface AyahHadith {
  hadith: Hadith;
  /** FILED, CITES, TRACED, added together. */
  how: number;
}

interface Held {
  key: string;
  entries: AyahHadith[];
  index: SunnahIndex | null;
}

/**
 * The hadith the copy of sunnah.com sets on one ayah — filed under it by the
 * collector, quoting it, or brought on it by Ibn Kathīr — in the order the
 * generator ranks them: the two Ṣaḥīḥs first, then the Sunan. Null until
 * they have been read; asked for only once `enabled`.
 */
export function useAyahHadith(surah: number, ayah: number, enabled = true): Held | null {
  const key = `${surah}:${ayah}`;
  const [held, setHeld] = useState<Held | null>(null);
  useEffect(() => {
    if (!enabled || !surah || !ayah) return;
    let alive = true;
    (async () => {
      const [index, map] = await Promise.all([fetchSunnahIndex(), fetchAyahHadith(surah)]);
      const list = map.ayat[ayah - 1] ?? [];
      const byId = await fetchHadith(list.map(([id]) => id));
      const entries = list.flatMap(([id, how]) => {
        const hadith = byId.get(id);
        return hadith ? [{ hadith, how }] : [];
      });
      if (alive) setHeld({ key, entries, index });
    })().catch(() => alive && setHeld({ key, entries: [], index: null }));
    return () => {
      alive = false;
    };
  }, [key, surah, ayah, enabled]);
  return held?.key === key ? held : null;
}
