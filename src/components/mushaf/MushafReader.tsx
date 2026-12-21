"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchMushaf, fetchRecitation, fetchVerse } from "@/lib/quran/api";
import type { Verse } from "@/lib/quran/types";
import { useChapters } from "@/lib/store/chapters";
import { useSettings } from "@/lib/store/settings";
import { useLibrary } from "@/lib/store/library";
import { usePlayerControls, usePlayerStatus } from "@/lib/audio/player";
import { useToast } from "@/components/Toast";
import { arabicNumber, plainText } from "@/lib/text";
import { translationName } from "@/lib/quran/translations";
import { surahPage } from "@/lib/quran/pages";
import { INDOPAK_FAMILY, loadIndoPakFont } from "@/lib/quran/prints";
import { isIndoPakHand } from "@/lib/quran/resources";
import { useLocale } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { useReadingTracker } from "@/lib/useReadingTracker";
import { useSurahTajweed, type Family } from "@/lib/quran/tajweed";
import { TajweedWord } from "@/components/tajweed/TajweedWord";
import { TajweedLegend, spotlight } from "@/components/tajweed/TajweedLegend";
import tjStyles from "@/components/tajweed/Tajweed.module.css";
import { CopyReference } from "@/components/reader/CopyReference";
import { useClosedByBack } from "@/lib/back";
import { useHereByScroll } from "@/lib/store/place";
import styles from "./MushafReader.module.css";

const SIZES = [30, 36, 42, 48, 56, 64];

/** One shared empty list, so "not loaded yet" is the same reference every render. */
const NO_VERSES: Verse[] = [];

/**
 * The muṣḥaf: the surah as one continuous body of Arabic, the way it is read
 * from a printed copy.
 *
 * This is a *view*, not a settings state. Reaching it must not mean turning off
 * translation, then transliteration, then word meanings, and then turning all
 * three back on afterwards — so it has its own route, its own type controls,
 * and it leaves the study reader's preferences exactly as they were.
 *
 * It fetches only `text_uthmani`, which is a fraction of the study payload:
 * al-Baqarah is about 100 KB here against 1.6 MB in the reader.
 */
