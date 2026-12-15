"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useClosedByBack } from "@/lib/back";
import { useLocale } from "@/lib/i18n";
import type { Para } from "@/lib/quran/types";
import { fetchSunnahIndex, type Collection, type Hadith } from "@/lib/sunnah/data";
import { collectionName } from "@/lib/sunnah/names";
import {
  BOTH_SIGLUM,
  NAMED_NOT_HELD,
  SIGLA,
  siglaOf,
  usePassageTakhrij,
  verdictOf,
  type Mark,
} from "@/lib/sunnah/takhrij";
import type { TakhrijMarks } from "@/components/tafsir/TafsirText";
import { HadithCard } from "./HadithCard";
import styles from "./Takhrij.module.css";

/**
 * The takhrīj of a tafsir passage: after each hadith the commentator brings,
 * the letters a scholar of hadith would write for where it stands — خ for
 * al-Bukhārī, م for Muslim, ق for the two together, د ت ن هـ for the Sunan —
 * each in the colour of how it stands there: gold in the two Ṣaḥīḥs, and
 * elsewhere as al-Albānī grades it. Pressing them opens the hadith found,
 * with every grading under its grader's name, and what the author and his
 * editor say of where it is, each in their own voice.
 *
 * A report only near in wording is marked as near, never as found; one not
 * found is marked with an empty ring and called what it is, not found in what
 * the site holds — which says nothing of its grade.
 */

const NOTE = /\[\[[\s\S]*?\]\]/g;

/** The report as the commentator gives it, to set at the head of the sheet. */
function reportText(paras: Para[], mark: Mark): string {
  const text = paras[mark[0]]?.text ?? "";
  // A mark is set where the report ends; it began in the same paragraph, at
  // the words that open it, which the build keeps as the start.
  return text.slice(mark[1], mark[2]).replace(NOTE, "").replace(/\s+/g, " ").trim();
}

/** The letters after one report. */
function Letters({ mark, hadith }: { mark: Mark; hadith: Map<number, Hadith> }) {
  const found = mark[4].map((id) => hadith.get(id)).filter((h): h is Hadith => !!h);
  if (mark[3] === "x" || !found.length) return <span className={styles.ring} aria-hidden />;
  if (mark[3] === "n")
    return (
      <>
        <span className={styles.approx} aria-hidden>
          ≈
        </span>
        <span className={styles.letter} data-light="plain">
          {SIGLA[found[0].collection] ?? found[0].collection}
        </span>
      </>
    );
  return (
    <>
      {siglaOf(found).map((s) => (
        <span key={s.collections.join()} className={styles.letter} data-light={s.light}>
          {s.siglum}
        </span>
      ))}
    </>
  );
}

interface Opened {
  mark: Mark;
  text: string;
}

/**
 * Everything a tafsir reading needs for its takhrīj: how many reports it has,
 * the marks to set in the text where the reader has them shown, and the sheet
 * one of them opens.
 */
export function useTakhrij({ workId, verseKey, from, paras, shown }: { workId: string; verseKey: string; from: number | null; paras: Para[]; shown: boolean }) {
  const { t, arabicScript, locale } = useLocale();
  const surah = Number(verseKey.split(":")[0]);
  const held = usePassageTakhrij(workId, surah, from, true);
  const [opened, setOpened] = useState<Opened | null>(null);

  const label = useCallback(
    (mark: Mark) => {
      const where = new Intl.ListFormat(locale, { type: "conjunction" }).format(
        [...new Set(mark[4].map((id) => held?.hadith.get(id)?.collection).filter((c): c is string => !!c))].map((c) => collectionName(c, arabicScript)),
      );
      if (mark[3] === "f" && where) return t("takhrij.mark.found", { where });
      if (mark[3] === "n" && where) return t("takhrij.mark.near", { where });
      return t("takhrij.mark.none");
    },
    [held, arabicScript, locale, t],
  );

  const marks: TakhrijMarks | undefined =
    held && shown
      ? {
          marks: held.marks,
          render: (mark) => (
            <button
              type="button"
              className={styles.mark}
              data-st={mark[3]}
              dir="rtl"
              lang="ar"
              aria-label={label(mark)}
              title={label(mark)}
              onClick={() => setOpened({ mark, text: reportText(paras, mark) })}
            >
              <Letters mark={mark} hadith={held.hadith} />
            </button>
          ),
        }
      : undefined;

  const sheet = opened && held ? <TakhrijSheet opened={opened} hadith={held.hadith} verseKey={verseKey} close={() => setOpened(null)} /> : null;

  return { count: held?.marks.length ?? 0, found: held?.marks.filter((m) => m[3] === "f").length ?? 0, marks, sheet };
}

// ── the sheet ───────────────────────────────────────────────────────────────

