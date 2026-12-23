"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Leaves } from "@/components/ulum/Chapter";
import { tafsirHref } from "@/lib/tafsirHref";
import { useLocale } from "@/lib/i18n";
import { CITES, FILED, TRACED, isAsked, sunnahUrl, type AyahRange, type Collection, type Grade, type Hadith, type Nearness } from "@/lib/sunnah/data";
import { SAHIHAYN, collectionName, gradeWords, graderKey, orderedGrades } from "@/lib/sunnah/names";
import { isArabic } from "@/lib/sunnah/words";
import { BroughtOn } from "./BroughtOn";
import styles from "./Sunnah.module.css";

/**
 * One hadith, as sunnah.com gives it: where it stands, how it is graded and by
 * whom, its Arabic and its English. Long text turns on leaves, as the books
 * on the ayah study do, rather than running down the page.
 *
 * Every grading is shown under its grader's name, in the colour of what it
 * says — sound, weak, or both at once for a number that holds several routes
 * — and none is chosen over another: where al-Albānī and Darussalam differ,
 * the reader sees both, as the site shows any two views. al-Albānī's comes
 * first, as the standard the rest of the site goes by. One of his taken from
 * the open corpus rather than from sunnah.com is underlined, with why, as the
 * introductions mark a grading not seen in his own book.
 */

const OPEN = String.fromCharCode(0xfd3f);
const CLOSE = String.fromCharCode(0xfd3e);
const QURAN = new RegExp(`(${OPEN}[^${OPEN}${CLOSE}]*${CLOSE}?|^[^${OPEN}${CLOSE}]*${CLOSE})`, "g");

const ayahKey = ([s, a, b]: AyahRange) => (a === b ? `${s}:${a}` : `${s}:${a}-${b}`);

/** The words of a stretch of text, the reader's own lit. */
function Lit({ text, asked }: { text: string; asked?: Set<string> }) {
  if (!asked?.size) return <>{text}</>;
  return (
    <>
      {text.split(/(\s+)/).map((w, i) =>
        i % 2 === 0 && w && isAsked(w, asked) ? (
          <mark key={i} className={styles.lit}>
            {w}
          </mark>
        ) : (
          w
        ),
      )}
    </>
  );
}

/**
 * The Arabic, with the Qurʾān it quotes set as the tafsir sets it and linked to
 * its ayah. A quotation is known by its own words, so a leaf that cuts one in
 * two still sets both halves, and only the whole one carries the link.
 */
function Arabic({ line, refs, asked }: { line: string; refs: Map<string, AyahRange>; asked?: Set<string> }) {
  return (
    <p className={styles.ar} dir="rtl" lang="ar">
      {line.split(QURAN).map((part, i) => {
        if (i % 2 === 0) return <Lit key={i} text={part} asked={asked} />;
        const ref = refs.get(part);
        return ref ? (
          <Link key={i} href={tafsirHref({ v: `${ref[0]}:${ref[1]}`, room: "deep" })} className={styles.q}>
            {part}
          </Link>
        ) : (
          <span key={i} className={styles.q}>
            {part}
          </span>
        );
      })}
    </p>
  );
}

export function GradeChip({ g, collection }: { g: Grade; collection: string }) {
  const { t, arabicScript } = useLocale();
  const by = graderKey(g, collection);
  const named = by ? t(by) : g[0];
  const fromCorpus = g[4] === "c";
  return (
    <span className={styles.grade} data-cls={g[3] || "none"} data-corpus={fromCorpus || undefined}>
      {named && <span className={styles.gradeBy}>{named}</span>}
      <span className={styles.gradeWhat} dir="auto">
        {gradeWords(g, arabicScript, t)}
      </span>
      {fromCorpus && (
        <span className={styles.doubt} tabIndex={0} aria-label={t("hadith.grade.corpus")} title={t("hadith.grade.corpus")}>
          ?
        </span>
      )}
    </span>
  );
}

const NEAR_LIGHTS: Record<Nearness, number> = { same: 3, close: 2, some: 1 };

interface Props {
  hadith: Hadith;
  collection?: Collection;
  /** The reader's words, lit where they stand in it. */
  asked?: Set<string>;
  nearness?: Nearness;
  /** How it bears on an ayah, on the ayah's page: FILED, CITES, TRACED. */
  how?: number;
  /** The ayah study shows the Arabic only to the scholar's depth. */
  arabic?: boolean;
  /** The ayah study gives al-Albānī's grading alone, beside the two Ṣaḥīḥs' own. */
  albaniOnly?: boolean;
  english?: boolean;
  /** Which tafsirs bring it, and on which ayat — not where it is shown as what a tafsir brings. */
  brought?: boolean;
  footer?: ReactNode;
}

