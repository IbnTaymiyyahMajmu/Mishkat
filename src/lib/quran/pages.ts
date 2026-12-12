import structure from "@/content/structure.json";
import { ayahIndex, ayahKey } from "../store/reading";
import { fetchMushafPage, fetchPrintPage, pageFontUrl } from "./api";
import { MADINAH_LAYOUT, loadIndoPakFont, printOf, type PageLayout, type PrintId } from "./prints";
import { SURAH_NAMES } from "./surahNames";
import type { Verse } from "./types";

/**
 * The muṣḥaf as it is printed: 604 pages, fifteen lines to a page.
 *
 * The rest of the site sets the Qurʾān as text that runs to the width of the
 * screen. A printed muṣḥaf does not run: the Madīnah muṣḥaf has the same words
 * on the same line of the same page in every copy, and a reader who learned
 * from one knows an ayah by where it sits — top of a left-hand page, three
 * lines up from the foot. That is lost the moment the text reflows. This file
 * is what the page view needs to put it back: which ayat a page holds, which
 * line each word is on, and the page's own font.
 *
 * The King Fahd Complex drew the muṣḥaf a page at a time, and the fonts are
 * its drawing: one font to a page, each word a single glyph, spaced so that a
 * line set from them is exactly the printed line. The Quran Foundation serves
 * them, a file to a page, and its terms allow them to be kept; they are
 * credited where the site lists its sources.
 *
 * Where the divisions fall — each page, each quarter of a ḥizb — is already
 * held (`structure.json`), so finding the page of an ayah asks nobody.
 */

export const PAGES = 604;
export const LINES = 15;