/** What the author, or his editor, says of where the report is, and what the copy makes of it. */
function Voice({ who, codes, found }: { who: string; codes: string; found: string[] }) {
  const { t, arabicScript } = useLocale();
  const verdict = verdictOf(codes, found);
  if (!verdict) return null;
  const notHeld = (c: string) => (arabicScript ? NAMED_NOT_HELD[c][1] : NAMED_NOT_HELD[c][0]);
  return (
    <div className={styles.voice}>
      <span className={styles.voiceWho}>{who}</span>
      <span className={styles.named}>
        {verdict.there.map((c) => (
          <span key={c} className={styles.namedBook} data-is="there">
            {collectionName(c, arabicScript)}
            <span className={styles.namedState}>{t("takhrij.there")}</span>
          </span>
        ))}
        {verdict.missing.map((c) => (
          <span key={c} className={styles.namedBook} data-is="missing">
            {collectionName(c, arabicScript)}
            <span className={styles.namedState}>{t(c === "ahmad" ? "takhrij.partHeld" : "takhrij.notThere")}</span>
          </span>
        ))}
        {verdict.notHeld.map((c) => (
          <span key={c} className={styles.namedBook} data-is="unheld">
            {notHeld(c)}
            <span className={styles.namedState}>{t("takhrij.notHeld")}</span>
          </span>
        ))}
      </span>
    </div>
  );
}

function TakhrijSheet({ opened, hadith, verseKey, close }: { opened: Opened; hadith: Map<number, Hadith>; verseKey: string; close: () => void }) {
  const { t, arrows, arabicScript } = useLocale();
  const { mark, text } = opened;
  const [collections, setCollections] = useState<Map<string, Collection>>(new Map());
  useEffect(() => {
    fetchSunnahIndex()
      .then((index) => setCollections(new Map(index.collections.map((c) => [c.key, c]))))
      .catch(() => {});
  }, []);

  useClosedByBack(true, close);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const found = mark[4].map((id) => hadith.get(id)).filter((h): h is Hadith => !!h);
  const st = mark[3] === "x" || !found.length ? "x" : mark[3];
  const foundKeys = st === "f" ? found.map((h) => h.collection) : [];
  const author = mark[5];
  const editor = mark[6];

  const body: ReactNode = (
    <>
      <div className={styles.scrim} onClick={close} aria-hidden />
      <section className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="takhrij-title">
        <header className={styles.sheetHead}>
          <div>
            <div className="kicker kicker-sm">{t("takhrij.kicker")}</div>
            <h2 id="takhrij-title" className={styles.sheetTitle}>
              {t(st === "f" ? "takhrij.title.found" : st === "n" ? "takhrij.title.near" : "takhrij.title.none")}
            </h2>
          </div>
          <button ref={closeRef} type="button" className="btn btn-icon" onClick={close} aria-label={t("panel.close")}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </header>
        <div className={styles.sheetBody}>
          {text && (
            <blockquote className={styles.report} lang="ar" dir="rtl">
              {text}
            </blockquote>
          )}

          {st === "f" && (
            <div className={styles.lettersLine} lang="ar" dir="rtl">
              <Letters mark={mark} hadith={hadith} />
            </div>
          )}

          {(author || editor) && (
            <div className={styles.voices}>
              <Voice who={t("takhrij.author")} codes={author} found={foundKeys} />
              <Voice who={t("takhrij.editor")} codes={editor} found={foundKeys} />
            </div>
          )}

          <p className={styles.note} data-st={st}>
            {t(st === "f" ? "takhrij.note.found" : st === "n" ? "takhrij.note.near" : "takhrij.note.none")}
          </p>

          {st !== "x" && (
            <div className={styles.cards}>
              {(st === "n" ? found.slice(0, 1) : found).map((h) => (
                <HadithCard key={h.id} hadith={h} collection={collections.get(h.collection)} nearness={st === "n" ? "some" : undefined} />
              ))}
            </div>
          )}

          <details className={styles.key}>
            <summary>{t("takhrij.key.title")}</summary>
            <dl className={styles.keyList}>
              {(["bukhari", "muslim", "", "abudawud", "tirmidhi", "nasai", "ibnmajah", "ahmad", "adab"] as const).map((c) => (
                <div key={c || "both"} className={styles.keyRow}>
                  <dt lang="ar">{c ? SIGLA[c] : BOTH_SIGLUM}</dt>
                  <dd>{c ? collectionName(c, arabicScript) : t("takhrij.key.both")}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.keyLights}>
              <span className={styles.letter} data-light="sahih">
                {t("takhrij.key.sahih")}
              </span>
              <span className={styles.letter} data-light="sound">
                {t("takhrij.key.sound")}
              </span>
              <span className={styles.letter} data-light="weak">
                {t("takhrij.key.weak")}
              </span>
              <span className={styles.letter} data-light="plain">
                {t("takhrij.key.plain")}
              </span>
            </p>
          </details>

          <footer className={styles.sheetFoot}>
            <span>{t("takhrij.credit")}</span>
            <Link href={`/hadith/?v=${verseKey}&view=takhrij`} onClick={close}>
              {t("takhrij.onAyah", { ayah: verseKey })} {arrows.next}
            </Link>
          </footer>
        </div>
      </section>
    </>
  );
  // Set on the page itself, out of whatever panel the tafsir is read in.
  return createPortal(body, document.body);
}
