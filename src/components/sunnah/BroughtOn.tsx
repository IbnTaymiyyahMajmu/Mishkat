"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/lib/i18n";
import { tafsirWork } from "@/lib/quran/tafsir";
import { fetchBroughtOn, fetchTakhrijIndex, type Brought } from "@/lib/sunnah/takhrij";
import { useTafsirSay } from "@/components/tafsir/useTafsirSay";
import styles from "./Takhrij.module.css";

/**
 * From a hadith back to the tafsirs: which commentators held here bring it,
 * and on which ayat — the other way round from the takhrīj, which goes from
 * the tafsir to the hadith. Folded to a line until asked for.
 */
export function BroughtOn({ id }: { id: number }) {
  const { t } = useLocale();
  const say = useTafsirSay();
  const [read, setRead] = useState<{ id: number; list: Brought[]; works: string[] } | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([fetchBroughtOn(id), fetchTakhrijIndex()])
      .then(([list, index]) => alive && setRead({ id, list, works: index?.works ?? [] }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);

  if (!read || read.id !== id || !read.list.length) return null;

  // By ayah, in the order of the muṣḥaf, each with the works that bring it there.
  const ayat = new Map<string, { s: number; from: number; to: number; works: number[] }>();
  for (const [wi, s, from, to] of read.list) {
    const key = `${s}:${from}`;
    if (!ayat.has(key)) ayat.set(key, { s, from, to, works: [] });
    const a = ayat.get(key)!;
    a.to = Math.max(a.to, to);
    if (!a.works.includes(wi)) a.works.push(wi);
  }
  const works = new Set(read.list.map((b) => b[0])).size;
  const name = (wi: number) => {
    const work = tafsirWork(`app:${read.works[wi]}`);
    return work ? say.short(work) : read.works[wi];
  };

  return (
    <div className={styles.brought}>
      <button type="button" className={styles.broughtToggle} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{t("takhrij.brought", { count: works })}</span>
        <span className={styles.broughtAyat}>{t("takhrij.broughtAyat", { count: ayat.size })}</span>
      </button>
      {open && (
        <ul className={styles.broughtList}>
          {[...ayat.values()].map((a) => (
            <li key={`${a.s}:${a.from}`}>
              <Link href={`/hadith/?v=${a.s}:${a.from}&view=takhrij`} className={styles.broughtKey}>
                {a.to > a.from ? `${a.s}:${a.from}–${a.to}` : `${a.s}:${a.from}`}
              </Link>
              <span className={styles.broughtWorks}>
                {a.works.map((wi) => (
                  <Link key={wi} href={`/tafsir/?v=${a.s}:${a.from}&w=app:${read.works[wi]}`} className={styles.bringer}>
                    {name(wi)}
                  </Link>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
