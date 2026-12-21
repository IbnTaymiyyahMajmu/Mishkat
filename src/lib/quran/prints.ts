import { useSyncExternalStore } from "react";
import structure from "@/content/structure.json";
import { keptJson } from "./kept";
import type { MessageKey } from "../i18n";

/**
 * The printed muṣḥafs the page view can be.
 *
 * A print is a layout: which word stands on which line of which page. A
 * reader who learned from one knows an ayah by where it sits in it, so each
 * is offered as itself, set from its own publisher's lines, never one print's
 * words poured into another's frame.
 *
 *   - **Madinah, 1421**: the King Fahd Complex's muṣḥaf as it is printed now,
 *     fifteen lines and 604 pages, each page in the Complex's own drawing of
 *     it (one font to a page). The site's page view was this alone.
 *   - **Madinah, 1405**: the Complex's first printing, the same 604 pages in
 *     the older hand.
 *   - **IndoPak, 15 lines** (610 pages) and **IndoPak, 16 lines** (548 pages,
 *     the Taj Company print of India and Pakistan): Nastaʿlīq, with the waqf
 *     lāzim marked, and the spelling of the muṣḥafs of the subcontinent.
 *
 * The thirteen-line IndoPak print of South Africa (Waterval / Taj, 847 pages)
 * is not here. Only QUL (Tarteel) holds its lines, and QUL has not yet said
 * on what terms they may be used: when it does, it is one more entry below
 * and one more source in `pageWords`.
 *
 * The lines of the three that are not the Madinah 1421 are read from
 * Quran.com's own page service at the moment a page is opened, and kept a
 * week as the corpus is (`kept.ts`); none of it is copied into the site.
 */

export type PrintId = "madinah" | "madinah-1405" | "indopak-15" | "indopak-16";

export interface Print {
  id: PrintId;
  /** The print's number at Quran.com's page service. */
  mushaf: number;
  pages: number;
  lines: number;
  /**
   * How its words are drawn: `v2` and `v1` are the Complex's page fonts, a
   * glyph to a word; `indopak` is text in one Nastaʿlīq face.
   */
  drawing: "v2" | "v1" | "indopak";
}

export const PRINTS: Print[] = [
  { id: "madinah", mushaf: 1, pages: 604, lines: 15, drawing: "v2" },
  { id: "madinah-1405", mushaf: 2, pages: 604, lines: 15, drawing: "v1" },
  { id: "indopak-15", mushaf: 6, pages: 610, lines: 15, drawing: "indopak" },
  { id: "indopak-16", mushaf: 7, pages: 548, lines: 16, drawing: "indopak" },
];

export const DEFAULT_PRINT: PrintId = "madinah";

/** What each print is called, and the line under its name, in the site's words. */
export const PRINT_WORDS: Record<PrintId, { name: MessageKey; detail: MessageKey }> = {
  madinah: { name: "print.madinah", detail: "print.madinahDetail" },
  "madinah-1405": { name: "print.madinah1405", detail: "print.madinah1405Detail" },
  "indopak-15": { name: "print.indopak15", detail: "print.indopak15Detail" },
  "indopak-16": { name: "print.indopak16", detail: "print.indopak16Detail" },
};

export function isPrint(value: unknown): value is PrintId {
  return PRINTS.some((p) => p.id === value);
}

export function printOf(id: PrintId): Print {
  return PRINTS.find((p) => p.id === id) ?? PRINTS[0];
}

/** Whether the print is written in the spelling and the hand of the subcontinent. */
export function isIndoPak(id: PrintId): boolean {
  return printOf(id).drawing === "indopak";
}

// ── where its pages begin ───────────────────────────────────────────────────

/**
 * A print's pages, as the ayah each one opens with, counted among the 6,236
 * from 1. The Madinah print's are held (`structure.json`); another's are
 * asked for once and kept.
 */
export interface PageLayout {
  pages: number;
  starts: number[];
}

export const MADINAH_LAYOUT: PageLayout = { pages: 604, starts: structure.page };

/** Quran.com's own page service: the lines of every print it sets. */
export const QDC = "https://api.qurancdn.com/api/qdc/";

/*
 * Every print's pages are asked of the page service, the Madinah print's too.
 * The held table (`structure.json`) is the 1405 printing's paging, and the
 * Madinah print drawn here is the 1421 printing, whose page fonts and lines
 * are its own: the two break twenty-five pages differently (121–123, 145,
 * 532–534, and most of the last juzʾ). Paged by the held table, page 599 was
 * asked for as 98:8–100:9 and drawn in the font of the page that begins at
 * 98:6 — lines from the next page in this page's glyphs. The held table stays
 * the default for questions about pages elsewhere on the site, where a page
 * either way is near enough.
 */
const layouts = new Map<PrintId, PageLayout>();
const asking = new Map<PrintId, Promise<PageLayout>>();
const listeners = new Set<() => void>();

export function loadLayout(id: PrintId): Promise<PageLayout> {
  const held = layouts.get(id);
  if (held) return Promise.resolve(held);
  let p = asking.get(id);
  if (!p) {
    const print = printOf(id);
    p = keptJson<{ pages: { page_number: number; first_verse_id: number }[] }>(
      `${QDC}pages?mushaf=${print.mushaf}`,
      `the pages of the ${id} muṣḥaf`,
    ).then((j) => {
      const starts = [...j.pages].sort((a, b) => a.page_number - b.page_number).map((p) => p.first_verse_id);
      const layout = { pages: starts.length, starts };
      layouts.set(id, layout);
      listeners.forEach((l) => l());
      return layout;
    });
    asking.set(id, p);
    p.catch(() => asking.delete(id));
  }
  return p;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** The print's pages, or null while they are being asked for. */
export function usePrintLayout(id: PrintId): PageLayout | null {
  const layout = useSyncExternalStore(
    subscribe,
    () => layouts.get(id) ?? null,
    () => null,
  );
  if (!layout) void loadLayout(id).catch(() => {});
  return layout;
}

// ── the IndoPak hand ────────────────────────────────────────────────────────

/**
 * The Nastaʿlīq face the IndoPak prints are set in, as Quran.com sets them:
 * read from there when first wanted, like the Complex's page fonts.
 */
export const INDOPAK_FONT_URL = "https://quran.com/fonts/quran/hafs/nastaleeq/indopak/indopak-nastaleeq-waqf-lazim-v4.2.1.woff2";
export const INDOPAK_FAMILY = "mishkat-indopak";

let indopak: Promise<string> | null = null;

export function loadIndoPakFont(): Promise<string> {
  if (indopak) return indopak;
  indopak =
    typeof FontFace === "undefined"
      ? Promise.reject<string>(new Error("no font loading here"))
      : new FontFace(INDOPAK_FAMILY, `url(${INDOPAK_FONT_URL}) format("woff2")`, { display: "swap" }).load().then((face) => {
          document.fonts.add(face);
          return INDOPAK_FAMILY;
        });
  indopak.catch(() => {
    indopak = null;
  });
  return indopak;
}
