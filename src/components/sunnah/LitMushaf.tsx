"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SURAH_NAMES } from "@/lib/quran/surahNames";
import { fetchLit, type Lit } from "@/lib/sunnah/data";
import { useLocale } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import styles from "./LitMushaf.module.css";

/**
 * The lit muṣḥaf: where the Sunnah speaks of the Qurʾān, seen before anything
 * is asked.
 *
 * A reader who comes to the hadith of an ayah does not know which ayat have
 * any. Asking them to type "2:255" into a box and hope was asking them to know
 * the answer first. So here the whole Qurʾān is laid out as lamps — every ayah
 * one light, in its surah's row, burning brighter the more hadith bear on it —
 * and the places the Sunnah speaks of most can be seen from across the room:
 * al-Fātiḥah, the end of al-Baqarah, al-Ikhlāṣ. A row opens into its ayat by
 * number, and a light touched opens that ayah's hadith.
 *
 * Two measures light it. On "On the ayat", the hadith of the copy of
 * sunnah.com on the ayah — filed under it by a collector, quoting it, or
 * brought on it by Ibn Kathīr — with a mark on those the books of hadith
 * themselves file or quote. On "In the tafsirs", the reports the tafsirs held
 * here bring on it. Both are counted once, at build (scripts/build-sunnah-lit.mjs).
 */

export type Measure = "h" | "k";

/** Where each measure's light steps up: few, some, many, most. */
const STEPS: Record<Measure, number[]> = { h: [1, 3, 6, 13], k: [1, 10, 25, 60] };

export function level(n: number, measure: Measure): number {
  const steps = STEPS[measure];
  let at = 0;
  while (at < steps.length && n >= steps[at]) at++;
  return at;
}

let held: Lit | null = null;

