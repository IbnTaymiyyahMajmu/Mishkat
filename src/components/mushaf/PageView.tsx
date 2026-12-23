"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { colourPagesDrawn, loadPage, loadPageFont, pageOf, placeOf, type MushafPage, type PageLine } from "@/lib/quran/pages";
import { ayatOfLeaf, leafAt, leafKey, nextAt, prevAt, segmentsOf, type Leaf, type LeafAt } from "@/lib/quran/leaves";
import { ayahIndex } from "@/lib/store/reading";
import { useHere } from "@/lib/store/place";
import { useLit } from "@/components/sunnah/LitMushaf";
import { loadLayout, printOf, usePrintLayout, type PrintId } from "@/lib/quran/prints";
import type { Family } from "@/lib/quran/tajweed";
import { TajweedLegend } from "@/components/tajweed/TajweedLegend";
import { paletteFor, useTajweedPalette } from "./useTajweedPalette";
import { SURAH_NAMES } from "@/lib/quran/surahNames";
import { noteRead } from "@/lib/store/reading";
import { useSettings } from "@/lib/store/settings";
import { arabicNumber, isValidVerseKey } from "@/lib/text";
import { useSwipe } from "@/lib/useSwipe";
import { useLocale } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { PageIndex } from "./PageIndex";
import styles from "./PageView.module.css";

/**
 * The muṣḥaf, a page at a time: `/mushaf/?p=42`, or `/mushaf/?v=2:255` for the
 * page an ayah is on.
 *
 * One page of the muṣḥaf on the screen, in the print the reader chose (the
 * Madīnah prints or the IndoPak, `lib/quran/prints.ts`), its lines as they
 * are printed and every word on the line it is printed on. It is set in the
 * page's own font (see `lib/quran/pages.ts`) at whatever size makes the
 * longest line exactly as wide as the page, and the other lines are spread to
 * that width, as the printer's are.
 *
 * A page is turned the way the book is: the next page is to the left, so it
 * is brought in by a stroke to the right, by the arrow on the left, and by
 * the left arrow key. Pressing the line at the head of the page opens the
 * index — by surah, by juzʾ and the quarters of its two ḥizbs, or by the
 * number of the page.
 *
 * Unless the reader asks for the pages as printed (Settings, `pagesBy`), what
 * is turned is a *leaf*: the printed lines regathered so that every surah
 * begins on a leaf of its own and a short one is never broken over two
 * (`lib/quran/leaves.ts`). `?p=599&s=100` is the leaf al-ʿĀdiyāt opens on.
 *
 * Of the reader's settings it takes the light, and tajweed: with tajweed on,
 * the page is the Complex's tajweed muṣḥaf — the same page, its letters in
 * the colours of their rules, given this site's colours so there is one key
 * to learn (`useTajweedPalette`). The size is the page's, and there is no
 * translation: this is the view for a reader who wants the page they know.
 */

const noSubscription = () => () => {};
const BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";
/** …and as the IndoPak prints spell it. */
const BASMALA_INDOPAK = "بِسۡمِ اللّٰهِ الرَّحۡمٰنِ الرَّحِيۡمِ";
/**
 * The basmala in the muṣḥaf's own hand. Each page's font numbers its words
 * from the same place, and the first four words of the first page are the
 * basmala — so, set in the first page's font, these four are it, drawn by the
 * hand that drew the rest of the page.
 */
const BASMALA_DRAWN = [0xfc41, 0xfc42, 0xfc43, 0xfc44].map((code) => String.fromCharCode(code));

function wholeIn(raw: string | null, lo: number, hi: number): number {
  const n = Number(raw);
  return raw !== null && Number.isInteger(n) && n >= lo && n <= hi ? n : 0;
}

/** The pages asked for, by print and number, for as long as the visit lasts. */
const pageCache = new Map<string, MushafPage>();

/**
 * The printed pages the view needs, each asked for once. Gives what has come,
 * the page that could not be had, and a count that moves as pages arrive.
 */
