import { isArabic, shardOf, wordsOf } from "./words";

/**
 * The site's own copy of sunnah.com, as `scripts/build-sunnah.mjs` leaves it in
 * `public/sunnah`, read and searched in the browser. Nothing here asks
 * sunnah.com anything: the key that fetched the copy never leaves the machine
 * that built it.
 *
 * The apps read it from the site rather than carry it, like the ayah study's
 * shelves (NEXT_PUBLIC_ULUM_ORIGIN, set by their builds).
 */

const LOCAL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sunnah`;
const REMOTE = (process.env.NEXT_PUBLIC_ULUM_ORIGIN ?? "").replace(/\/*$/, "");
const BASE = REMOTE ? `${REMOTE}/sunnah` : LOCAL;

/** Who graded it: `albani`, `darussalam`, or "" where the collection stands as it is (the two Ṣaḥīḥs). */
export type GradeClass = "s" | "w" | "m" | "";
/** [by, English, Arabic, class, "c" where it is al-Albānī's from the open corpus] */
export type Grade = [by: string, en: string, ar: string, cls: GradeClass, from?: "c"];
export type AyahRange = [surah: number, from: number, to: number];
type Row = [c: string, n: string, b: string, ce: string, ca: string, ar: string, en: string, g: Grade[], q: (AyahRange | 0)[], f: AyahRange[]];

export interface Hadith {
  id: number;
  collection: string;
  /** As sunnah.com numbers it: "4474", "8 a", "4452, 4453, 4454". */
  number: string;
  book: string;
  chapterEn: string;
  chapterAr: string;
  ar: string;
  en: string;
  grades: Grade[];
  /** The ayat quoted in the Arabic, in the order its ﴿ ﴾ stand; 0 where the edition did not say which. */
  quran: (AyahRange | 0)[];
  /** The ayat the chapter it is filed in is about. */
  filed: AyahRange[];
}

export interface Collection {
  key: string;
  en: string;
  ar: string;
  first: number;
  count: number;
  /** Who grades its hadith — "albani", "darussalam", "" for the collection itself — and how many. */
  graders: Record<string, number>;
  books: Record<string, [en: string, ar: string]>;
}

export interface SunnahIndex {
  built: string;
  fetched: { oldest: string; newest: string };
  count: number;
  chunk: number;
  maxDf: number;
  shards: { a: number; e: number };
  collections: Collection[];
}

const asked = new Map<string, Promise<unknown>>();
const KEPT = 160;

/**
 * A file of the copy. Most are gzipped to keep the site inside what Pages
 * serves, and are unpacked here — unless a server has already unpacked one
 * on the way, which its first two bytes tell.
 */
export function sunnahFile<T>(rel: string): Promise<T> {
  return load<T>(rel);
}

function load<T>(rel: string): Promise<T> {
  const url = `${BASE}/${rel}`;
  const had = asked.get(url);
  if (had) return had as Promise<T>;
  const asking = fetch(url).then(async (res) => {
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes)) as T;
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text()) as T;
  });
  asked.set(url, asking);
  asking.catch(() => asked.delete(url));
  if (asked.size > KEPT) asked.delete(asked.keys().next().value as string);
  return asking;
}

export const fetchSunnahIndex = () => load<SunnahIndex & { v: number }>("index.json");

/** The hadith by id, each chunk of them asked for once. */
export async function fetchHadith(ids: number[]): Promise<Map<number, Hadith>> {
  const index = await fetchSunnahIndex();
  const chunks = [...new Set(ids.map((id) => Math.floor(id / index.chunk)))];
  const out = new Map<number, Hadith>();
  await Promise.all(
    chunks.map(async (k) => {
      const rows = await load<Row[]>(`t/${k}.json.gz`);
      rows.forEach((r, i) => {
        const id = k * index.chunk + i;
        if (!ids.includes(id)) return;
        out.set(id, { id, collection: r[0], number: r[1], book: r[2], chapterEn: r[3], chapterAr: r[4], ar: r[5], en: r[6], grades: r[7], quran: r[8], filed: r[9] });
      });
    }),
  );
  return out;
}

/** 1 filed under the ayah by the collector, 2 quoting it, 4 brought on it by Ibn Kathīr; added together. */
export const FILED = 1;
export const CITES = 2;
export const TRACED = 4;
export type AyahEntry = [id: number, how: number];

export const fetchAyahHadith = (surah: number) => load<{ surah: number; ayat: AyahEntry[][] }>(`ayah/${surah}.json`);

/**
 * How much is said of every ayah, in one file (scripts/build-sunnah-lit.mjs):
 * for each surah, for each ayah, `h` the hadith of the copy on it, `f` those
 * of them the collectors filed under it or that quote it, and `k` the reports
 * the tafsirs bring on it. What lights the map on /hadith/.
 */
export interface Lit {
  built: string;
  h: number[][];
  f: number[][];
  k: number[][];
}
export const fetchLit = () => load<Lit & { v: number }>("lit.json");

/** The first of a hadith's numbers, with its letter: "8 a" → "8a". */
export const firstNumber = (h: Pick<Hadith, "number">) => h.number.split(/[,،]/)[0].replace(/\s+/g, "");
export const sunnahUrl = (h: Pick<Hadith, "collection" | "number">) => `https://sunnah.com/${h.collection}:${firstNumber(h)}`;