/** The counts, read once for the whole visit. */
export function useLit(): Lit | null {
  const [lit, setLit] = useState<Lit | null>(held);
  useEffect(() => {
    if (lit) return;
    let alive = true;
    fetchLit()
      .then((l) => {
        held = l;
        if (alive) setLit(l);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lit]);
  return lit;
}

const keyOf = (raw: string): string | null => {
  const m = /^\s*(\d{1,3})\s*[:.\s]\s*(\d{1,3})\s*$/.exec(raw);
  if (!m) return null;
  const s = Number(m[1]);
  const a = Number(m[2]);
  return s >= 1 && s <= 114 && a >= 1 && a <= SURAH_NAMES[s - 1].ayat ? `${s}:${a}` : null;
};

/** A name as it is typed: no marks, no hyphens, no "al-". */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f'ʿʾ‘’`-]/g, "")
    .toLowerCase()
    .replace(/^(al|an|ar|as|at|ad|adh|az|ash)\s*/, "")
    .replace(/\s+/g, "");

export function LitMushaf({ measure, open: opened, onPick }: { measure: Measure; open: number | null; onPick: (key: string) => void }) {
  const { t, n } = useLocale();
  const names = useSurahNames();
  const lit = useLit();
  const [open, setOpen] = useState<number | null>(opened);
  const [query, setQuery] = useState("");
  const rowsRef = useRef<HTMLDivElement>(null);

  // A surah asked for in the address is opened and brought into view once the
  // lights are there to see it by.
  useEffect(() => {
    if (!lit || !opened) return;
    rowsRef.current?.querySelector(`[data-surah="${opened}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [lit, opened]);

  const counts = lit?.[measure];

  // The ayat most spoken of: on the ayat, by what the books of hadith
  // themselves file or quote; in the tafsirs, by the reports brought on them.
  const most = useMemo(() => {
    if (!lit) return [];
    const by = measure === "h" ? lit.f : lit.k;
    const all: [number, number, number][] = [];
    by.forEach((ayat, s) => ayat.forEach((c, a) => c && all.push([s + 1, a + 1, c])));
    return all.sort((x, y) => y[2] - x[2]).slice(0, 6);
  }, [lit, measure]);

  const asked = keyOf(query);
  const wanted = plain(query);
  const surahs = useMemo(
    () =>
      SURAH_NAMES.map((_, i) => i + 1).filter((s) => {
        if (!wanted || asked) return true;
        if (/^\d+$/.test(query.trim())) return String(s).startsWith(query.trim());
        const sn = SURAH_NAMES[s - 1];
        return [sn.english, sn.meaning, names.name(s)].some((x) => plain(x).includes(wanted)) || sn.arabic.includes(query.trim());
      }),
    [wanted, asked, query, names],
  );

  return (
    <div className={styles.lit}>
      <form
        className={styles.find}
        onSubmit={(e) => {
          e.preventDefault();
          if (asked) onPick(asked);
          else if (surahs.length === 1) setOpen(surahs[0]);
        }}
      >
        <label className="sr-only" htmlFor="lit-find">
          {t("hadith.map.find")}
        </label>
        <input
          id="lit-find"
          className={styles.findInput}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("hadith.map.findPlaceholder")}
          autoComplete="off"
          enterKeyHint="go"
        />
        {asked && (
          <button type="submit" className="btn btn-primary">
            {t("hadith.map.go", { key: asked })}
          </button>
        )}
      </form>

      {!query && most.length > 0 && (
        <section className={styles.most} aria-labelledby="lit-most">
          <h2 id="lit-most" className={styles.mostTitle}>
            {t(measure === "h" ? "hadith.map.most" : "hadith.map.mostTakhrij")}
          </h2>
          <p className={styles.mostWhy}>{t(measure === "h" ? "hadith.map.mostWhy" : "hadith.map.mostTakhrijWhy")}</p>
          <div className={styles.mostRow}>
            {most.map(([s, a, c]) => (
              <button key={`${s}:${a}`} type="button" className={styles.mostChip} onClick={() => onPick(`${s}:${a}`)}>
                <span className={styles.flame} aria-hidden="true" />
                <span className={styles.mostName}>{names.name(s)}</span>
                <span className={styles.mostKey}>
                  {s}:{a}
                </span>
                <span className={styles.mostCount}>{n(c)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={styles.key} aria-hidden="true">
        <span>{t("hadith.map.fewer")}</span>
        {[1, 2, 3, 4].map((l) => (
          <i key={l} className={styles.keyCell} data-l={l} />
        ))}
        <span>{t("hadith.map.more")}</span>
        {measure === "h" && (
          <span className={styles.keyFiled}>
            <i className={styles.keyCell} data-l={2} data-filed="" /> {t("hadith.map.filed")}
          </span>
        )}
      </div>

      <div className={styles.rows} ref={rowsRef}>
        {!counts
          ? Array.from({ length: 8 }, (_, i) => <div key={i} className={styles.ghost} />)
          : surahs.map((s) => {
              const ayat = counts[s - 1] ?? [];
              const on = ayat.filter(Boolean).length;
              const isOpen = open === s;
              return (
                <section key={s} className={styles.row} data-surah={s} data-open={isOpen || undefined}>
                  <button type="button" className={styles.rowHead} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s)}>
                    <span className={styles.num}>{n(s)}</span>
                    <span className={styles.name}>
                      <span className={names.arabic ? "surah-ar" : undefined}>{names.name(s)}</span>
                      {!names.arabic && (
                        <span className={styles.nameAr} lang="ar">
                          {SURAH_NAMES[s - 1].arabic}
                        </span>
                      )}
                    </span>
                    <span className={styles.tally}>{t("hadith.map.litOf", { lit: n(on), total: n(ayat.length) })}</span>
                    <Strip counts={ayat} measure={measure} />
                  </button>
                  {isOpen && (
                    <AyahField
                      surah={s}
                      counts={ayat}
                      filed={measure === "h" ? lit?.f[s - 1] : undefined}
                      measure={measure}
                      onPick={onPick}
                      numbered
                    />
                  )}
                </section>
              );
            })}
        {counts && !surahs.length && !asked && <p className={styles.nothing}>{t("hadith.map.nothing")}</p>}
      </div>
    </div>
  );
}

/** A surah's ayat as one thin band of light, read the way the surah is read. */
function Strip({ counts, measure }: { counts: number[]; measure: Measure }) {
  return (
    <svg className={styles.strip} viewBox={`0 0 ${counts.length} 1`} preserveAspectRatio="none" aria-hidden="true">
      {counts.map((c, i) => {
        const l = level(c, measure);
        return l ? <rect key={i} x={counts.length - i - 1} y={0} width={1} height={1} data-l={l} /> : null;
      })}
    </svg>
  );
}

/**
 * A surah's ayat as lamps, one to an ayah, in the order they are read; the
 * one being looked at ringed. Numbered where there is room to read numbers.
 */
export function AyahField({
  surah,
  counts,
  filed,
  measure,
  current,
  numbered = false,
  onPick,
}: {
  surah: number;
  counts: number[];
  filed?: number[];
  measure: Measure;
  current?: number;
  numbered?: boolean;
  onPick: (key: string) => void;
}) {
  const { t, n } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!current) return;
    const box = ref.current;
    const cell = box?.querySelector<HTMLElement>(`[data-a="${current}"]`);
    // Kept in view within the field itself, without moving the page.
    if (!cell || !box || box.scrollHeight <= box.clientHeight) return;
    const at = cell.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = at - box.clientHeight / 2 + cell.offsetHeight / 2;
  }, [current, counts.length]);
  return (
    <div ref={ref} className={styles.field} data-numbered={numbered || undefined} dir="rtl">
      {counts.map((c, i) => {
        const a = i + 1;
        const key = `${surah}:${a}`;
        const label = c
          ? t(measure === "h" ? "hadith.map.cellHadith" : "hadith.map.cellReports", { key, count: c })
          : t("hadith.map.cellNone", { key });
        return (
          <button
            key={a}
            type="button"
            className={styles.cell}
            data-a={a}
            data-l={level(c, measure)}
            data-filed={filed?.[i] ? "" : undefined}
            aria-current={current === a || undefined}
            aria-label={label}
            title={label}
            onClick={() => onPick(key)}
          >
            {numbered ? n(a) : null}
          </button>
        );
      })}
    </div>
  );
}
