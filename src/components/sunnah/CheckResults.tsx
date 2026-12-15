"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/lib/i18n";
import { checkText, fetchSunnahIndex, type Found, type SunnahIndex } from "@/lib/sunnah/data";
import { wordsOf } from "@/lib/sunnah/words";
import { HadithCard } from "./HadithCard";
import styles from "./Sunnah.module.css";

/** Fewer words than this could be in a thousand hadith. */
export const FEWEST_WORDS = 4;

/** The mosque lamp, glowing while the books are searched. */
export function Looking({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.looking} role="status">
      <span className={styles.lamp} aria-hidden>
        <span className={styles.glow} />
        <svg width="22" height="30" viewBox="0 0 22 30" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 1v5" />
          <path d="M6.5 6h9" />
          <path d="M4.5 11h13l-2.2 8.2a4.4 4.4 0 0 1-4.3 3.3 4.4 4.4 0 0 1-4.3-3.3z" />
          <path d="M8.5 11c0-2.3 1.1-5 2.5-5s2.5 2.7 2.5 5" />
          <path d="M11 22.5V26M8.5 28h5" />
        </svg>
      </span>
      <span>{children}</span>
    </div>
  );
}

type State =
  | { status: "short" }
  | { status: "looking" }
  | { status: "done"; found: Found[] }
  | { status: "failed"; why: string };

/**
 * What the copy of sunnah.com holds of a text the reader brought, nearest first.
 * Nothing found is said plainly to be no grading at all: many books of hadith
 * are not held here, and a report missing from these may be sound or weak.
 */
export function CheckResults({ text }: { text: string }) {
  const { t, n } = useLocale();
  const [index, setIndex] = useState<SunnahIndex | null>(null);
  const [state, setState] = useState<State>({ status: "looking" });
  const enough = wordsOf(text).length >= FEWEST_WORDS;

  useEffect(() => {
    let alive = true;
    fetchSunnahIndex()
      .then((i) => alive && setIndex(i))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!enough) return;
    let alive = true;
    // Set before the search, which may answer from what is already held.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "looking" });
    checkText(text)
      .then(({ found }) => alive && setState({ status: "done", found }))
      .catch((error: unknown) => alive && setState({ status: "failed", why: String((error as Error)?.message ?? error) }));
    return () => {
      alive = false;
    };
  }, [text, enough]);

  if (!enough) return <p className={styles.hint}>{t("hadith.tooShort")}</p>;
  if (state.status === "looking" || state.status === "short")
    return <Looking>{index ? t("hadith.looking", { count: n(index.count) }) : t("hadith.lookingSoon")}</Looking>;
  if (state.status === "failed") return <p className={styles.hint}>{t("hadith.failed", { why: state.why })}</p>;

  const collection = (key: string) => index?.collections.find((c) => c.key === key);
  if (!state.found.length) {
    return (
      <div className={styles.none}>
        <h3>{t("hadith.none.title")}</h3>
        <p>{t("hadith.none.body")}</p>
      </div>
    );
  }
  return (
    <>
      <p className={styles.summary}>{t("hadith.found", { count: state.found.length })}</p>
      <div className={styles.results}>
        {state.found.map((f) => (
          <HadithCard key={f.hadith.id} hadith={f.hadith} collection={collection(f.hadith.collection)} asked={f.words} nearness={f.nearness} brought />
        ))}
      </div>
      <p className={styles.note}>{t("hadith.found.note")}</p>
    </>
  );
}
