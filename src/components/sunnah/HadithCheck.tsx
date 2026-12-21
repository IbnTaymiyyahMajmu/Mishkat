"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useClosedByBack } from "@/lib/back";
import { useLocale } from "@/lib/i18n";
import { isArabic, wordsOf } from "@/lib/sunnah/words";
import { CheckResults, FEWEST_WORDS } from "./CheckResults";
import styles from "./Sunnah.module.css";

/**
 * Holding a hadith to the light, wherever one is read.
 *
 * The books on this site are full of hadith — a tafsir brings one with its
 * chain to explain a word, the ayah study's chapters quote them, the
 * introductions tell them — and a reader meeting one may want to know where it
 * stands and how it is graded. So wherever a page has marked its text as
 * holding hadith (`data-hadith-check`), selecting a stretch of it brings a
 * small lamp beside the selection; the lamp opens a sheet with what the site's
 * copy of sunnah.com holds of it. Nothing leaves the reader's device to find
 * it.
 *
 * The lamp keeps out of the way: it comes only for a selection of a few words
 * or more, inside such a page, and never in a field being typed into.
 */

const MOST_LETTERS = 6000;

interface Chip {
  x: number;
  y: number;
  text: string;
}

function selected(): Chip | null {
  const sel = typeof window === "undefined" ? null : window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const el = node instanceof Element ? node : node.parentElement;
  if (!el?.closest("[data-hadith-check]") || el.closest("input, textarea, [contenteditable]")) return null;
  const text = sel.toString().replace(/\s+/g, " ").trim().slice(0, MOST_LETTERS);
  if (wordsOf(text).length < FEWEST_WORDS) return null;
  const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
  if (!rects.length) return null;
  const last = rects[rects.length - 1];
  const first = rects[0];
  const across = rects.reduce((box, r) => ({ left: Math.min(box.left, r.left), right: Math.max(box.right, r.right) }), { left: Infinity, right: -Infinity });
  const x = Math.min(Math.max((across.left + across.right) / 2, 110), window.innerWidth - 110);
  // Below the selection, where a phone's own menu for it is not; above, if
  // there is no room below.
  const below = last.bottom + 12;
  const y = below + 48 < window.innerHeight ? below : Math.max(first.top - 54, 8);
  return { x, y, text };
}

export function HadithCheck() {
  const { t, arrows } = useLocale();
  const [chip, setChip] = useState<Chip | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // While the lamp is being pressed, the selection it was lit for may be
  // cleared under it — a phone does, and so can a desktop — and it must not
  // go out before the press is done: the words it asks about are its own.
  const pressing = useRef(false);

  useEffect(() => {
    const look = () => {
      if (pressing.current) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setChip(selected()), 220);
    };
    const away = () => setChip(null);
    const up = () => {
      if (!pressing.current) return;
      pressing.current = false;
      look();
    };
    document.addEventListener("selectionchange", look);
    window.addEventListener("scroll", away, { capture: true, passive: true });
    window.addEventListener("resize", away);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("selectionchange", look);
      window.removeEventListener("scroll", away, { capture: true });
      window.removeEventListener("resize", away);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const close = useCallback(() => setAsked(null), []);
  useClosedByBack(asked !== null, close);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asked === null) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asked, close]);

  return (
    <>
      {chip && asked === null && (
        <button
          type="button"
          className={styles.chip}
          style={{ left: chip.x, top: chip.y }}
          // Keeps the selection on a desktop, where pressing elsewhere would clear it first.
          onPointerDown={(e) => {
            e.preventDefault();
            pressing.current = true;
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            pressing.current = false;
            setAsked(chip.text);
            setChip(null);
            window.getSelection()?.removeAllRanges();
          }}
        >
          <svg width="14" height="19" viewBox="0 0 22 30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M11 1v5M6.5 6h9" />
            <path d="M4.5 11h13l-2.2 8.2a4.4 4.4 0 0 1-4.3 3.3 4.4 4.4 0 0 1-4.3-3.3z" />
            <path d="M11 22.5V26M8.5 28h5" />
          </svg>
          {t("hadith.chip")}
        </button>
      )}
      {asked !== null && (
        <>
          <div className={styles.scrim} onClick={close} aria-hidden />
          <section className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="hadith-sheet-title">
            <header className={styles.sheetHead}>
              <div>
                <div className="kicker kicker-sm">{t("hadith.sheet.kicker")}</div>
                <h2 id="hadith-sheet-title" className={styles.sheetTitle}>
                  {t("hadith.sheet.title")}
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
              <blockquote className={styles.asked} lang={isArabic(asked) ? "ar" : undefined} dir="auto">
                {asked}
              </blockquote>
              <CheckResults text={asked} />
              <footer className={styles.sheetFoot}>
                <span>{t("hadith.sheet.credit")}</span>
                <Link href="/hadith/?view=check" onClick={close}>
                  {t("hadith.sheet.page")} {arrows.next}
                </Link>
              </footer>
            </div>
          </section>
        </>
      )}
    </>
  );
}