/** Which part of a division an ayah falls in, from 1: the last part to begin at or before it. */
function partAt(starts: number[], index: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/*
 * Every question below about pages is asked of a print's own pages, the
 * Madinah print's when no other is named. See `prints.ts`.
 */

/** The page an ayah is on: "2:255" → 42. */
export function pageOf(key: string, layout: PageLayout = MADINAH_LAYOUT): number {
  const index = ayahIndex(key);
  return index ? partAt(layout.starts, index) : 1;
}

/** The first ayah of a page, as a key. */
export function pageStart(page: number, layout: PageLayout = MADINAH_LAYOUT): string {
  return ayahKey(layout.starts[Math.min(layout.pages, Math.max(1, page)) - 1]);
}

export interface Place {
  juz: number;
  /** The ḥizb, of sixty. */
  hizb: number;
  /** The quarter of that ḥizb the page opens in, 1 to 4. */
  quarter: number;
  /** The surahs with an ayah on the page, in order. */
  surahs: number[];
}

/** Where a page stands in the muṣḥaf's own divisions. */
export function placeOf(page: number, layout: PageLayout = MADINAH_LAYOUT): Place {
  const from = layout.starts[page - 1] ?? 1;
  const to = (layout.starts[page] ?? 6237) - 1;
  const rub = partAt(structure.rub, from);
  const first = partAt(structure.surah, from);
  const last = partAt(structure.surah, to);
  return {
    juz: partAt(structure.juz, from),
    hizb: Math.ceil(rub / 4),
    quarter: ((rub - 1) % 4) + 1,
    surahs: Array.from({ length: last - first + 1 }, (_, i) => first + i),
  };
}

/** The page each surah opens on. */
export function surahPage(surah: number, layout: PageLayout = MADINAH_LAYOUT): number {
  return partAt(layout.starts, structure.surah[surah - 1]);
}

/** The page a quarter of a ḥizb opens on, the quarters counted 1 to 240. */
export function rubPage(rub: number, layout: PageLayout = MADINAH_LAYOUT): number {
  return partAt(layout.starts, structure.rub[rub - 1]);
}

/** The ayah a quarter opens at, as a key. */
export function rubStart(rub: number): string {
  return ayahKey(structure.rub[rub - 1]);
}

/** Every ayah on a page, by its place among the 6,236. */
export function ayatOn(page: number, layout: PageLayout = MADINAH_LAYOUT): number[] {
  const from = layout.starts[page - 1] ?? 1;
  const to = (layout.starts[page] ?? 6237) - 1;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

// ── the lines ───────────────────────────────────────────────────────────────

export interface PageWord {
  /** The ayah it belongs to. */
  key: string;
  /** The glyph of the page's font that draws it. */
  glyph: string;
  /** The word as text, for when the font cannot be had, and for a screen reader. */
  text: string;
  /** The mark that closes an ayah rather than a word of it. */
  end: boolean;
}

export type PageLine =
  | { kind: "words"; words: PageWord[] }
  /** The band a surah's name is written in. */
  | { kind: "name"; surah: number }
  | { kind: "basmala" }
  | { kind: "empty" };

/**
 * A page as its lines.
 *
 * The corpus says which line each word is on and says nothing of the lines
 * that hold no word: the band with a surah's name in it, and the basmala
 * under it. They are the lines left over. A surah that opens on a page leaves
 * two before its first line — its name, then the basmala — or one, where
 * there is no basmala to write (at-Tawbah, and al-Fātiḥah, whose first ayah it
 * is). And a page can end on a name whose surah begins overleaf: the name on
 * its last line, the basmala on the first line of the next.
 */
export function pageLines(verses: Verse[], page: number, printId: PrintId = "madinah"): PageLine[] {
  const print = printOf(printId);
  // The first two pages of the Madinah print are set in a frame of their own,
  // with fewer lines; the others number those pages' lines as they number any.
  const count = print.drawing === "v2" && page <= 2 ? 8 : print.lines;
  const lines: PageLine[] = Array.from({ length: count }, () => ({ kind: "empty" }));
  /** For each surah that opens here, the line its first word is on. */
  const opens = new Map<number, number>();

  for (const verse of verses) {
    const [surah] = verse.verse_key.split(":").map(Number);
    for (const word of verse.words ?? []) {
      const at = word.line_number ?? 0;
      if (at < 1 || at > count) continue;
      const line = lines[at - 1];
      const row = line.kind === "words" ? line : (lines[at - 1] = { kind: "words", words: [] });
      const end = word.char_type_name === "end";
      row.words.push({
        key: verse.verse_key,
        // The IndoPak hand is text, and its ayah's end is drawn as a number in
        // a ring, as on the printed page, rather than as the font's digit.
        glyph: print.drawing === "v2" ? (word.code_v2 ?? "") : print.drawing === "v1" ? (word.code_v1 ?? "") : end ? "" : (word.text_indopak ?? ""),
        text: (print.drawing === "indopak" ? word.text_indopak : word.text_uthmani) ?? word.text ?? "",
        end,
      });
      if (verse.verse_number === 1 && !opens.has(surah)) opens.set(surah, at);
    }
  }

  const free = (at: number) => at >= 1 && at <= count && lines[at - 1].kind === "empty";
  const basmala = (surah: number) => surah !== 1 && surah !== 9;

  for (const [surah, at] of opens) {
    if (basmala(surah) && free(at - 1)) {
      lines[at - 2] = { kind: "basmala" };
      if (free(at - 2)) lines[at - 3] = { kind: "name", surah };
    } else if (free(at - 1)) {
      lines[at - 2] = { kind: "name", surah };
    }
  }

  // What is still empty at the foot belongs to the surah that opens overleaf.
  const last = verses[verses.length - 1];
  if (last) {
    const [surah, ayah] = last.verse_key.split(":").map(Number);
    const next = surah + 1;
    if (ayah === SURAH_NAMES[surah - 1].ayat && next <= 114) {
      const foot = lines.map((l) => l.kind).lastIndexOf("words") + 1;
      if (foot < count) lines[foot] = { kind: "name", surah: next };
      if (foot + 1 < count && basmala(next)) lines[foot + 1] = { kind: "basmala" };
    }
  }
  // The opening pages of the other prints stand their few lines low on the
  // page, under ornament this view does not draw: they are brought up.
  if (print.drawing !== "v2" && page <= 2) {
    const first = lines.findIndex((l) => l.kind !== "empty");
    if (first > 0) return lines.slice(first);
  }
  return lines;
}

// ── asking for a page ───────────────────────────────────────────────────────

export interface MushafPage {
  page: number;
  lines: PageLine[];
  /** How many words it holds, the marks at the ends of ayat not counted. */
  words: number;
}

export async function loadPage(page: number, printId: PrintId = "madinah"): Promise<MushafPage> {
  const print = printOf(printId);
  const verses = print.id === "madinah" ? await fetchMushafPage(page) : await fetchPrintPage(page, print.mushaf, print.drawing);
  const lines = pageLines(verses, page, printId);
  let words = 0;
  for (const line of lines) if (line.kind === "words") words += line.words.filter((w) => !w.end).length;
  return { page, lines, words };
}

/** Fonts asked for already, by page and drawing: the asking is kept, so a page turned back to waits on nothing. */
const fonts = new Map<string, Promise<string>>();

/**
 * Whether this browser draws a font whose letters carry their own colours,
 * as the tajweed pages' fonts do (COLRv1). One that does not would draw
 * their letters without the colours, or not at all, so it is given the
 * plain pages.
 */
export function colourPagesDrawn(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("font-tech(color-COLRv1)");
}

/**
 * The page's own font, made ready, and the name to set its lines in.
 *
 * It rejects where the font cannot be had — offline, or a browser with no
 * font loading — and the page is then set from the words as text.
 *
 * `tajweed` asks for the page as the tajweed muṣḥaf prints it. Its letters
 * are the same glyphs at the same places, so the lines are laid out from
 * the same data; only the drawing differs.
 */
export function loadPageFont(page: number, tajweed = false, printId: PrintId = "madinah"): Promise<string> {
  const drawing = printOf(printId).drawing;
  // The IndoPak prints are one face for every page.
  if (drawing === "indopak") return loadIndoPakFont();
  const v1 = drawing === "v1";
  const family = v1 ? `mushaf-v1-p${page}` : tajweed ? `mushaf-tj-p${page}` : `mushaf-p${page}`;
  const asked = fonts.get(family);
  if (asked) return asked;
  const asking =
    typeof FontFace === "undefined"
      ? Promise.reject<string>(new Error("no font loading here"))
      : new FontFace(family, `url(${pageFontUrl(page, !v1 && tajweed, v1)}) format("woff2")`, { display: "block" }).load().then((face) => {
          document.fonts.add(face);
          return family;
        });
  fonts.set(family, asking);
  // A failure is forgotten, so the page asks again the next time it is turned to.
  asking.catch(() => fonts.delete(family));
  return asking;
}
