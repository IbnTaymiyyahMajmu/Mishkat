"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import type { Verse } from "@/lib/quran/types";
import { translationName } from "@/lib/quran/translations";
import { plainText } from "@/lib/text";
import { useLocale } from "@/lib/i18n";
import type { Room } from "@/lib/tafsirHref";
import { Light } from "./light/Light";
import styles from "./AyahStage.module.css";

/**
 * The ayah, at the head of everything said about it.
 *
 * Every word of it can be touched. That is the way into the study of a word —
 * a reader wondering what one means is already looking at it, and should not
 * have to go and find a page for words. Over a word the pointer shows what it
 * means; a press takes it up.
 *
 * A long ayah — the Throne Verse, the ayah of debt — set out in full would put
 * what is said about it a screen and a half away on a phone, so it opens folded
 * to its first lines, and unfolds. Folded, it still keeps the word in hand in
 * sight.
 */

const ARABIC = "٠١٢٣٤٥٦٧٨٩";
const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => ARABIC[+d]);

/** Past this many letters the ayah opens folded. */
const LONG = 170;

/** How large the ayah is set: a short one has the room to be read from across it. */
const sizeOf = (letters: number) => (letters < 70 ? "short" : letters < LONG ? "middling" : "long");

export function AyahStage({
  verseKey,
  surahName,
  verse,
  translationId,
  room,
  sel,
  onPick,
  children,
}: {
  verseKey: string;
  surahName: string;
  /** Undefined while it is fetched, null where it could not be reached. */
  verse: Verse | null | undefined;
  translationId: number;
  /** The room the reader is in, which is what the lamp's pattern follows. */
  room: Room;
  /** The word in hand, from 1; 0 where the reader is not among the words. */
  sel: number;
  onPick: (i: number) => void;
  /** The doors to the rooms, which stand at its foot. */
  children: ReactNode;
}) {
  const { t, n: num } = useLocale();
  const [surah, ayah] = verseKey.split(":").map(Number);
  const text = verse?.text_uthmani ?? "";
  const words = useMemo(() => (verse?.words ?? []).filter((w) => w.char_type_name === "word"), [verse]);
  const translation = verse?.translations?.[0];

  const long = text.length > LONG;
  const [unfolded, setUnfolded] = useState("");
  const folded = long && unfolded !== verseKey;

  // ── moving among the words ────────────────────────────────────────────────
  const box = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState({ key: "", i: 1 });
  const tabStop = focus.key === verseKey ? focus.i : sel || 1;

  // However a word came to be focused, by the keys, by Tab or by pressing it,
  // the keys go on from there.
  const wordOf = (e: FocusEvent | KeyboardEvent) => Number((e.target as HTMLElement).closest<HTMLElement>("[data-w]")?.dataset.w) || 0;
  const onFocus = (e: FocusEvent) => {
    const i = wordOf(e);
    if (i) setFocus({ key: verseKey, i });
  };
  const onKey = (e: KeyboardEvent) => {
    // ← reads on: the ayah runs right to left, so the next word is to the left.
    const step = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const to = Math.max(1, Math.min(words.length, (wordOf(e) || tabStop) + step));
    box.current?.querySelector<HTMLElement>(`[data-w="${to}"]`)?.focus();
  };

  // ── what the word under the pointer means ─────────────────────────────────
  const [hint, setHint] = useState<{ key: string; i: number; x: number; y: number } | null>(null);
  const show = (i: number, el: HTMLElement) => {
    const outer = box.current?.parentElement;
    if (!outer) return;
    const a = outer.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    // Kept within the ayah's own width, so that the first and last words of a
    // line do not send it off the edge of the screen.
    const half = Math.min(130, a.width / 2);
    const x = Math.max(half, Math.min(a.width - half, b.left + b.width / 2 - a.left));
    setHint({ key: verseKey, i, x, y: b.bottom - a.top - b.height * 0.12 });
  };
  const hinted = hint?.key === verseKey ? words[hint.i - 1] : undefined;

  // The word in hand is kept in the lines a folded ayah shows, with a light
  // under it that goes from word to word rather than out in one and on in the next.
  const under = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const lay = () => {
      const word = sel ? el.querySelector<HTMLElement>(`[data-w="${sel}"]`) : null;
      const lit = under.current;
      if (lit) {
        lit.toggleAttribute("data-on", !!word);
        if (word) {
          lit.style.width = `${word.offsetWidth}px`;
          lit.style.height = `${word.offsetHeight}px`;
          lit.style.transform = `translate(${word.offsetLeft}px, ${word.offsetTop}px)`;
        }
      }
      return word;
    };
    const word = lay();
    el.scrollTop = word && folded ? Math.max(0, word.offsetTop - 4) : 0;
    const watch = new ResizeObserver(lay);
    watch.observe(el);
    return () => watch.disconnect();
  }, [sel, folded, verse]);

  // The ayah's place is held while the next one comes, so that nothing under
  // it jumps up the page and back down again.
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = inner.current;
    if (el && verse) el.style.minHeight = "";
    return () => {
      if (el && verse) el.style.minHeight = `${el.offsetHeight}px`;
    };
  }, [verse]);

  return (
    <header className={styles.stage}>
      <Light room={room} verseKey={verseKey} laid={`${verse ? verseKey : ""}|${sel}|${folded}|${translationId}`} />
      <div className={styles.inner}>
        {/* Said for whoever cannot see the bar just above it, which says the same. */}
        <h1 className="sr-only">
          {surahName} {num(surah)}:{num(ayah)}
        </h1>

        <div ref={inner} className={styles.held}>
          {verse === undefined && <p className={styles.pending}>…</p>}
          {verse === null && <p className={styles.pending}>{t("tafsir.ayahUnreached")}</p>}
          {verse && (
            <div key={verseKey} className={styles.verse} data-quiet data-size={sizeOf(text.length)}>
              <div className={styles.arabicBox} onPointerLeave={() => setHint(null)}>
                <div className={`${styles.arabic} ${folded ? styles.folded : ""}`} dir="rtl" lang="ar" ref={box} onFocus={onFocus} onKeyDown={onKey}>
                  <span className={styles.wordLight} ref={under} aria-hidden />
                  {words.length
                    ? words.map((w, k) => {
                        const i = k + 1;
                        return (
                          <span key={i}>
                            <button
                              type="button"
                              data-w={i}
                              className={`${styles.word} ${i === sel ? styles.wordOn : ""}`}
                              style={{ animationDelay: `${Math.round(k * Math.min(45, 900 / words.length))}ms` }}
                              tabIndex={i === tabStop ? 0 : -1}
                              aria-pressed={i === sel}
                              onClick={() => {
                                setHint(null);
                                onPick(i);
                              }}
                              onPointerEnter={(e) => e.pointerType === "mouse" && show(i, e.currentTarget)}
                              onFocus={(e) => {
                                setFocus({ key: verseKey, i });
                                if (e.currentTarget.matches(":focus-visible")) show(i, e.currentTarget);
                              }}
                              onBlur={() => setHint(null)}
                            >
                              {w.text_uthmani || w.text}
                            </button>{" "}
                          </span>
                        );
                      })
                    : text}
                  <span className={styles.end} aria-hidden>
                    {arabicNumber(ayah)}
                  </span>
                </div>
                {hinted && hint && (
                  <div className={styles.hint} style={{ transform: `translate(${hint.x}px, ${hint.y}px)` }} role="status">
                    <span className={styles.hintIn}>
                      <span className={styles.hintEn} dir="auto">
                        {hinted.translation?.text}
                      </span>
                      <span className={styles.hintTr}>{hinted.transliteration?.text}</span>
                    </span>
                  </div>
                )}
              </div>

              {translation?.text && (
                <p className={`${styles.meaning} ${folded ? styles.meaningFolded : ""}`} dir="auto">
                  {plainText(translation.text)}
                </p>
              )}
              <div className={styles.under}>
                {translation?.text && (
                  <span>{t("common.translationOf", { name: translation.resource_name ?? translationName(translationId) })}</span>
                )}
                {long && (
                  <button className={styles.unfold} onClick={() => setUnfolded(folded ? verseKey : "")} aria-expanded={!folded}>
                    {folded ? t("tafsir.unfold") : t("tafsir.fold")}
                  </button>
                )}
              </div>
              {words.length > 0 && !sel && <p className={styles.tap}>{t("hall.tapWord")}</p>}
            </div>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}