/** Whether a hadith stands under a number as a scholar cites it: "4454" finds "4452, 4453, 4454"; "8" finds "8 a". */
export const hasNumber = (h: Pick<Hadith, "number">, n: string | number) => h.number.split(/[,،]/).some((x) => parseInt(x, 10) === Number(n));

// ── checking a text ─────────────────────────────────────────────────────────

/** How near a hadith held here is to the text the reader brought. */
export type Nearness = "same" | "close" | "some";

export interface Found {
  hadith: Hadith;
  nearness: Nearness;
  /** The words of the reader's text, as `words.ts` gives them, for lighting them in the hadith. */
  words: Set<string>;
  /** How much of what could be matched was: 0–1. */
  strength: number;
}

/** The order the collections are given in, the two Ṣaḥīḥs first; the rest by sunnah.com's order. */
export const RANK = ["bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah", "malik", "ahmad"];
const rankOf = (key: string) => {
  const i = RANK.indexOf(key);
  return i < 0 ? RANK.length : i;
};

const decode = (list: string) => {
  let id = 0;
  return list.split(",").map((step, i) => (id = i ? id + parseInt(step, 36) : parseInt(step, 36)));
};

/**
 * Where a text the reader holds stands among the hadith held here. Each word
 * of it counts for as much as it is rare: «الأعمال بالنيات» says more than «قال
 * رسول الله», which is in a third of them and is not in the index at all. A
 * hadith is near by the larger of two shares: how much of the reader's text
 * it holds, which is the measure when they quote it whole; and how much of
 * itself is in their text, which is the measure when a tafsir quotes it inside
 * a longer passage of its own.
 *
 * Nothing found is not a grading. Many books of hadith are not held at all.
 */
export async function checkText(text: string, limit = 8): Promise<{ found: Found[]; words: number }> {
  const index = await fetchSunnahIndex();
  const arabic = isArabic(text);
  const words = [...new Set(wordsOf(text))];
  const lang = arabic ? "a" : "e";
  const shards = index.shards[lang];
  const files = new Map<number, Promise<Record<string, string>>>();
  for (const w of words) {
    const k = shardOf(w, shards);
    if (!files.has(k)) files.set(k, load<Record<string, string>>(`ix/${lang}${k}.json.gz`));
  }
  const score = new Map<number, number>();
  const weight = new Map<string, number>();
  let possible = 0;
  for (const w of words) {
    const list = (await files.get(shardOf(w, shards))!)[w];
    if (!list) continue;
    const ids = decode(list);
    const idf = Math.log(index.count / ids.length);
    weight.set(w, idf);
    possible += idf;
    for (const id of ids) score.set(id, (score.get(id) ?? 0) + idf);
  }
  if (!possible) return { found: [], words: words.length };

  const top = [...score]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit * 3)
    .map(([id]) => id);
  const held = await fetchHadith(top);
  const asked = new Set(words);
  const found: Found[] = [];
  for (const id of top) {
    const h = held.get(id);
    if (!h) continue;
    const own = [...new Set(wordsOf(arabic ? h.ar : h.en))];
    const ofText = (score.get(id) ?? 0) / possible;
    const ofHadith = own.length ? own.filter((w) => asked.has(w)).length / own.length : 0;
    const strength = Math.max(ofText, ofHadith * 0.95);
    const shared = own.filter((w) => weight.has(w)).length;
    if (shared < 3 || strength < 0.28) continue;
    found.push({ hadith: h, words: asked, strength, nearness: strength >= 0.7 ? "same" : strength >= 0.45 ? "close" : "some" });
  }
  found.sort((a, b) => b.strength - a.strength || rankOf(a.hadith.collection) - rankOf(b.hadith.collection));
  return { found: found.slice(0, limit), words: words.length };
}

/** Whether a word of a hadith's text is one of the reader's, for lighting it: cut by the same rule. */
export function isAsked(word: string, asked: Set<string>): boolean {
  return wordsOf(word).some((w) => asked.has(w));
}
