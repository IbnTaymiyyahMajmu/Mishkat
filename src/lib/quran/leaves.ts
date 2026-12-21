import type { MushafPage, PageLine } from "./pages";
import { SURAH_NAMES } from "./surahNames";

/**
 * The muṣḥaf a surah to a leaf.
 *
 * A printed page ends where its fifteenth line ends, and the short surahs of
 * the last juzʾ fall wherever that leaves them: al-ʿĀdiyāt opens at the foot
 * of page 599, its name, its basmala and two lines, and goes on overleaf. On a
 * screen, which shows one page at a time, that is a surah cut off halfway.
 *
 * So the page view, unless asked for the pages as printed, turns *leaves*
 * rather than pages. A leaf is made of the printed lines, every word on the
 * line it is printed on, regathered by two rules:
 *
 *   - every surah begins a leaf of its own; and
 *   - a surah that runs over a page but would fit on one is gathered onto
 *     one leaf — and so is a name band left alone at the foot of a page.
 *
 * Nothing else moves. A long surah turns where the print turns, so its pages
 * are still the pages a ḥāfiẓ knows; a short one stands whole, alone, with its
 * name over it. The printed page each line comes from is kept, and drawn in
 * its own page's font (each page of the Madinah print is a font of its own),
 * and where a leaf crosses from one printed page to the next the seam is
 * marked with the number of the page.
 *
 * A leaf is found from the page it starts on and the surah: `?p=599&s=100`.
 * Working it out needs at most the pages either side, which the view has
 * already asked for, as it asks for the pages ahead of the reader.
 */

/** The lines of one surah on one printed page. */
export interface Segment {
  page: number;
  surah: number;
  lines: PageLine[];
  /** How many of them are lines of the text, not its name or basmala. */
  text: number;
}

export interface Leaf {
  /** One segment, or two of one surah from facing pages. */
  parts: Segment[];
}

export interface LeafAt {
  page: number;
  surah: number;
}

export const leafKey = (at: LeafAt) => `${at.page}:${at.surah}`;

const surahOf = (key: string) => Number(key.split(":")[0]);

/**
 * A page cut into its surahs. A name band belongs to the surah it names; a
 * basmala to the surah whose name stands over it, or, at the head of a page
 * whose name was left at the foot of the one before, to the text under it.
 * A line left empty is dropped. `whole` keeps the page as one segment, lines
 * and all: the first two pages of the Madinah print stand in a frame.
 */
export function segmentsOf(data: MushafPage, whole = false): Segment[] {
  if (whole) {
    const first = data.lines.find((l) => l.kind === "words");
    const surah = first?.kind === "words" ? surahOf(first.words[0].key) : 1;
    return [{ page: data.page, surah, lines: data.lines, text: data.lines.filter((l) => l.kind === "words").length }];
  }
  const owners = data.lines.map((line, i): number | null => {
    if (line.kind === "words") return line.words.length ? surahOf(line.words[0].key) : null;
    if (line.kind === "name") return line.surah;
    if (line.kind === "basmala") {
      for (let j = i - 1; j >= 0; j--) {
        const before = data.lines[j];
        if (before.kind === "name") return before.surah;
        if (before.kind === "words") break;
      }
      for (let j = i + 1; j < data.lines.length; j++) {
        const after = data.lines[j];
        if (after.kind === "words" && after.words.length) return surahOf(after.words[0].key);
      }
    }
    return null;
  });
  const out: Segment[] = [];
  data.lines.forEach((line, i) => {
    const surah = owners[i];
    if (surah === null) return;
    const last = out[out.length - 1];
    const seg = last && last.surah === surah ? last : (out[out.push({ page: data.page, surah, lines: [], text: 0 }) - 1] as Segment);
    seg.lines.push(line);
    if (line.kind === "words") seg.text += 1;
  });
  return out;
}

/** Whether a surah's lines on two facing pages are set as one leaf. */
function joined(a: Segment | undefined, b: Segment | undefined, room: number): boolean {
  if (!a || !b || a.surah !== b.surah || b.page !== a.page + 1) return false;
  // A name band, or a name and its basmala, left alone at the foot of a page
  // always goes over with its surah; otherwise, only what fits on one page.
  return a.text === 0 || a.lines.length + b.lines.length <= room;
}

export type PageSource = (page: number) => Segment[] | null | undefined;

/**
 * The leaf that holds a surah's lines on a page, or null while a page it
 * needs is still to come. A surah not on that page at all is taken to mean
 * the page's first.
 */
export function leafAt(at: LeafAt, pages: PageSource, total: number, room: number): Leaf | null {
  const here = pages(at.page);
  if (!here) return null;
  if (!here.length) return { parts: [] };
  const i = Math.max(0, here.findIndex((s) => s.surah === at.surah));
  const cur = here[i];
  if (i === 0 && at.page > 1) {
    const before = pages(at.page - 1);
    if (before === undefined || before === null) return null;
    const prev = before[before.length - 1];
    if (joined(prev, cur, room)) return { parts: [prev, cur] };
  }
  if (i === here.length - 1 && at.page < total) {
    const after = pages(at.page + 1);
    if (after === undefined || after === null) return null;
    const next = after[0];
    if (joined(cur, next, room)) return { parts: [cur, next] };
  }
  return { parts: [cur] };
}

/** Whether a segment holds the first of its surah: its name, or its first ayah. */
const opensSurah = (seg: Segment) =>
  seg.lines.some((l) => l.kind === "name" || (l.kind === "words" && l.words.some((w) => w.key === `${seg.surah}:1`)));

/** Whether a segment holds the last ayah of its surah. */
const closesSurah = (seg: Segment) => {
  const last = `${seg.surah}:${SURAH_NAMES[seg.surah - 1]?.ayat}`;
  return seg.lines.some((l) => l.kind === "words" && l.words.some((w) => w.key === last));
};

/**
 * Where the leaf after this one begins, or null at the end of the muṣḥaf.
 * Asked of the leaf's own pages alone: what opens the next page is known from
 * whether this one closed its surah.
 */
export function nextAt(leaf: Leaf, pages: PageSource, total: number): LeafAt | null {
  const last = leaf.parts[leaf.parts.length - 1];
  if (!last) return null;
  const on = pages(last.page) ?? [];
  const i = on.findIndex((s) => s.surah === last.surah);
  if (i >= 0 && i < on.length - 1) return { page: last.page, surah: on[i + 1].surah };
  if (last.page >= total) return null;
  return { page: last.page + 1, surah: closesSurah(last) ? last.surah + 1 : last.surah };
}

/** Where the leaf before this one begins, or null at the start. */
export function prevAt(leaf: Leaf, pages: PageSource): LeafAt | null {
  const first = leaf.parts[0];
  if (!first) return null;
  const on = pages(first.page) ?? [];
  const i = on.findIndex((s) => s.surah === first.surah);
  if (i > 0) return { page: first.page, surah: on[i - 1].surah };
  if (first.page <= 1) return null;
  return { page: first.page - 1, surah: opensSurah(first) ? first.surah - 1 : first.surah };
}

/** The ayat a leaf holds, as keys in order. */
export function ayatOfLeaf(leaf: Leaf): string[] {
  const keys: string[] = [];
  for (const part of leaf.parts)
    for (const line of part.lines)
      if (line.kind === "words") for (const w of line.words) if (keys[keys.length - 1] !== w.key) keys.push(w.key);
  return keys;
}
