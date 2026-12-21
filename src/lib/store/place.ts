"use client";

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { pageOf } from "../quran/pages";

/**
 * The place the reader was reading, kept so they can be taken back to it.
 *
 * A thumb brushes the edge of the page and the muṣḥaf is three pages on; a
 * tap meant for an ayah lands on the index and opens another surah; a link in
 * a tafsir leads away. The reader looks up and does not know how to get back.
 * `lastRead` is no help: it has already followed them to where they landed.
 *
 * So the reading views say where the reader is (`useHere`), and this keeps an
 * *anchor*: the place they have been reading. Reading on moves the anchor with
 * them — the next page, the next few ayat, the same ayat in another view are
 * all still "here". A jump further than a page from it leaves the anchor
 * behind, and the way back to it is offered (ReturnLamp.tsx), until they
 * return, wave it away, or stay where they landed long enough to mean it.
 * Leaving the reading views altogether — for a tafsir, a hadith, Settings —
 * offers the way back too, and there it waits until it is used or dismissed.
 *
 * Kept for the session, not for good: tomorrow's reading starts from
 * "continue reading", not from a place left yesterday.
 */

export type View = "page" | "mushaf" | "study";

export interface Place {
  view: View;
  /** Where to go to be back: the page with its leaf, or the surah at the ayah. */
  href: string;
  /** The first and last ayah in sight, as keys. */
  from: string;
  to: string;
  /** For the page view: the printed page, to name the place by. */
  page?: number;
}

interface State {
  here: Place | null;
  anchor: Place | null;
  /** The reader is somewhere other than the anchor. */
  away: boolean;
}

const KEY = "mishkat.place.v1";
/** How long a reader stays where they landed before it is taken as meant. */
const ADOPT_MS = 20_000;

let state: State = { here: null, anchor: null, away: false };
const listeners = new Set<() => void>();
let adopting: ReturnType<typeof setTimeout> | null = null;
let restored = false;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  try {
    if (state.anchor) sessionStorage.setItem(KEY, JSON.stringify(state.anchor));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* a private window refuses; the anchor lives as long as the page does */
  }
  listeners.forEach((l) => l());
}

function restore() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  try {
    const raw = sessionStorage.getItem(KEY);
    const kept = raw ? (JSON.parse(raw) as Place) : null;
    if (kept && typeof kept.href === "string" && typeof kept.from === "string") state = { ...state, anchor: kept };
  } catch {
    /* nothing kept */
  }
}

/** How many printed pages apart two places are; 0 where they share one. */
function pagesApart(a: Place, b: Place): number {
  const [a0, a1] = [pageOf(a.from), pageOf(a.to)];
  const [b0, b1] = [pageOf(b.from), pageOf(b.to)];
  return Math.max(0, b0 - a1, a0 - b1);
}

const near = (a: Place, b: Place) => pagesApart(a, b) <= 1;

function stopAdopting() {
  if (adopting) clearTimeout(adopting);
  adopting = null;
}

/** A reading view says where the reader now is; null, that they have left it. */
export function reportHere(place: Place | null) {
  restore();
  // Looking about where they landed — the next leaf, the one before — is
  // still staying there: the count towards meaning it goes on.
  const looking = !!place && state.away && !!state.here && near(place, state.here) && adopting !== null;
  if (!looking) stopAdopting();
  if (!place) {
    set({ here: null, away: !!state.anchor });
    return;
  }
  if (!state.anchor || near(place, state.anchor)) {
    set({ here: place, anchor: place, away: false });
    return;
  }
  set({ here: place, away: true });
  if (looking) return;
  // Staying where they landed is choosing it.
  adopting = setTimeout(() => {
    adopting = null;
    if (state.here && state.away) set({ anchor: state.here, away: false });
  }, ADOPT_MS);
}

/**
 * To an ayah in the view already open. Drawn, it is scrolled to; not drawn
 * yet — a long surah is drawn as it is read — the address's hash is moved, and
 * the view's own handling of a deep link fetches and finds it. (The router's
 * push to the same page with a new hash fires no `hashchange`, so it would do
 * nothing at all.)
 */
export function bringIntoView(key: string, block: ScrollLogicalPosition = "center") {
  const el = document.querySelector(`[data-key="${CSS.escape(key)}"], [data-verse="${CSS.escape(key)}"]`);
  if (el) el.scrollIntoView({ block, behavior: "smooth" });
  else if (window.location.hash === `#${key}`) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else window.location.hash = key;
}

/** "Not now": the place they are in becomes the place, and nothing is offered. */
export function dismissReturn() {
  stopAdopting();
  set({ anchor: state.here, away: false });
}

function subscribe(listener: () => void) {
  restore();
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const snapshot = () => state;
const EMPTY: State = { here: null, anchor: null, away: false };
const serverSnapshot = () => EMPTY;

export function usePlace(): State {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/**
 * Called by a reading view with where the reader is, as often as it likes:
 * only a change of place is reported. Leaving the view reports that they left.
 */
export function useHere(place: Place | null) {
  const id = place ? `${place.view}|${place.href}|${place.from}|${place.to}` : "";
  useEffect(() => {
    if (!place) return;
    reportHere(place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => () => reportHere(null), []);
}

/**
 * Where the reader is in a view that scrolls: the ayat in sight, reported
 * once the page has come to rest. Read only after a pause, so a fling down
 * al-Baqarah is one move — a jump the way back is offered from — and not a
 * hundred small steps the anchor would follow.
 */
export function useHereByScroll(
  bodyRef: RefObject<HTMLElement | null>,
  attr: string,
  view: View,
  hrefFor: (key: string) => string,
  ready: boolean,
) {
  const hrefRef = useRef(hrefFor);
  useEffect(() => {
    hrefRef.current = hrefFor;
  });
  useEffect(() => {
    if (!ready) return;
    let rest: ReturnType<typeof setTimeout> | null = null;
    const read = () => {
      const body = bodyRef.current;
      if (!body) return;
      const top = 90;
      const bottom = window.innerHeight;
      let from = "";
      let to = "";
      for (const el of body.querySelectorAll<HTMLElement>(`[${attr}]`)) {
        const box = el.getBoundingClientRect();
        if (box.bottom < top) continue;
        if (box.top > bottom) break;
        const key = el.getAttribute(attr) ?? "";
        if (!from) from = key;
        to = key;
      }
      if (from) reportHere({ view, href: hrefRef.current(from), from, to });
    };
    const onScroll = () => {
      if (rest) clearTimeout(rest);
      rest = setTimeout(read, 1200);
    };
    // Scrolls happen in whichever region holds the view; caught on the way down.
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    rest = setTimeout(read, 1200);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      if (rest) clearTimeout(rest);
    };
  }, [bodyRef, attr, view, ready]);
  useEffect(() => () => reportHere(null), []);
}
