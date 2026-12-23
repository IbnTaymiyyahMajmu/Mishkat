"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fetchVerseWithWords } from "@/lib/quran/api";
import { tafsirWork, type TafsirWork } from "@/lib/quran/tafsir";
import { SURAH_NAMES } from "@/lib/quran/surahNames";
import type { Verse } from "@/lib/quran/types";
import { readTafsirPlace, tafsirQuery, type Room, type TafsirPlace, type TafsirView } from "@/lib/tafsirHref";
import { useChapters } from "@/lib/store/chapters";
import { useSettings } from "@/lib/store/settings";
import { useSwipe } from "@/lib/useSwipe";
import { Navigator } from "@/components/navigator/Navigator";
import { useLocale, type MessageKey } from "@/lib/i18n";
import { useSurahNames } from "@/lib/i18n/surah";
import { useWordRoot } from "@/components/study/useWordRoot";
import { Section, Silent } from "@/components/ulum/Chapter";
import { Mufassirun } from "@/components/ulum/Mufassirun";
import { COMPARE_SECTIONS, DEEP_SECTIONS, WORD_SECTIONS, type SectionGroup, type SectionId } from "@/components/ulum/sections";
import { alone } from "@/components/ulum/study";
import { useAyahStudy } from "@/components/ulum/useAyahStudy";
import { whoStyle } from "@/components/ulum/who";
import ulum from "@/components/ulum/AyahStudy.module.css";
import { AyahStage } from "./AyahStage";
import { Contents, ContentsSheet } from "./Contents";
import { Doors, Onward, Segments } from "./Rooms";
import { DeepRoom, Depth, wordGroups, WordsRoom } from "./StudyRooms";
import { TafsirCompare, MAX_COMPARED } from "./TafsirCompare";
import { TafsirLibraryView } from "./TafsirLibraryView";
import { TafsirReading } from "./TafsirReading";
import { TafsirLanguages, TafsirTabs, useShelfLanguage } from "./TafsirShelf";
import { useTafsirSay } from "./useTafsirSay";
import { useTafsirShelf } from "./useTafsirShelf";
import styles from "./TafsirPage.module.css";

/**
 * One ayah, and everything the site holds on it.
 *
 * This was three pages — the tafsir of an ayah, the study of it science by
 * science, the study of one of its words — each reached from the others by a
 * link a reader had to notice. It is one page now: the ayah at the head, every
 * word of it a way in, and under it three rooms.
 *
 *   Tafsir      what the scholars said: one work read at length, up to four set
 *               side by side with where they differ, or the library itself;
 *   The words   what a word means, where it comes from, and how it works in
 *               the ayah;
 *   Go deeper   why the ayah came down, what was transmitted on it, what it
 *               rules, what it connects to and what is to be taken from it.
 *
 * What is in a room is listed down its side on a wide screen, and drawn up from
 * the foot on a phone. The bar holds the way to every other ayah and, once the
 * doors are out of sight, to the other rooms.
 *
 * Works are set side by side and never merged, and a sentence about the
 * language is a book's sentence under its own name: the rules of the pages
 * this was made from are the rules of each room.
 *
 * All of it is in the address (`lib/tafsirHref.ts`). Going to another room is a
 * step the browser's Back undoes; turning to another word or ayah is not, or
 * a reader who had gone through a surah would have to go back through it.
 */

const VIEWS: { id: TafsirView; label: MessageKey }[] = [
  { id: "read", label: "tafsir.view.read" },
  { id: "compare", label: "tafsir.view.compare" },
  { id: "library", label: "tafsir.view.library" },
];

/** How long a section asked for in the address is held in place while the ones above it load. */