export function MushafReader({ surah }: { surah: number }) {
  const router = useRouter();
  const toast = useToast();
  const { t, arrows } = useLocale();
  const names = useSurahNames();
  const { byId } = useChapters();
  const { settings, update } = useSettings();
  const { isBookmarked, toggleBookmark } = useLibrary();
  const controls = usePlayerControls();
  const { open: playerOpen, currentKey } = usePlayerStatus();

  const [selected, setSelected] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  // One state object stamped with the request it answers, so the previous
  // surah's text is never on screen under this surah's heading.
  // The hand the surah is written in is the reader's (Settings, Qur'anic
  // script): for IndoPak, that spelling in its Nastaʿlīq. The colours of
  // tajweed are marked on the Uthmānī text, so with them on it is that one.
  // The page view is the print's own, whatever the hand.
  const indopak = isIndoPakHand(settings.arabicFont) && !settings.tajweed;
  const [indopakFace, setIndopakFace] = useState(false);
  useEffect(() => {
    if (!indopak) return;
    let alive = true;
    loadIndoPakFont().then(
      () => alive && setIndopakFace(true),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [indopak]);
  const request = `${surah}:${nonce}:${indopak ? "ip" : "u"}`;
  const [data, setData] = useState<{ request: string; verses: Verse[]; failed: boolean }>({
    request: "",
    verses: [],
    failed: false,
  });
  const fresh = data.request === request;
  const verses = fresh ? data.verses : NO_VERSES;
  const failed = fresh && data.failed;
  const loading = !fresh;

  const chapter = byId(surah);
  const chapterName = names.name(surah);

  useEffect(() => {
    let alive = true;
    fetchMushaf(surah, indopak)
      .then((rows) => alive && setData({ request, verses: rows, failed: false }))
      .catch(() => alive && setData({ request, verses: [], failed: true }));
    return () => {
      alive = false;
    };
  }, [request, surah, indopak]);

  // The muṣḥaf keeps its own type size: comfortable continuous reading wants
  // larger type than a reader with three rows and a translation under it.
  const [size, setSize] = useState(() => {
    if (typeof localStorage === "undefined") return 48;
    try {
      const stored = Number(localStorage.getItem("mishkat.mushaf.size"));
      return SIZES.includes(stored) ? stored : 48;
    } catch {
      return 48;
    }
  });
  const changeSize = useCallback((next: number) => {
    setSize(next);
    try {
      localStorage.setItem("mishkat.mushaf.size", String(next));
    } catch {
      /* ignore */
    }
  }, []);

  const selectedVerse = useMemo(
    () => verses.find((v) => v.verse_key === selected),
    [verses, selected],
  );
  // The bar raised over a tapped ayah is put down by Back, as a sheet is.
  useClosedByBack(!!selectedVerse, () => setSelected(null));

  // Audio metadata is fetched only when the reader asks to hear something, so
  // reading the page costs nothing extra.
  const [preparingAudio, setPreparingAudio] = useState(false);
  const playFrom = useCallback(
    async (verseKey: string) => {
      setPreparingAudio(true);
      try {
        const withAudio = await fetchRecitation(surah, settings.reciterId);
        controls.setQueue({ surah, verses: withAudio });
        controls.play(verseKey);
      } catch {
        toast(t("player.failed"));
      } finally {
        setPreparingAudio(false);
      }
    },
    [surah, settings.reciterId, controls, toast, t],
  );

  // The page shows which ayah is being recited and keeps it in view, as the
  // study reader does. Without this the muṣḥaf played a surah and gave no sign
  // of where in it the reciter was.
  const bodyRef = useRef<HTMLDivElement>(null);
  // Read here counts as read anywhere — for the khatm plan and the reader's niche.
  // See useReadingTracker.
  const wordCounts = useMemo(
    () => new Map(verses.map((v) => [v.verse_key, v.text_uthmani.split(" ").filter((t) => /[ء-يٱ-ۓ]/.test(t)).length])),
    [verses],
  );
  useReadingTracker(bodyRef, "[data-key]", "data-key", (key) => wordCounts.get(key) ?? 10, verses.length);
  // Where the reader is, for the way back to it (lib/store/place.ts).
  useHereByScroll(bodyRef, "data-key", "mushaf", (key) => `/read/${surah}/mushaf/#${key}`, verses.length > 0);

  // An ayah named in the address (#2:255) — from the way back to a place, or
  // to the ayah being recited — is brought into view once the text is here.
  useEffect(() => {
    if (!verses.length) return;
    const fromAddress = () => {
      let hash = window.location.hash.slice(1);
      try {
        hash = decodeURIComponent(hash);
      } catch {
        return;
      }
      if (!hash.startsWith(`${surah}:`)) return;
      bodyRef.current?.querySelector(`[data-key="${CSS.escape(hash)}"]`)?.scrollIntoView({ block: "center" });
    };
    fromAddress();
    window.addEventListener("hashchange", fromAddress);
    return () => window.removeEventListener("hashchange", fromAddress);
  }, [verses.length, surah]);

  // The rules of tajweed in colour, when the reader reads that way.
  const tajweed = useSurahTajweed(surah, settings.tajweed);
  const [tjFocus, setTjFocus] = useState<Family[]>([]);
  const reciting =currentKey && Number(currentKey.split(":")[0]) === surah ? currentKey : null;
  useEffect(() => {
    if (!reciting || !settings.follow) return;
    bodyRef.current
      ?.querySelector(`[data-key="${CSS.escape(reciting)}"]`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [reciting, settings.follow]);

  // This view fetches the Arabic alone, so a bookmark made here has no
  // translation to take with it — and was being saved without one, to sit on
  // the bookmarks page as the only card with nothing under the Arabic. The one
  // ayah is fetched in the reader's translation when it is bookmarked.
  const bookmark = useCallback(
    async (verse: Verse) => {
      if (isBookmarked(verse.verse_key)) {
        toggleBookmark({ verseKey: verse.verse_key, surah, arabic: "", translation: "", translator: "" });
        toast(t("toast.bookmarkRemoved"));
        return;
      }
      const translated = (await fetchVerse(verse.verse_key, settings.translationId))?.translations?.[0];
      toggleBookmark({
        verseKey: verse.verse_key,
        surah,
        arabic: verse.text_uthmani,
        translation: plainText(translated?.text),
        translator: translated?.text
          ? translated.resource_name ||
            translationName(settings.translationId) ||
            ""
          : "",
      });
      toast(t("toast.bookmarked", { key: verse.verse_key }));
    },
    [isBookmarked, toggleBookmark, surah, settings.translationId, toast, t],
  );

  const prevName = surah > 1 ? names.name(surah - 1) : "";
  const nextName = surah < 114 ? names.name(surah + 1) : "";

  return (
    <div className={styles.wrap}>
      <div className={styles.bar}>
        <Link href={`/read/${surah}/`} className="btn btn-secondary" style={{ fontSize: 12, padding: "5px 12px" }}>
          {arrows.prev} <span className={styles.barWord}>{t("mushaf.study")}</span>
        </Link>

        <div className={styles.barCentre}>
          <div className={styles.sizes} role="group" aria-label={t("mushaf.size")}>
            <button
              className="btn btn-icon"
              style={{ width: 28, height: 28 }}
              onClick={() => changeSize(SIZES[Math.max(0, SIZES.indexOf(size) - 1)])}
              disabled={size === SIZES[0]}
              aria-label={t("mushaf.smaller")}
            >
              −
            </button>
            <span className={styles.sizeLabel}>{size}px</span>
            <button
              className="btn btn-icon"
              style={{ width: 28, height: 28 }}
              onClick={() => changeSize(SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(size) + 1)])}
              disabled={size === SIZES[SIZES.length - 1]}
              aria-label={t("mushaf.larger")}
            >
              +
            </button>
          </div>

          {/* The typeface and the light are the settings page's and the
              header's; what belongs to the page being read is its colour. */}
          <button
            onClick={() => update({ tajweed: !settings.tajweed })}
            className={`btn btn-secondary ${settings.tajweed ? "btn-on" : ""}`}
            style={{ fontSize: 12, padding: "5px 12px" }}
            aria-pressed={settings.tajweed}
            title={t("settings.tajweedOn")}
          >
            {t("panel.tajweed")}
          </button>
          {settings.tajweed && (
            <div className={styles.barLegend}>
              <TajweedLegend map={tajweed} focus={tjFocus} onFocus={setTjFocus} compact />
            </div>
          )}
        </div>

        <button
          onClick={() => router.push(`/read/${surah + 1}/mushaf/`)}
          className="btn btn-ghost"
          style={{ fontSize: 13 }}
          disabled={surah >= 114}
        >
          <span className={styles.barWord}>{nextName}</span> {arrows.next}
        </button>
      </div>

      <div className={styles.page}>
        <header className={styles.head}>
          <div className={styles.headArabic}>{chapter?.name_arabic ?? ""}</div>
          <div className={styles.headName}>
            {/* The name is already over this line, in Arabic, where that is the
                only name the surah is given. */}
            {[names.arabic ? t("common.surahN", { n: surah }) : chapterName, t("common.ayat", { count: chapter?.verses_count ?? verses.length })].join(" · ")}
          </div>
          {/* The same surah as the page it is printed on: the muṣḥaf by its pages. */}
          <Link href={`/mushaf/?v=${surah}:1`} className={styles.headPage}>
            {t("pages.fromSurah", { n: surahPage(surah) })} {arrows.next}
          </Link>
        </header>

        {chapter?.bismillah_pre && !loading && (
          <div className={styles.bismillah} style={indopak && indopakFace ? { fontFamily: `"${INDOPAK_FAMILY}"` } : undefined}>
            {indopak ? "بِسۡمِ اللّٰهِ الرَّحۡمٰنِ الرَّحِيۡمِ" : "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ"}
          </div>
        )}

        {loading && <p className={styles.state}>{t("common.loadingText")}</p>}

        {failed && (
          <div className={styles.state}>
            <p>{t("mushaf.unreached")}</p>
            <button className="btn btn-primary" onClick={() => setNonce((n) => n + 1)}>
              {t("common.tryAgain")}
            </button>
          </div>
        )}

        {/* One continuous block, justified, with the ayah marker set inline —
            the shape of a printed page rather than a list of rows. */}
        {!loading && !failed && (
          <div
            ref={bodyRef}
            className={`${styles.body} ${tjStyles.spot}`}
            {...(settings.tajweed ? spotlight(tjFocus) : {})}
            dir="rtl"
            lang="ar"
            style={{ fontSize: `${size}px`, fontFamily: indopak && indopakFace ? `"${INDOPAK_FAMILY}", var(--arabic-font)` : undefined }}
            data-hand={indopak ? "indopak" : undefined}
            onClick={(e) => {
              const el = (e.target as HTMLElement).closest("[data-key]");
              const key = el?.getAttribute("data-key");
              setSelected((current) => (key && key !== current ? key : null));
            }}
          >
            {verses.map((v) => (
              <span
                key={v.verse_key}
                data-key={v.verse_key}
                className={[
                  styles.ayah,
                  selected === v.verse_key && styles.ayahOn,
                  reciting === v.verse_key && styles.ayahReciting,
                ]
                  .filter(Boolean)
                  .join(" ")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected((c) => (c === v.verse_key ? null : v.verse_key));
                  }
                }}
                aria-label={t("verse.label", { key: v.verse_key })}
              >
                {indopak && v.text_indopak
                  ? v.text_indopak
                  : tajweed?.get(v.verse_key)
                  ? tajweed
                      .get(v.verse_key)!
                      .filter(Boolean)
                      .map((markup, i) => (
                        <Fragment key={i}>
                          {i > 0 && " "}
                          <TajweedWord markup={markup} />
                        </Fragment>
                      ))
                  : v.text_uthmani}
                <span className={styles.marker} aria-hidden="true">
                  {arabicNumber(v.verse_number)}
                </span>{" "}
              </span>
            ))}
          </div>
        )}

        {!loading && !failed && verses.length > 0 && (
          <footer className={styles.foot}>
            <span className={styles.footMark}>۞</span>
            <div className={styles.footText}>{t("reader.end", { surah: chapterName })}</div>
            <div className={styles.footNav}>
              <button
                className="btn btn-secondary"
                onClick={() => router.push(`/read/${surah - 1}/mushaf/`)}
                disabled={surah <= 1}
              >
                {arrows.prev} {prevName}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => router.push(`/read/${surah + 1}/mushaf/`)}
                disabled={surah >= 114}
              >
                {nextName} {arrows.next}
              </button>
            </div>
          </footer>
        )}
      </div>

      {/* Tapping an ayah does not break the page apart; it raises a small bar
          with the things you would want at that moment. */}
      {selectedVerse && (
        <div className={`${styles.selection} ${playerOpen ? styles.selectionRaised : ""}`}>
          {/* The reference copies itself, as it does at the head of an ayah in the study view. */}
          <CopyReference verseKey={selectedVerse.verse_key} className={styles.selectionKey} />
          <button
            className="btn btn-ghost"
            style={{ fontSize: 12 }}
            onClick={() => void playFrom(selectedVerse.verse_key)}
            disabled={preparingAudio}
          >
            {preparingAudio ? t("common.loading") : t("mushaf.play")}
          </button>
          <button
            className="btn btn-ghost"
            style={{ fontSize: 12 }}
            onClick={() => void bookmark(selectedVerse)}
          >
            {t(isBookmarked(selectedVerse.verse_key) ? "mushaf.bookmarked" : "mushaf.bookmark")}
          </button>
          <Link href={`/tafsir/?v=${selectedVerse.verse_key}`} className="btn btn-ghost" style={{ fontSize: 12 }}>
            {t("common.tafsir")}
          </Link>
          <Link
            href={`/ayah/?v=${selectedVerse.verse_key}`}
            className="btn btn-ghost"
            style={{ fontSize: 12 }}
            title={t("ulum.openHint")}
          >
            {t("ulum.open")}
          </Link>
          <Link href={`/read/${surah}/#${selectedVerse.verse_key}`} className="btn btn-ghost" style={{ fontSize: 12 }}>
            {t("mushaf.openStudy")}
          </Link>
          <button className={styles.selectionClose} onClick={() => setSelected(null)} aria-label={t("mushaf.clear")}>
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
