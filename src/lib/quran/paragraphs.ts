import type { Para } from "./types";

/**
 * How a passage of the site's copy of tafsir.app is cut into paragraphs.
 *
 * It is a file of its own, importing nothing, because two sides need the same
 * cut: the page, which sets the paragraphs (`tafsirApp.ts`), and
 * `scripts/build-takhrij.mjs`, which finds the hadith in them and says where
 * each one ends by its paragraph and its place in it. One rule, written once,
 * as `src/lib/sunnah/words.ts` is for the words of a hadith.
 */

/**
 * The works in which a short line opening with an asterisk is a heading. It is
 * not so everywhere, which is why they are named: in al-Ṭabarī such a line is
 * a hemistich of poetry, and in Ibn ʿUthaymīn's transcribed lessons it is
 * whoever is speaking.
 */
const STARRED_HEADINGS = new Set(["mukhtasar", "zad-almaseer", "ibn-alqayyim", "adwaa-albayan"]);

/**
 * A passage is kept as plain text, one paragraph to a line, and none of its
 * words are touched. Two things are done to it, both to the edition's
 * apparatus rather than to the author:
 *
 *   - `(p-١٧)`, which marks where a page of the printed edition begins, is
 *     taken out. It is a place in a book the reader is not holding.
 *   - `[[…]]`, which is the editor's footnote — Shākir's on al-Ṭabarī, a
 *     variant reading on Ibn Kathīr — is left exactly where it stands, still
 *     in its brackets, for the panel to set apart from the author's own words.
 *     See `EDITOR_NOTE` in tafsirApp.ts.
 *
 * And the headings are read out of it. Al-Ṭabarī's own, "القول في تأويل قوله
 * تعالى", opens each of his sections and is set as the heading it is. And in
 * some works the edition marks a heading with an asterisk before it — "* فصل",
 * "* التفسير:" — which is the edition's mark and not the author's word, so the
 * line is set as a heading and the mark left out. See `STARRED_HEADINGS`.
 *
 * This is done as the passage is read, not as it is copied: the copy on disk
 * is exactly what tafsir.app served.
 */
export function paragraphs(text: string, id: string): Para[] {
  const starred = STARRED_HEADINGS.has(id);
  return text
    .replace(/\(p-[\d٠-٩]+\)/g, "")
    // A long footnote runs over several lines. It is one note, and is kept on
    // one line so that cutting the passage into paragraphs does not cut it in
    // two and leave each half looking like the author's own words.
    .replace(/\[\[[\s\S]{0,4000}?\]\]/g, (note) => note.replace(/\s*\n+\s*/g, " "))
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      starred && /^\* (?!\*)/.test(line) && line.length <= 120
        ? { text: line.slice(2), heading: true, rtl: true }
        : { text: line, heading: /^القول في تأويل/.test(line), rtl: true },
    );
}