function usePages(printId: PrintId, wanted: number[], attempt: number) {
  const [arrived, setArrived] = useState(0);
  const [failed, setFailed] = useState<number | null>(null);
  const wantedKey = wanted.join(",");
  useEffect(() => {
    let alive = true;
    for (const p of wantedKey ? wantedKey.split(",").map(Number) : []) {
      const k = `${printId}:${p}`;
      if (pageCache.has(k)) continue;
      loadPage(p, printId).then(
        (data) => {
          pageCache.set(k, data);
          if (!alive) return;
          setArrived((x) => x + 1);
          setFailed((f) => (f === p ? null : f));
        },
        () => alive && setFailed(p),
      );
    }
    return () => {
      alive = false;
    };
  }, [printId, wantedKey, attempt]);
  return { get: (p: number) => pageCache.get(`${printId}:${p}`), failed, arrived };
}

interface HeldPart {
  page: number;
  lines: PageLine[];
  /** The page's own font, or null to set it from its words as text. */
  family: string | null;
}

export function PageView() {
  const inBrowser = useSyncExternalStore(noSubscription, () => true, () => false);
  const params = useSearchParams();
  const router = useRouter();
  const { settings, update, lastRead, setLastRead } = useSettings();
  const printId: PrintId = settings.print;
  const print = printOf(printId);
  // The print's pages: held for the Madinah print, asked for once for another.
  const layout = usePrintLayout(printId);
  const ready = inBrowser && !!layout;
  const PAGES = layout?.pages ?? print.pages;
  /** The Madinah prints set their first two pages in a frame, with fewer lines. */
  const framed = (p: number) => print.drawing !== "indopak" && p <= 2;
  // The tajweed pages need a browser that draws a font's own colours, and
  // there are such pages only of the Madinah print.
  const drawsColour = useSyncExternalStore(noSubscription, colourPagesDrawn, () => false);
  const colourable = drawsColour && print.drawing === "v2";
  const tajweed = settings.tajweed && colourable;
  const [focus, setFocus] = useState<Family[]>([]);
  const { t, n } = useLocale();
  const names = useSurahNames();

  // ── which page ────────────────────────────────────────────────────────────
  const askedAyah = params.get("v") ?? "";
  const ayah = isValidVerseKey(askedAyah) ? askedAyah : "";
  const lastKey = lastRead ? (lastRead.verseKey ?? `${lastRead.surah}:1`) : "";
  const page =
    wholeIn(params.get("p"), 1, PAGES) ||
    (ayah && layout ? pageOf(ayah, layout) : 0) ||
    (ready && lastKey ? pageOf(lastKey, layout) : 1);
  // Which surah's lines on that page the leaf is to hold.
  const surahAt =
    wholeIn(params.get("s"), 1, 114) ||
    (ayah ? Number(ayah.split(":")[0]) : 0) ||
    (!params.get("p") && ready && lastKey ? Number(lastKey.split(":")[0]) : 0);
  const whole = settings.pagesBy !== "print";

  /** Which way the last turn went, so the page can come in from that side. */
  const [turned, setTurned] = useState<"next" | "prev" | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [indexOpen, setIndexOpen] = useState(false);

  const go = (to: number | LeafAt, way: "next" | "prev" | null = null) => {
    const at = typeof to === "number" ? { page: to, surah: 0 } : to;
    const target = Math.min(PAGES, Math.max(1, at.page));
    setTurned(way);
    setPicked(null);
    router.replace(`/mushaf/?p=${target}${whole && at.surah ? `&s=${at.surah}` : ""}`, { scroll: false });
  };

  // ── the pages, and the leaf they make ─────────────────────────────────────
  const [attempt, setAttempt] = useState(0);
  // The print's paging is asked of the page service too (prints.ts); without
  // it no page can be asked for, so its failing is the page's failing.
  const [unpaged, setUnpaged] = useState<{ print: PrintId; attempt: number } | null>(null);
  useEffect(() => {
    if (!inBrowser || layout) return;
    let alive = true;
    loadLayout(printId).catch(() => alive && setUnpaged({ print: printId, attempt }));
    return () => {
      alive = false;
    };
  }, [inBrowser, layout, printId, attempt]);
  const layoutFailed = !layout && unpaged?.print === printId && unpaged.attempt === attempt;
  // A leaf may take a surah's lines from the page either side, so in leaves
  // those are asked for with the page.
  const wanted = !ready ? [] : whole ? [page - 1, page, page + 1].filter((p) => p >= 1 && p <= PAGES) : [page];
  const pages = usePages(printId, wanted, attempt);
  const failed = pages.failed;
  /** The first two pages of the Madinah prints are framed, and stand as they are. */
  const keepWhole = (p: number) => !whole || framed(p);
  const segs = (p: number) => {
    const data = pages.get(p);
    return data ? segmentsOf(data, keepWhole(p)) : null;
  };

  const leaf: Leaf | null = useMemo(() => {
    if (!ready) return null;
    if (keepWhole(page)) {
      const data = pageCache.get(`${printId}:${page}`);
      return data ? { parts: segmentsOf(data, true) } : null;
    }
    return leafAt({ page, surah: surahAt }, (p) => {
      const data = pageCache.get(`${printId}:${p}`);
      return data ? segmentsOf(data, keepWhole(p)) : null;
    }, PAGES, print.lines);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, page, surahAt, printId, whole, PAGES, print.lines, pages.arrived]);
  const first = leaf?.parts[0];
  const key = first ? `${printId}|${whole ? leafKey(first) : first.page}` : "";

  // The fonts of every page the leaf draws from, waited for together, so the
  // lines are never drawn once in a face that is not theirs and then again in
  // the one that is. Without one, its lines are set from their words as text.
  const [held, setHeld] = useState<{ key: string; parts: HeldPart[]; tajweed: boolean; opening: string | null } | null>(null);
  useEffect(() => {
    if (!leaf || !leaf.parts.length) return;
    let alive = true;
    const parts = leaf.parts;
    // A leaf with a basmala on it wants the first page's font as well: the
    // Madinah print's basmala is drawn by the hand of its first page.
    const basmala = print.drawing === "v2" && parts.some((part) => part.lines.some((l) => l.kind === "basmala"));
    Promise.all([
      Promise.all(parts.map((part) => loadPageFont(part.page, tajweed, printId).catch(() => null))),
      basmala ? loadPageFont(1).catch(() => null) : null,
    ]).then(([families, opening]) => {
      if (!alive) return;
      setHeld({
        key,
        parts: parts.map((part, i) => ({ page: part.page, lines: part.lines, family: families[i] })),
        tajweed: tajweed && families.every(Boolean),
        opening: families.some(Boolean) ? opening : null,
      });
    });
    // What lies either side is made ready while this is read.
    const ahead = setTimeout(() => {
      const last = parts[parts.length - 1].page;
      for (const near of [last + 1, last + 2, parts[0].page - 1]) {
        if (near < 1 || near > PAGES) continue;
        void loadPage(near, printId).then((data) => pageCache.set(`${printId}:${near}`, data), () => {});
        void loadPageFont(near, tajweed, printId).catch(() => {});
      }
    }, 600);
    return () => {
      alive = false;
      clearTimeout(ahead);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tajweed, printId, print.drawing, PAGES]);

  const shown = held?.key === key && leaf ? held : null;
  const leafPages = shown ? [...new Set(shown.parts.map((part) => part.page))] : [page];
  const firstPage = leafPages[0];
  const lastPage = leafPages[leafPages.length - 1];

  // Where the leaf stands in the muṣḥaf: the address shows its own start.
  useEffect(() => {
    if (!whole || !first || !leaf) return;
    // Against the address itself, not the page worked out from it: a page past
    // the end of this print, or none given, is put right there too.
    if (Number(params.get("p")) === first.page && Number(params.get("s")) === first.surah) return;
    router.replace(`/mushaf/?p=${first.page}&s=${first.surah}${ayah ? `&v=${ayah}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whole, first?.page, first?.surah]);

  // ── the size of the type ──────────────────────────────────────────────────
  // Every line is first set at a known size and left as long as it wants to
  // be; the longest of them says how large the type can be for the page to
  // fill its width. Nothing is assumed about the font, so the same sum sets
  // the page from plain text when the font could not be had.
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState<{ key: string; size: number; short: boolean[] } | null>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const measure = () => setWidth(sheet.clientWidth);
    measure();
    const watching = new ResizeObserver(measure);
    watching.observe(sheet);
    return () => watching.disconnect();
  }, [ready]);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || !shown || !width) return;
    const rows = [...sheet.querySelectorAll<HTMLElement>("[data-line]")];
    const PROBE = 100;
    const lengths = rows.map((row) => {
      row.style.fontSize = `${PROBE}px`;
      row.style.width = "max-content";
      const length = row.getBoundingClientRect().width;
      row.style.fontSize = "";
      row.style.width = "";
      return length;
    });
    const longest = Math.max(...lengths, 1);
    // The first two pages stand in a frame, which takes an em of the width.
    const frame = framed(shown.parts[0].page) ? 1 : 0;
    // Not past what fifteen lines of it would need of the screen's height.
    const size = Math.min(width / (longest / PROBE + frame), 46);
    // Text set in the IndoPak hand has no glyphs drawn to the line's width, so
    // a line falls short of the longest by more and is still a full line.
    const full = print.drawing === "indopak" ? 0.62 : 0.9;
    setFit({ key: shown.key, size, short: lengths.map((l) => l < longest * full) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, width, print.drawing]);

  const fitted = fit && shown && fit.key === shown.key ? fit : null;
  useTajweedPalette(shown?.tajweed ? shown.parts.map((part) => part.family).filter((f): f is string => !!f) : null, focus, sheetRef);

  // ── keeping the place, and what was read ──────────────────────────────────
  const leafAyat = useMemo(() => (shown && leaf ? ayatOfLeaf(leaf) : []), [shown, leaf]);
  const words = useMemo(
    () => (shown ? shown.parts.reduce((sum, part) => sum + part.lines.reduce((w, l) => w + (l.kind === "words" ? l.words.filter((x) => !x.end).length : 0), 0), 0) : 0),
    [shown],
  );
  const here = leafAyat[0] ?? "";
  // The place "continue reading" returns to moves once the reader has stopped
  // on a leaf, not as it flicks past: a brush of the thumb that turns two
  // pages must not take the reader's place with it.
  useEffect(() => {
    if (!here) return;
    const settle = setTimeout(() => setLastRead({ surah: Number(here.split(":")[0]), verseKey: here }), 4000);
    return () => clearTimeout(settle);
  }, [here, setLastRead]);

  useEffect(() => {
    if (!shown || !leafAyat.length) return;
    // A leaf is read when it has been open about as long as it takes to read:
    // a third of a second a word, and not less than ten seconds.
    const needed = Math.min(120, Math.max(10, words * 0.33));
    let spent = 0;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      spent += 1;
      if (spent >= needed) {
        clearInterval(id);
        noteRead(leafAyat.map(ayahIndex));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [shown, leafAyat, words]);

  // Where the reader is, for the way back to it (lib/store/place.ts).
  useHere(
    here && first
      ? {
          view: "page",
          href: `/mushaf/?p=${first.page}${whole ? `&s=${first.surah}` : ""}`,
          from: here,
          to: leafAyat[leafAyat.length - 1],
          page: first.page,
        }
      : null,
  );

  // ── turning ───────────────────────────────────────────────────────────────
  const turn = (way: "next" | "prev") => {
    if (!leaf) return;
    if (!whole || keepWhole(page)) {
      // As printed, or the framed opening pages: a page at a time.
      const from = way === "next" ? lastPage : firstPage;
      const to = from + (way === "next" ? 1 : -1);
      if (to >= 1 && to <= PAGES) go(to, way);
      return;
    }
    const to = way === "next" ? nextAt(leaf, segs, PAGES) : prevAt(leaf, segs);
    if (to) go(to, way);
  };
  const atEnd = !leaf || (whole && !keepWhole(page) ? !nextAt(leaf, segs, PAGES) : lastPage >= PAGES);
  const atStart = !leaf || (whole && !keepWhole(page) ? !prevAt(leaf, segs) : firstPage <= 1);
  const swipe = useSwipe(turn, !indexOpen);
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (indexOpen || e.metaKey || e.ctrlKey || e.altKey || target?.closest("input, select, textarea")) return;
    if (e.key === "ArrowLeft" || e.key === "PageDown") turn("next");
    else if (e.key === "ArrowRight" || e.key === "PageUp") turn("prev");
    else if (e.key === "Escape") setPicked(null);
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const place = placeOf(firstPage, layout ?? undefined);
  const lit = picked ?? (ayah && leafAyat.includes(ayah) ? ayah : null);
  const indopak = print.drawing === "indopak";
  // A leaf is one surah's; a printed page names every surah on it.
  const surahLine = (whole && first && !keepWhole(firstPage) ? [first.surah] : placeOf(page, layout ?? undefined).surahs).map((s) => names.name(s)).join(" · ");
  const pickedSurah = picked ? Number(picked.split(":")[0]) : 0;
  const hadith = useLit();
  const pickedHadith = picked && hadith ? (hadith.h[pickedSurah - 1]?.[Number(picked.split(":")[1]) - 1] ?? 0) : 0;
  let row = 0;

  return (
    <div className={`page-shell ${styles.shell}`}>
      <div className={styles.bar}>
        <button type="button" className={styles.turn} onClick={() => turn("next")} disabled={atEnd} aria-label={t("pages.next")} title={t("pages.next")}>
          <Chevron left />
        </button>
        <button type="button" className={styles.where} onClick={() => setIndexOpen(true)} aria-haspopup="dialog" aria-expanded={indexOpen}>
          <span className={`${styles.whereSurah} ${names.arabic ? "surah-ar" : ""}`}>{surahLine}</span>
          <span className={styles.wherePlace}>
            {lastPage > firstPage
              ? t("pages.placeTwo", { from: n(firstPage), to: n(lastPage), juz: n(place.juz), hizb: n(place.hizb) })
              : t("pages.place", { page: n(firstPage), juz: n(place.juz), hizb: n(place.hizb) })}
            <svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M1 1l4 4 4-4" />
            </svg>
          </span>
        </button>
        <button type="button" className={styles.turn} onClick={() => turn("prev")} disabled={atStart} aria-label={t("pages.prev")} title={t("pages.prev")}>
          <Chevron />
        </button>
        {/* What the colours mean, while the page is in colour. */}
        {shown?.tajweed && (
          <div className={styles.legend}>
            <TajweedLegend map={null} focus={focus} onFocus={setFocus} compact />
          </div>
        )}
      </div>

      <div className={styles.stage} ref={swipe}>
        <div
          ref={sheetRef}
          className={styles.sheet}
          data-frame={framed(firstPage) || undefined}
          data-alone={whole && !framed(firstPage) && shown ? "" : undefined}
          style={{ ...(fitted ? { fontSize: `${fitted.size}px` } : {}), "--lines": print.lines } as React.CSSProperties}
        >
          {layoutFailed || (failed !== null && wanted.includes(failed) && !shown) ? (
            <div className={styles.state}>
              <p>{t("mushaf.unreached")}</p>
              <button type="button" className="btn btn-primary" onClick={() => setAttempt((x) => x + 1)}>
                {t("common.tryAgain")}
              </button>
            </div>
          ) : !shown ? (
            <div className={styles.ghost} aria-label={t("common.loadingText")}>
              {Array.from({ length: framed(page) ? 8 : print.lines }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          ) : (
            <div key={shown.key} className={styles.leaf} data-turned={turned ?? undefined} data-ready={fitted ? "" : undefined} lang="ar" dir="rtl">
              {shown.parts.map((part, pi) => (
                <div
                  key={`${part.page}:${pi}`}
                  className={styles.part}
                  style={part.family ? { fontFamily: `"${part.family}"`, fontPalette: shown.tajweed ? paletteFor(part.family) : undefined } : undefined}
                  data-plain={part.family && !indopak ? undefined : ""}
                  data-hand={indopak ? "indopak" : undefined}
                  // Where a leaf goes over from one printed page to the next,
                  // the seam carries the number of the page it goes on to.
                  data-seam={pi > 0 && part.page !== shown.parts[pi - 1].page ? arabicNumber(part.page) : undefined}
                >
                  {part.lines.map((line, i) =>
                    line.kind === "words" ? (
                      <p key={i} className={styles.line} data-line="" data-short={fitted?.short[row++] || undefined}>
                        {line.words.map((word, j) => (
                          <span
                            key={j}
                            className={styles.word}
                            data-on={lit === word.key || undefined}
                            data-end={word.end || undefined}
                            onClick={() => setPicked((held) => (held === word.key ? null : word.key))}
                          >
                            {part.family && word.glyph ? word.glyph : word.end ? arabicNumber(word.key.split(":")[1]) : word.text}
                          </span>
                        ))}
                      </p>
                    ) : line.kind === "name" ? (
                      <p key={i} className={styles.name}>
                        <span>سورة {SURAH_NAMES[line.surah - 1].arabic}</span>
                      </p>
                    ) : line.kind === "basmala" ? (
                      shown.opening ? (
                        <p key={i} className={styles.basmalaDrawn} style={{ fontFamily: `"${shown.opening}"` }} aria-label={BASMALA}>
                          {BASMALA_DRAWN.map((glyph) => (
                            <span key={glyph} aria-hidden="true">
                              {glyph}
                            </span>
                          ))}
                        </p>
                      ) : (
                        <p key={i} className={styles.basmala} aria-label={BASMALA}>
                          {indopak ? BASMALA_INDOPAK : BASMALA}
                        </p>
                      )
                    ) : (
                      <p key={i} className={styles.empty} aria-hidden="true" />
                    ),
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className={styles.foot}>
          <div className={styles.folio} aria-hidden="true">
            {lastPage > firstPage ? `${arabicNumber(firstPage)} – ${arabicNumber(lastPage)}` : arabicNumber(firstPage)}
          </div>
          {/* The page's own colour, as the muṣḥaf view's bar has it: the same
              setting as everywhere, so the reader who reads in colour finds
              the pages in colour too. */}
          {colourable && (
            <button
              type="button"
              className={`btn btn-secondary ${settings.tajweed ? "btn-on" : ""} ${styles.tajweed}`}
              aria-pressed={settings.tajweed}
              title={t("settings.tajweedOn")}
              onClick={() => update({ tajweed: !settings.tajweed })}
            >
              {t("panel.tajweed")}
            </button>
          )}
        </div>
      </div>

      {/* The ayah that was touched: named, and with the way to it in the reader. */}
      <div className={styles.picked} data-open={picked ? "" : undefined} inert={!picked}>
        {picked && (
          <>
            <span className={styles.pickedName}>
              <span className={names.arabic ? "surah-ar" : undefined}>{names.name(pickedSurah)}</span> {picked}
            </span>
            <Link href={`/read/${pickedSurah}/#${picked}`} className="btn btn-primary">
              {t("pages.openReader")}
            </Link>
            <Link href={`/tafsir/?v=${picked}`} className="btn btn-secondary">
              {t("common.tafsir")}
            </Link>
            {/* What the Sunnah says of it, where it says anything. */}
            {pickedHadith > 0 && (
              <Link href={`/hadith/?v=${picked}`} className="btn btn-secondary">
                {t("pages.hadith", { count: pickedHadith })}
              </Link>
            )}
          </>
        )}
      </div>

      {layout && (
        <PageIndex
          open={indexOpen}
          page={firstPage}
          layout={layout}
          onClose={() => setIndexOpen(false)}
          onGo={(to, surah) => (setIndexOpen(false), go({ page: to, surah: surah ?? 0 }))}
        />
      )}
    </div>
  );
}

function Chevron({ left = false }: { left?: boolean }) {
  return (
    <svg width="10" height="16" viewBox="0 0 10 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={left ? "M8 1.5L1.5 8 8 14.5" : "M2 1.5L8.5 8 2 14.5"} />
    </svg>
  );
}