function Chevron({ back }: { back?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.chevron}>
      <path d={back ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

/** How long a section gone to is held in place while those above it arrive. */
const SETTLE_MS = 6000;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function TafsirPage() {
  const params = useSearchParams();
  const { settings, lastRead } = useSettings();
  const { byId } = useChapters();
  const { t, arrows, n: num } = useLocale();
  const names = useSurahNames();
  const say = useTafsirSay();
  const { shelf, works, active, pick: keep, toggle, scale, resize } = useTafsirShelf();

  // ── what the address asks for ─────────────────────────────────────────────
  const place = useMemo(() => readTafsirPlace(params), [params]);
  // Arriving with no ayah named — from a bare link — opens on wherever the
  // reader last was, which is the ayah they are likeliest to mean.
  const verseKey = place.v || lastRead?.verseKey || (lastRead ? `${lastRead.surah}:1` : "1:1");
  const { room } = place;
  const [surah, ayah] = verseKey.split(":").map(Number);

  const ayatIn = useCallback((n: number) => byId(n)?.verses_count ?? SURAH_NAMES[n - 1]?.ayat ?? 0, [byId]);
  const surahName = names.name(surah);
  const total = ayatIn(surah);
  const placeLabel = total ? t("common.ayahOf", { n: ayah, total }) : t("common.ayahN", { n: ayah });

  const primary = tafsirWork(place.work) ?? active;
  const primaryId = primary?.id;
  // The works set beside it, in the order they were set: up to three more.
  const besideList = place.beside.join(",");
  const beside = useMemo(
    () =>
      [...new Set(besideList.split(",").filter(Boolean))]
        .map((id) => tafsirWork(id))
        .filter((w): w is TafsirWork => !!w && w.id !== primaryId)
        .slice(0, MAX_COMPARED - 1),
    [besideList, primaryId],
  );
  const compared = useMemo(() => (primary ? [primary, ...beside] : beside), [primary, beside]);
  // A link from before there were views, with a second work in it, asked for
  // two works side by side: that is the comparison now.
  const view: TafsirView = place.view ?? (beside.length ? "compare" : "read");
  const reading = room === "tafsir" && view === "read";
  const comparing = room === "tafsir" && view === "compare";
  const studying = room !== "tafsir" || comparing;

  /** Rewrite the address. Everything on the page is read back out of it. */
  const go = useCallback(
    (next: Partial<TafsirPlace>, how: "push" | "replace" = "replace") => {
      const query = tafsirQuery({
        v: verseKey,
        room,
        word: place.word,
        work: place.work || primaryId,
        beside: place.beside,
        view,
        student: place.student,
        ...next,
        // A word belongs to its ayah.
        ...(next.v && next.v !== verseKey && !next.word ? { word: 0 } : {}),
      });
      window.history[how === "push" ? "pushState" : "replaceState"](null, "", `?${query}`);
    },
    [verseKey, room, place, primaryId, view],
  );

  /** Read this work, on its own, here. */
  const read = useCallback(
    (id: string) => {
      keep(id);
      go({ work: id, view: "read" }, view === "read" ? "replace" : "push");
    },
    [keep, go, view],
  );

  /** The works compared, from now on, in this order. The first is the one read. */
  const compare = useCallback(
    (ids: string[]) => {
      const [first, ...rest] = ids;
      if (first) go({ work: first, beside: rest, view: "compare" }, view === "compare" ? "replace" : "push");
    },
    [go, view],
  );

  // ── the ayah, with its words ──────────────────────────────────────────────
  const [verse, setVerse] = useState<{ stamp: string; verse: Verse | null } | null>(null);
  const stamp = `${verseKey}|${settings.translationId}|${settings.glossLanguage}`;
  useEffect(() => {
    let alive = true;
    fetchVerseWithWords(verseKey, settings.translationId, settings.glossLanguage)
      .then((v) => alive && setVerse({ stamp, verse: v }))
      .catch(() => alive && setVerse({ stamp, verse: null }));
    return () => {
      alive = false;
    };
  }, [verseKey, settings.translationId, settings.glossLanguage, stamp]);
  const shown = verse?.stamp === stamp ? verse.verse : undefined;

  // ── the word in hand ──────────────────────────────────────────────────────
  // Lit in the ayah at once; the sections fade out and come back reading it.
  // A turn is from one word to another, and is over once the address has the
  // other — or anything else, as after Back.
  const current = place.word || 1;
  const [pending, setPending] = useState<{ key: string; from: number; to: number } | null>(null);
  const turningTo = pending?.key === verseKey && pending.from === current && pending.to !== current ? pending.to : 0;
  const inHand = turningTo || current;
  const pick = useCallback((to: number) => setPending({ key: verseKey, from: current, to }), [verseKey, current]);
  useEffect(() => {
    if (!turningTo) return;
    const id = setTimeout(() => go({ word: turningTo }), 150);
    return () => clearTimeout(id);
  }, [turningTo, go]);
  // Over, it is forgotten: Back can bring the first word round again, and that
  // is not the reader asking for the second.
  useEffect(() => {
    if (!pending || turningTo) return;
    const id = setTimeout(() => setPending(null));
    return () => clearTimeout(id);
  }, [pending, turningTo]);

  // ── where the reader is in the page ───────────────────────────────────────
  const shell = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLDivElement>(null);
  const doors = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);

  const [seen, setSeen] = useState<{ key: string; ids: Set<string> }>({ key: "", ids: new Set() });
  const seenIds = seen.key === verseKey ? seen.ids : null;
  const isSeen = useCallback((id: string) => !!seenIds?.has(id), [seenIds]);

  const { ctx, jd, wazn, cited, failed } = useAyahStudy({
    verseKey,
    verse: shown ?? null,
    total,
    word: place.word,
    pick,
    scholar: !place.student,
    seen: isSeen,
    wanted: studying,
  });
  const root = useWordRoot(verseKey, ctx?.sel ?? 0, ctx?.cur.ar ?? "", room === "words" && !!ctx);

  const rootless = root.parts !== undefined && !root.rootKey;
  const sisters = !!root.profile?.cognates.length;
  const groups: SectionGroup[] = useMemo(
    () => (room === "words" ? wordGroups(WORD_SECTIONS, rootless, sisters) : room === "deep" ? DEEP_SECTIONS : comparing ? COMPARE_SECTIONS : []),
    [room, comparing, rootless, sisters],
  );
  const listed = groups.map((g) => g.sections.join()).join();

  const [at, setAt] = useState<{ in: string; id: SectionId } | null>(null);
  const [stuck, setStuck] = useState(false);
  const here = `${room}|${view}`;
  const activeId = at?.in === here ? at.id : groups[0]?.sections[0];

  // What starts a section's drawing is its coming into view.
  const ready = !!ctx;
  useEffect(() => {
    const page = shell.current;
    if (!page || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const add = entries.filter((e) => e.isIntersecting).map((e) => e.target.getAttribute("data-ch") ?? "");
        if (!add.length) return;
        setSeen((held) => {
          const ids = new Set(held.key === verseKey ? held.ids : []);
          const before = ids.size;
          add.forEach((id) => ids.add(id));
          return held.key === verseKey && ids.size === before ? held : { key: verseKey, ids };
        });
      },
      { root: page, rootMargin: "0px 0px -8% 0px" },
    );
    page.querySelectorAll("[data-ch]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [verseKey, here, ready, listed]);

  /** What is stuck to the top of the page, and so stands over whatever is scrolled to. */
  const covered = useCallback(() => (dock.current?.offsetHeight ?? 0) + (second.current?.offsetHeight ?? 0), []);

  useEffect(() => {
    const page = shell.current;
    if (!page) return;
    let raf = 0;
    const look = () => {
      raf = 0;
      const top = page.getBoundingClientRect().top;
      const door = doors.current?.getBoundingClientRect();
      setStuck(!!door && door.bottom - top < (dock.current?.offsetHeight ?? 0) + 8);
      let id = "";
      const line = covered() + 90;
      const sections = page.querySelectorAll("[data-ch]");
      sections.forEach((el) => {
        if (el.getBoundingClientRect().top - top <= line) id = el.getAttribute("data-ch") ?? id;
      });
      // At the very foot the last section may never reach the line.
      if (page.scrollTop + page.clientHeight >= page.scrollHeight - 4 && page.scrollTop > 0) {
        id = sections[sections.length - 1]?.getAttribute("data-ch") ?? id;
      }
      setAt((held) => (!id ? null : held?.id === id && held.in === here ? held : { in: here, id: id as SectionId }));
    };
    const onScroll = () => {
      raf ||= requestAnimationFrame(look);
    };
    look();
    page.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      page.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [here, listed, ready, covered]);

  /** Bring something in the page up under the bar. By arithmetic: `scrollIntoView` knows nothing of what is stuck there. */
  const bring = useCallback(
    (el: Element | null, behavior: ScrollBehavior, gap = 22) => {
      const page = shell.current;
      if (!page || !el) return;
      const top = el.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop - covered() - gap;
      page.scrollTo({ top, behavior: calm() ? "auto" : behavior });
    },
    [covered],
  );
  /**
   * Go to something in the page and stay with it. The sections above it are
   * still arriving, each on its own schedule and some of them a thousand pixels
   * tall, and every one that lands would push it off down the page; so it is held
   * under the bar until they have settled, or the reader takes the page in hand.
   */
  const letGo = useRef<(() => void) | undefined>(undefined);
  const hold = useCallback(
    (id: string, behavior: ScrollBehavior) => {
      letGo.current?.();
      const page = shell.current;
      const el = body.current;
      if (!page || !el || typeof ResizeObserver === "undefined") return;
      const align = (how: ScrollBehavior) => bring(document.getElementById(id), how);
      // On the way there, the way is only made again if the place has moved.
      let arrived = behavior === "auto" || calm();
      const watch = new ResizeObserver(() => align(arrived ? "auto" : "smooth"));
      const there = () => {
        arrived = true;
      };
      const takes = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
      const done = () => {
        watch.disconnect();
        clearTimeout(timer);
        page.removeEventListener("scrollend", there);
        takes.forEach((e) => page.removeEventListener(e, done));
      };
      const timer = setTimeout(done, SETTLE_MS);
      page.addEventListener("scrollend", there);
      takes.forEach((e) => page.addEventListener(e, done, { passive: true }));
      align(behavior);
      watch.observe(el);
      letGo.current = done;
    },
    [bring],
  );
  useEffect(() => () => letGo.current?.(), []);
  const jump = useCallback((id: SectionId) => hold(`s-${id}`, "smooth"), [hold]);

  // A new ayah is read from the top.
  useEffect(() => {
    shell.current?.scrollTo({ top: 0 });
  }, [verseKey]);

  // Another room, or another way of reading in it, begins at its head: brought
  // up under the bar if the reader was past it, or if it lies below what the
  // screen shows. Where it is already in front of them nothing moves.
  const was = useRef(here);
  useLayoutEffect(() => {
    if (was.current === here) return;
    was.current = here;
    const page = shell.current;
    const el = body.current;
    // What is in the room comes up as the reader comes in.
    if (el && !calm()) el.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 460, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    if (!page || !el || place.at || place.lex) return;
    const top = el.getBoundingClientRect().top - page.getBoundingClientRect().top;
    const past = top < (dock.current?.offsetHeight ?? 0);
    if (past || top > page.clientHeight * 0.55) bring(el, past ? "auto" : "smooth", 10);
  }, [here, place.at, place.lex, bring]);

  // A section named in the address is gone to as soon as there is one.
  const asked = place.lex ? `work-${place.lex}` : place.at ? `s-${place.at}` : "";
  useEffect(() => {
    if (asked) hold(asked, "auto");
  }, [asked, verseKey, here, ready, hold]);

  // ── moving between ayat ───────────────────────────────────────────────────
  // A passage on ayat 1–14 is stepped past as one, while one work is being
  // read. Past the end of a surah is the head of the next, and before its head
  // is the foot of the one before. Anywhere else the step is one ayah.
  const slot = `${primaryId}|${verseKey}`;
  const [range, setRange] = useState<{ key: string; from: number; to: number } | null>(null);
  const passage = reading && range?.key === slot ? range : null;
  const onRange = useCallback(
    (r: { from: number; to: number } | null) =>
      setRange((held) => {
        if (!r) return held?.key === slot ? null : held;
        return held?.key === slot && held.from === r.from && held.to === r.to ? held : { key: slot, ...r };
      }),
    [slot],
  );
  const keyAfter = (a: number) => (a <= total ? `${surah}:${a}` : surah < 114 ? `${surah + 1}:1` : "");
  const keyBefore = (a: number) => (a >= 1 ? `${surah}:${a}` : surah > 1 ? `${surah - 1}:${ayatIn(surah - 1) || 1}` : "");
  const nextKey = keyAfter((passage?.to ?? ayah) + 1);
  const prevKey = keyBefore((passage?.from ?? ayah) - 1);

  const [navigating, setNavigating] = useState(false);
  const closeNavigator = useCallback(() => setNavigating(false), []);
  const [listing, setListing] = useState(false);
  const closeList = useCallback(() => setListing(false), []);

  const count = ctx?.words.length ?? 0;
  const step = useCallback(
    (by: 1 | -1) => {
      const to = inHand + by;
      if (to >= 1 && to <= count) pick(to);
    },
    [inHand, count, pick],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      if (e.key === "g") {
        e.preventDefault();
        setNavigating(true);
      } else if (e.key === "n" && nextKey) go({ v: nextKey });
      else if (e.key === "p" && prevKey) go({ v: prevKey });
      // ← reads on: the ayah runs right to left, so the next word is to the left.
      else if (room === "words" && e.key === "ArrowLeft") step(1);
      else if (room === "words" && e.key === "ArrowRight") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, nextKey, prevKey, room, step]);

  const enter = useCallback((r: Room) => (r === room ? bring(body.current, "smooth", 10) : go({ room: r }, "push")), [room, go, bring]);

  /** A word of the ayah, pressed. */
  const take = useCallback(
    (i: number) => {
      if (room !== "words") {
        go({ room: "words", word: i }, "push");
        return;
      }
      pick(i);
      const page = shell.current;
      const el = body.current;
      if (page && el && el.getBoundingClientRect().top - page.getBoundingClientRect().top > page.clientHeight * 0.7) bring(el, "smooth", 10);
    },
    [room, go, pick, bring],
  );

  // ── reading one work ──────────────────────────────────────────────────────
  const [railLang, setRailLang] = useShelfLanguage(primary);
  const railShelf = say.shelves.find((s) => s.lang === railLang) ?? say.shelves[0];
  // The tabs are the works kept to hand — and the one being read, if it was
  // arrived at by a link and is not among them.
  const tabs = useMemo(
    () => (primary && !works.some((w) => w.id === primary.id) ? [...works, primary] : works),
    [works, primary],
  );

  // On a phone the next work is a stroke across the passage away, as the next
  // card in a pile would be; it comes in from the side it was fetched from.
  const [arrival, setArrival] = useState<{ id: string; from: "next" | "prev" } | null>(null);
  const turn = useCallback(
    (to: "next" | "prev") => {
      if (tabs.length < 2 || !primary) return;
      const i = tabs.findIndex((w) => w.id === primary.id);
      const next = tabs[(i + (to === "next" ? 1 : tabs.length - 1)) % tabs.length];
      setArrival({ id: next.id, from: to });
      read(next.id);
    },
    [tabs, primary, read],
  );
  const swipeRef = useSwipe(turn, reading && tabs.length > 1);

  // The work being read is kept in sight in the rail, which is longer than
  // most screens are tall. By arithmetic: `scrollIntoView` would move the page.
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rail.current;
    const row = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!el || !row) return;
    if (row.offsetTop < el.scrollTop || row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight) {
      el.scrollTop = row.offsetTop - (el.clientHeight - row.offsetHeight) / 2;
    }
  }, [primaryId, activeId, reading]);

  // ── the word, small, wherever the ayah is out of sight ────────────────────
  const word = ctx?.words[inHand - 1] ?? ctx?.cur;
  const lens = room === "words" && word && (
    <div className={styles.lens}>
      <button type="button" className={styles.lensStep} onClick={() => step(-1)} disabled={inHand <= 1} aria-label={t("ulum.prevWord")} title={t("ulum.prevWord")}>
        <Chevron back />
      </button>
      <span className={styles.lensWord}>
        <span className={styles.lensAr} lang="ar" dir="rtl">
          {alone(word.ar)}
        </span>
        <span className={styles.lensEn} dir="auto">
          {word.en}
        </span>
      </span>
      <button type="button" className={styles.lensStep} onClick={() => step(1)} disabled={inHand >= count} aria-label={t("ulum.nextWord")} title={t("ulum.nextWord")}>
        <Chevron />
      </button>
    </div>
  );

  const roomTitle = t(`hall.room.${room}`);
  const contents = (then?: () => void) => (
    <>
      <Contents
        groups={groups}
        active={activeId}
        onGo={(id) => {
          then?.();
          jump(id);
        }}
      />
      <Depth scholar={!place.student} onChange={(deep) => go({ student: !deep })} />
    </>
  );

  const onward = [
    ...(reading || (room === "tafsir" && view === "library")
      ? [{ id: "differ", title: t("hall.differ"), sub: t("hall.differSub"), onGo: () => go({ view: "compare", at: "differ" }, "push") }]
      : []),
    ...(["tafsir", "words", "deep"] as const)
      .filter((r) => r !== room)
      .map((r) => ({ id: r, title: t(`hall.room.${r}`), sub: t(`hall.sub.${r}`), onGo: () => go({ room: r }, "push") })),
  ];

  return (
    <div
      className={`page-shell ${styles.hall}`}
      ref={shell}
      style={{ "--tafsir-scale": scale } as React.CSSProperties}
      data-scroller
      data-hadith-check
    >
      {/* ── where this is, and the way to anywhere else ────────────────── */}
      <div className={styles.dock} ref={dock} data-stuck={stuck || undefined}>
        <div className={styles.dockStart}>
          <Link href={`/read/${surah}/#${verseKey}`} className={styles.back} aria-label={t("tafsir.back")} title={t("tafsir.back")}>
            {arrows.prev}
          </Link>
          <button
            type="button"
            className={styles.place}
            onClick={() => setNavigating(true)}
            aria-haspopup="dialog"
            aria-label={`${surahName}, ${placeLabel}. ${t("goto.open")}`}
            title={t("goto.title")}
          >
            <span className={styles.placeSurah}>{surahName}</span>
            <span className={styles.placeAyah}>
              {num(surah)}:{num(ayah)}
            </span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
        <Segments room={room} onRoom={enter} shown={stuck} />
        <div className={styles.dockEnd}>
          <span className={styles.sizer} role="group" aria-label={t("tafsir.textSize")}>
            <button type="button" onClick={() => resize(-1)} disabled={scale <= 0.86} aria-label={t("tafsir.smaller")}>
              A−
            </button>
            <button type="button" onClick={() => resize(1)} disabled={scale >= 1.59} aria-label={t("tafsir.larger")}>
              A+
            </button>
          </span>
          <span className={styles.steps}>
            <button type="button" className={styles.step} onClick={() => go({ v: prevKey })} disabled={!prevKey} aria-label={t("tafsir.before")} title={t("tafsir.before")}>
              <Chevron back /> <span className={styles.stepKey}>{prevKey}</span>
            </button>
            <button type="button" className={styles.step} onClick={() => go({ v: nextKey })} disabled={!nextKey} aria-label={t("tafsir.after")} title={t("tafsir.after")}>
              <span className={styles.stepKey}>{nextKey}</span> <Chevron />
            </button>
          </span>
        </div>
      </div>

      <AyahStage
        verseKey={verseKey}
        surahName={surahName}
        verse={shown}
        translationId={settings.translationId}
        room={room}
        sel={room === "words" ? inHand : 0}
        onPick={take}
      >
        <Doors room={room} onRoom={enter} innerRef={doors} />
      </AyahStage>

      {/* ── on a phone, what the side of the page would hold ───────────── */}
      {(reading || groups.length > 0) && (
        <div className={styles.second} ref={second} data-wide={comparing || undefined}>
          {reading ? (
            <TafsirTabs
              works={tabs}
              active={primaryId ?? ""}
              onPick={(id) => {
                setArrival(null);
                read(id);
              }}
              choosing={false}
              onChoose={() => go({ view: "library" }, "push")}
            />
          ) : (
            <>
              {lens}
              <button type="button" className={styles.where} onClick={() => setListing(true)} aria-haspopup="dialog" aria-expanded={listing}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 6h16M4 12h10M4 18h13" />
                </svg>
                <span>{activeId ? t(`hall.at.${activeId}`) : t("hall.contents")}</span>
              </button>
            </>
          )}
        </div>
      )}

      <div className={styles.layout} data-side={reading || (room !== "tafsir" && groups.length > 0) || undefined}>
        {/* ── down the side: the library, or what is in the room ─────── */}
        {(reading || room !== "tafsir") && (
          <nav className={styles.rail} aria-label={reading ? t("tafsir.works") : t("hall.contents")}>
            <div className={styles.railInner} ref={rail}>
              {!reading && lens}
              {!reading && contents()}
              {reading && <TafsirLanguages lang={railLang} onLang={setRailLang} />}
              {reading &&
                railShelf?.sections.map((section) => (
                  <div key={section.id} className={styles.railSection}>
                    <div className={styles.railHeading}>{say.section(section)}</div>
                    {section.works.map((w) => {
                      const also = w.lang === "ar" ? say.counterpart(w) : undefined;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          className={`${styles.railRow} ${primaryId === w.id ? styles.railOn : ""}`}
                          onClick={() => read(w.id)}
                          aria-current={primaryId === w.id ? "true" : undefined}
                          title={`${say.name(w)}${say.title(w) ? ` — ${say.title(w)}` : ""}. ${say.credit(w)}. ${say.about(w)}`}
                        >
                          {/* Where a section is one work of each kind, the kind
                              leads: it is the reason the work is on the list. */}
                          {section.lead === "kind" && <span className={styles.railLead}>{say.kind(w)}</span>}
                          <span className={styles.railShort}>
                            {say.short(w)}
                            {also && <span className={styles.railAlso}>{t("tafsir.also", { language: say.language(also.work.lang) })}</span>}
                          </span>
                          {section.lead === "by" && <span className={styles.railBy}>{say.by(w)}</span>}
                        </button>
                      );
                    })}
                  </div>
                ))}
            </div>
          </nav>
        )}

        <section className={styles.body} ref={body} aria-label={roomTitle}>
          {/* ── the three ways of going about the tafsir ─────────────── */}
          {room === "tafsir" && (
            <div className={styles.views} role="tablist" aria-label={t("tafsir.views")}>
              {VIEWS.map((v) => (
                <button key={v.id} type="button" role="tab" aria-selected={view === v.id} className={styles.view} onClick={() => go({ view: v.id }, "push")}>
                  {t(v.label)}
                  {v.id === "compare" && compared.length > 1 && <span className={styles.viewCount}>{compared.length}</span>}
                </button>
              ))}
            </div>
          )}

          {reading && primary && (
            <div className={styles.columns} ref={swipeRef}>
              <div
                key={primary.id}
                style={whoStyle(primary.id.replace(/^app:/, ""))}
                className={`${styles.column} ${arrival?.id === primary.id ? styles[arrival.from === "next" ? "inNext" : "inPrev"] : ""}`}
              >
                <TafsirReading
                  work={primary}
                  verseKey={verseKey}
                  onRange={onRange}
                  alternatives={works.filter((w) => w.id !== primary.id)}
                  onPick={read}
                  // Both of a work's languages, side by side, is a
                  // comparison of two.
                  onBeside={(id) => compare([primary.id, id])}
                />
              </div>
            </div>
          )}

          {comparing && (
            <div className={turningTo ? styles.fading : styles.steady}>
              <div className={ulum.page}>
                <Section id="side">
                  <TafsirCompare verseKey={verseKey} works={compared} onChange={compare} onRead={read} onGo={(v) => go({ v })} />
                </Section>
              </div>
              {ctx && <Mufassirun ctx={ctx} />}
            </div>
          )}

          {room === "tafsir" && view === "library" && (
            <TafsirLibraryView
              verseKey={verseKey}
              active={primaryId}
              kept={shelf}
              compared={compared.map((w) => w.id)}
              onRead={read}
              onCompare={(id) =>
                compare(
                  compared.some((w) => w.id === id) ? compared.map((w) => w.id) : [...compared.map((w) => w.id), id].slice(-MAX_COMPARED),
                )
              }
              onToggle={toggle}
            />
          )}

          {room !== "tafsir" && ctx && (
            <div className={turningTo ? styles.fading : styles.steady} key={`${room}|${verseKey}`}>
              {room === "words" ? (
                <WordsRoom ctx={ctx} jd={jd} wazn={wazn} root={root} cited={cited} lex={place.lex} />
              ) : (
                <DeepRoom ctx={ctx} jd={jd} cited={cited} prevKey={keyBefore(ayah - 1)} nextKey={keyAfter(ayah + 1)} />
              )}
            </div>
          )}
          {studying && !ctx && !comparing && <Silent>{t(failed ? "ulum.unreachable" : "ulum.loading")}</Silent>}

          <Onward items={onward} />
          <footer className={styles.foot}>
            <button type="button" className="btn btn-secondary" onClick={() => go({ v: prevKey })} disabled={!prevKey}>
              {arrows.prev} {prevKey || t("tafsir.beginning")}
            </button>
            <Link href={`/read/${surah}/#${verseKey}`} className="btn btn-ghost">
              {t("tafsir.back")}
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => go({ v: nextKey })} disabled={!nextKey}>
              {nextKey || t("tafsir.end")} {arrows.next}
            </button>
          </footer>
        </section>
      </div>

      {listing && (
        <ContentsSheet title={roomTitle} onClose={closeList}>
          {contents(closeList)}
        </ContentsSheet>
      )}
      {navigating && (
        <Navigator
          surah={surah}
          ayah={ayah}
          onGo={(s, a) => {
            setNavigating(false);
            go({ v: `${s}:${a ?? 1}` });
          }}
          onClose={closeNavigator}
        />
      )}
    </div>
  );
}
