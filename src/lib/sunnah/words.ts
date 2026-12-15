/**
 * The words a hadith is found by.
 *
 * The same text arrives in many spellings. A tafsir quotes «قال رسول الله ﷺ:
 * إنما الأعمال بالنيات» with the vowels its editor put on it or none; sunnah.com
 * has «إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ», fully voweled, its hamzas seated as its
 * edition seats them. So a word is reduced to the letters every spelling
 * agrees on: no vowels and no tatweel, every alif one alif, alif maqṣūra a yāʾ,
 * tāʾ marbūṭa a hāʾ, a hamza on its seat the seat alone. The long vowels stay,
 * which is what keeps قال apart from قيل and قول; the ayah study's `skeleton`
 * drops them, because it matches the Qurʾān's own spelling, and is too loose
 * for finding one report among fifty thousand.
 *
 * English is lowercased, its accents and possessives dropped, so that "Abū
 * Hurayra's" and "Abu Hurayra" are the same two words.
 *
 * `scripts/build-sunnah.mjs` imports this file to build the index, and the
 * page imports it to read the index, so both sides cut a text into the same
 * words: one rule, written once.
 */

const ch = (code: number) => String.fromCharCode(code);
const span = (a: number, b: number) => `${ch(a)}-${ch(b)}`;

/** Vowels, Qurʾānic marks, the dagger alif, and tatweel. */
const MARKS = new RegExp(`[${span(0x0610, 0x061a)}${span(0x064b, 0x065f)}${ch(0x0670)}${span(0x06d6, 0x06ed)}${ch(0x0640)}]`, "g");
const ALIFS = new RegExp(`[${ch(0x0622)}${ch(0x0623)}${ch(0x0625)}${ch(0x0671)}]`, "g");
const NOT_ARABIC = new RegExp(`[^${span(0x0621, 0x064a)}]+`, "g");
const HAMZA = ch(0x0621);
const ALIF = ch(0x0627);
const YA = ch(0x064a);
const MAQSURA = ch(0x0649);
const FARSI_YA = ch(0x06cc);
const MARBUTA = ch(0x0629);
const HA = ch(0x0647);
const WAW_HAMZA = ch(0x0624);
const WAW = ch(0x0648);
const YA_HAMZA = ch(0x0626);
const FARSI_KAF = ch(0x06a9);
const KAF = ch(0x0643);

/** Accents, once NFD has taken them off their letters. */
const COMBINING = new RegExp(`[${span(0x0300, 0x036f)}]`, "g");

/** Whether a text is written in Arabic letters. */
const ARABIC_LETTER = new RegExp(`[${span(0x0621, 0x064a)}]`);
export const isArabic = (text: string) => ARABIC_LETTER.test(text);

/** One Arabic word, as every spelling of it agrees. */
export function arabicWord(word: string): string {
  return word
    .replace(MARKS, "")
    .replace(ALIFS, ALIF)
    .replaceAll(MAQSURA, YA)
    .replaceAll(FARSI_YA, YA)
    .replaceAll(MARBUTA, HA)
    .replaceAll(WAW_HAMZA, WAW)
    .replaceAll(YA_HAMZA, YA)
    .replaceAll(FARSI_KAF, KAF)
    .replaceAll(HAMZA, "");
}

/** The words of an Arabic text, in order, each as `arabicWord` gives it. */
export function arabicWords(text: string): string[] {
  return text
    .replace(MARKS, "")
    .split(NOT_ARABIC)
    .map(arabicWord)
    .filter((w) => w.length >= 2);
}

/** The words of an English text, in order. */
export function englishWords(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(COMBINING, "")
    .toLowerCase()
    .replace(/[’‘`ʿʾ]/g, "'")
    .replace(/'s\b/g, "")
    .replace(/'/g, "")
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3);
}

/** The words of either, by the script it is written in. */
export const wordsOf = (text: string) => (isArabic(text) ? arabicWords(text) : englishWords(text));

/** Which file of the index holds a word: FNV-1a, so the build and the page agree. */
export function shardOf(word: string, shards: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % shards;
}