export function HadithCard({ hadith: h, collection, asked, nearness, how = 0, arabic = true, albaniOnly = false, english = true, brought = false, footer }: Props) {
  const { t, arabicScript, locale } = useLocale();
  const name = collectionName(h.collection, arabicScript, collection);
  const book = collection?.books[h.book];
  const bookName = book ? (arabicScript ? book[1] || book[0] : book[0] || book[1]) : "";
  const chapter = arabicScript ? h.chapterAr || h.chapterEn : h.chapterEn || h.chapterAr;
  const grades = orderedGrades(albaniOnly ? h.grades.filter((g) => g[0] === "albani" || (g[0] === "" && SAHIHAYN.has(h.collection))) : h.grades);

  // Each ﴿quotation﴾ by its own words, to the ayah sunnah.com's editors gave it.
  const refs = useMemo(() => {
    const out = new Map<string, AyahRange>();
    const spans = h.ar.match(new RegExp(`${OPEN}[^${OPEN}${CLOSE}]*${CLOSE}`, "g")) ?? [];
    spans.forEach((s, i) => {
      const ref = h.quran[i];
      if (ref) out.set(s, ref);
    });
    return out;
  }, [h.ar, h.quran]);
  const arLines = useMemo(() => h.ar.split("\n").filter(Boolean), [h.ar]);
  const enLines = useMemo(() => h.en.split("\n").filter(Boolean), [h.en]);
  const showEnglish = english && enLines.length > 0 && locale !== "ar";

  return (
    <article className={styles.card} data-near={nearness}>
      <header className={styles.head}>
        <div className={styles.where}>
          {nearness && (
            <span className={styles.near} data-near={nearness} title={t(`hadith.near.${nearness}`)}>
              {[1, 2, 3].map((k) => (
                <span key={k} className={k <= NEAR_LIGHTS[nearness] ? styles.flameOn : styles.flame} aria-hidden />
              ))}
              <span className={styles.nearWords}>{t(`hadith.near.${nearness}`)}</span>
            </span>
          )}
          <span className={styles.collection}>
            {name} <bdi className={styles.number}>{h.number}</bdi>
          </span>
        </div>
        <a href={sunnahUrl(h)} target="_blank" rel="noopener noreferrer" className={styles.out}>
          sunnah.com <span aria-hidden>↗</span>
        </a>
      </header>

      {(bookName || chapter) && (
        <p className={styles.chapter} dir="auto">
          {[bookName, chapter].filter(Boolean).join(" · ")}
        </p>
      )}

      {(how > 0 || h.filed.length > 0) && (
        <div className={styles.hows}>
          {how & FILED ? <span className={styles.how}>{t("hadith.how.filed")}</span> : null}
          {how & CITES ? <span className={styles.how}>{t("hadith.how.cites")}</span> : null}
          {how & TRACED ? <span className={styles.how}>{t("hadith.how.traced")}</span> : null}
          {!how &&
            h.filed.map((r) => (
              <Link key={ayahKey(r)} href={tafsirHref({ v: `${r[0]}:${r[1]}`, room: "deep" })} className={styles.how}>
                {t("hadith.filedUnder", { key: ayahKey(r) })}
              </Link>
            ))}
        </div>
      )}

      <div className={styles.grades}>
        {grades.length ? (
          grades.map((g, i) => <GradeChip key={i} g={g} collection={h.collection} />)
        ) : (
          <span className={styles.grade} data-cls="none">
            <span className={styles.gradeWhat}>{t("hadith.grade.none")}</span>
          </span>
        )}
      </div>

      {arabic && arLines.length > 0 && <Leaves lines={arLines} render={(line, i) => <Arabic key={i} line={line} refs={refs} asked={arabicAsked(asked, true)} />} />}
      {showEnglish && (
        <Leaves
          lines={enLines}
          render={(line, i) => (
            <p key={i} className={styles.en} dir="ltr" lang="en">
              <Lit text={line} asked={arabicAsked(asked, false)} />
            </p>
          )}
        />
      )}
      {brought && <BroughtOn id={h.id} />}
      {footer}
    </article>
  );
}

/** The reader's words light only the side written in their script. */
function arabicAsked(asked: Set<string> | undefined, arabicSide: boolean): Set<string> | undefined {
  if (!asked?.size) return undefined;
  const askedArabic = isArabic(asked.values().next().value as string);
  return askedArabic === arabicSide ? asked : undefined;
}
