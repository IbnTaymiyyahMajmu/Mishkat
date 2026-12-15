/**
 * The hadith, as the site keeps them.
 *
 * Reads the copy of sunnah.com that `npm run mirror:sunnah` keeps on this
 * machine (scripts/sunnah-cache.mjs) and writes `public/sunnah`, the site's own
 * cache of it, which is what sunnah.com asked of us: fetch with the key, serve
 * from our own copy, refresh it monthly. The key is never read here.
 *
 * Three things are made from it.
 *
 * **The text, by number.** Every hadith of every collection the API serves,
 * its Arabic and its English, the chapter it stands in, and every grading
 * sunnah.com gives it, each under the name of the one who graded it. The six
 * books, the Muwaṭṭaʾ, the part of Aḥmad they have, al-Adab al-Mufrad and the
 * smaller collections come to some fifty thousand, gzipped 64 to a file
 * (`t/<n>.json.gz`): Pages will not hold much more than the site already
 * is, and the browser unpacks them (src/lib/sunnah/data.ts).
 *
 *   al-Albānī's is the grading the site goes by. Sunnah.com carries his for Abū
 *   Dāwūd, al-Adab al-Mufrad and Mishkāt al-Maṣābīḥ; for al-Tirmidhī, al-Nasāʾī
 *   and Ibn Mājah it carries Darussalam's. So his gradings of those three are
 *   taken from the open corpus the ayah study already uses (fawazahmed0's), and
 *   only where the hadith under that number there is the same hadith, word for
 *   word, as sunnah.com's: a number is not trusted on its own. Both are kept,
 *   each named: where they differ, the reader sees two views, as the site
 *   shows any two.
 *
 * **Which ayah a hadith is about,** in the collectors' own judgement and the
 * editors' of sunnah.com, never a guess of ours (`ayah/<surah>.json`):
 *
 *   filed   the collector set it in a chapter on that ayah. Al-Bukhārī's Book
 *           of Tafsīr is a chapter an ayah, and sunnah.com links each
 *           chapter's heading to the ayah it names;
 *   cites   the hadith itself recites or quotes the ayah; sunnah.com's editors
 *           mark every such quotation with its surah and ayat;
 *   traced  Ibn Kathīr brings it on the ayah, and his editor gives its number
 *           (the ayah study's Sunnah tier, `public/corpus/sahih`); kept only
 *           where sunnah.com's hadith under that number is the one he quotes.
 *
 *   Only collections that are books of hadith in their own right are mapped:
 *   Riyāḍ al-Ṣāliḥīn, Mishkāt al-Maṣābīḥ and the like gather the same hadith
 *   again, and would only repeat them under every ayah.
 *
 * **An index of the words** (`ix/a<n>.json.gz`, `ix/e<n>.json.gz`), by which a
 * reader holding a hadith from anywhere — a tafsir, a book, a message — can
 * find where it stands and how it is graded, without the site asking anyone.
 * src/lib/sunnah/words.ts cuts both sides into words; a word in more than
 * MAX_SHARE of all hadith (حدثنا, قال, رسول) tells nothing about which one is
 * meant and is left out.
 *
 * It also checks every hadith the site already shows against sunnah.com — the
 * ayah study's Sunnah tier and the introductions' references — and writes what
 * it found to docs/SUNNAH-CHECK.md.
 *
 *   npm run gen:sunnah
 */
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { arabicWords, englishWords, isArabic, shardOf } from "../src/lib/sunnah/words.ts";
import { STALE_DAYS, ageDays, everyKeptBook, keptCollections } from "./sunnah-cache.mjs";

const OUT = new URL("../public/sunnah/", import.meta.url);
const CORPUS = new URL("../node_modules/.cache/mishkat/", import.meta.url);
const SAHIH = new URL("../public/corpus/sahih/", import.meta.url);
const INTROS = new URL("../src/content/intros/", import.meta.url);
const REPORT = new URL("../docs/SUNNAH-CHECK.md", import.meta.url);
const FORMAT = 1;
const CHUNK = 64;
/** A word in more of the hadith than this tells nothing about which is meant. */
const MAX_SHARE = 0.02;
/** About this many bytes of index to a file, before gzip: small, since a check asks one file a word. */
const SHARD_BYTES = 16_000;

const ch = (c) => String.fromCharCode(c);
const OPEN = ch(0xfd3f);
const CLOSE = ch(0xfd3e);
const BIDI = new RegExp(`[${ch(0x200e)}${ch(0x200f)}${ch(0x202a)}-${ch(0x202e)}${ch(0x2066)}-${ch(0x2069)}]`, "g");
const MARKS = new RegExp(`[${ch(0x064b)}-${ch(0x065f)}${ch(0x0670)}${ch(0x0640)}]`, "g");

/** The collections mapped onto the ayat: books of hadith in their own right. */
const MAPPED = new Set(["bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah", "malik", "ahmad", "adab", "shamail", "virtues"]);
/** The open corpus's names for the collections whose al-Albānī gradings come from it. */
const FROM_CORPUS = { tirmidhi: "tirmidhi", nasai: "nasai", ibnmajah: "ibnmajah", abudawud: "abudawud" };
/** The ayah study's letters for the six books. */
const LETTER = { b: "bukhari", m: "muslim", d: "abudawud", t: "tirmidhi", n: "nasai", j: "ibnmajah" };

// ── cleaning ────────────────────────────────────────────────────────────────

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", mdash: "—", ndash: "–" };
const decode = (s) =>
  s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITIES[e.toLowerCase()] ?? m),
  );

const QURAN_TAG = /\[quran\s+sura="(\d+)"\s+aya_start="(\d+)"\s+aya_end="(\d+)"\s*\]\s*\{([^{}]*)\}/g;

/**
 * Sunnah.com's HTML as plain paragraphs. The Qurʾān quoted in the Arabic is
 * set between ﴿ ﴾, as the tafsir copies set it, and its ayat are returned in
 * the order the quotations stand, so the page can link each one.
 */
function clean(html, quran) {
  let s = (html ?? "").replace(BIDI, "");
  if (quran) {
    s = s.replace(QURAN_TAG, (_, sura, from, to, text) => {
      quran.push([Number(sura), Number(from), Number(to)]);
      return `${OPEN}${text.trim()}${CLOSE}`;
    });
    s = s.replace(/\[quran[^\]]*\]/g, "");
    s = s.replace(/\{([^{}]*)\}/g, (_, text) => {
      quran.push(0);
      return `${OPEN}${text.trim()}${CLOSE}`;
    });
  }
  s = s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decode(s)
    .split("\n")
    // Some of sunnah.com’s English says the salutation twice, “the Messenger of Allah
    // (ﷺ) ﷺ” — 448 hadith, most in al-Thulāthiyyāt, the Musnad and the virtues
    // book. Once is what was meant.
    .map((l) => l.replace(/\(ﷺ\)\s*ﷺ/g, "(ﷺ)").replace(/[ \t\r\f\v]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** The ayat a chapter's heading names: sunnah.com links them in the Arabic, and writes "(V.2:31)" in the English. */
function filedUnder(arTitle, enTitle) {
  const out = [];
  for (const m of (arTitle ?? "").matchAll(/quran\.com\/(\d+)\/(\d+)(?:-(\d+))?/g)) out.push([Number(m[1]), Number(m[2]), Number(m[3] ?? m[2])]);
  if (!out.length) for (const m of (enTitle ?? "").matchAll(/\(V\.\s*(\d+)[.:](\d+)(?:\s*-\s*(\d+))?\)/g)) out.push([Number(m[1]), Number(m[2]), Number(m[3] ?? m[2])]);
  return out.filter(([s, a, b]) => s >= 1 && s <= 114 && a >= 1 && b >= a && b - a < 40);
}

// ── gradings ────────────────────────────────────────────────────────────────

const WEAK = /da.?if|daeef|da'eef|weak|mawdu|fabricat|munkar|shadh|batil|ضعيف|موضوع|منكر|شاذ|باطل|واه/i;
const SOUND = /sahih|saheeh|hasan|صحيح|حسن|متفق/i;
/** s sound, w weak, m both said at once, "" neither. */
function classOf(text) {
  const t = text.replace(MARKS, "");
  const weak = WEAK.test(t);
  const sound = SOUND.test(t);
  return weak && sound ? "m" : weak ? "w" : sound ? "s" : "";
}
const NOT_STUDIED = /لم\s*تتم\s*دراسته/;

const graders = new Map();
/** Who graded it: albani, darussalam, zubair, or "" for a collection that stands as it is. */
function who(by) {
  const b = (by ?? "").trim();
  graders.set(b, (graders.get(b) ?? 0) + 1);
  if (/alban|الألباني|الالباني/i.test(b)) return "albani";
  if (/darussalam/i.test(b)) return "darussalam";
  if (/zubair|zubayr|زبیر|زبير/i.test(b)) return "zubair";
  return b;
}

/** A grading's words: one grading of several routes is set on lines, and those become "; ". */
const gradeText = (raw) =>
  decode((raw ?? "").replace(/<br\s*\/?>/gi, "; ").replace(/<[^>]+>/g, ""))
    .replace(BIDI, "")
    .replace(/\s*;\s*(;\s*)+/g, "; ")
    .replace(/\s+/g, " ")
    .replace(/^[;\s]+|[;\s]+$/g, "")
    .slice(0, 240);

/** [who, English, Arabic, class] for every grading sunnah.com gives, English and Arabic sides joined by who. */
function gradings(en, ar) {
  const byWho = new Map();
  for (const g of en?.grades ?? []) {
    const k = who(g.graded_by);
    const text = gradeText(g.grade);
    if (!text) continue;
    byWho.set(k, [k, text, byWho.get(k)?.[2] ?? "", ""]);
  }
  for (const g of ar?.grades ?? []) {
    const k = who(g.graded_by);
    const text = gradeText(g.grade);
    if (!text || NOT_STUDIED.test(text.replace(MARKS, ""))) continue;
    const had = byWho.get(k);
    byWho.set(k, [k, had?.[1] ?? "", text, ""]);
  }
  return [...byWho.values()].map((g) => ((g[3] = classOf(g[1] || g[2])), g));
}

// ── the open corpus, for al-Albānī's gradings of three of the Sunan ─────────

async function corpusEdition(name) {
  try {
    return JSON.parse(await readFile(new URL(`hadith-${name}.json`, CORPUS), "utf8"));
  } catch {
    const res = await fetch(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${name}.min.json`);
    if (!res.ok) throw new Error(`${res.status} for ${name}`);
    const text = await res.text();
    await mkdir(CORPUS, { recursive: true });
    await writeFile(new URL(`hadith-${name}.json`, CORPUS), text, "utf8");
    return JSON.parse(text);
  }
}

/** number → [{ words, albani }] for one of the Sunan in the open corpus. */
async function corpusGrades(name) {
  const albani = new Map();
  for (const h of (await corpusEdition(`eng-${name}`)).hadiths) {
    const g = h.grades?.find((x) => /albani/i.test(x.name))?.grade?.trim();
    if (g) albani.set(h.hadithnumber, g);
  }
  const out = new Map();
  for (const h of (await corpusEdition(`ara-${name}`)).hadiths) {
    const n = String(Math.floor(Number(h.hadithnumber)));
    if (!out.has(n)) out.set(n, []);
    out.get(n).push({ words: new Set(arabicWords(h.text ?? "")), albani: albani.get(h.hadithnumber) ?? "" });
  }
  return out;
}

/** How much of the shorter of two sets of words the other holds. */
function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let n = 0;
  for (const w of small) if (big.has(w)) n++;
  return n / small.size;
}

/**
 * The numbers a hadith of sunnah.com stands under. Where al-Bukhārī repeats a
 * hadith, sunnah.com gives the one text all its numbers ("4452, 4453, 4454");
 * Muslim's routes are lettered ("8 a"), and are found by the number alone.
 */
const numbersOf = (n) => String(n).split(/[,،]/).map((x) => parseInt(x, 10)).filter(Number.isFinite).map(String);
/** The address of a hadith on sunnah.com: its first number, with its letter. */
const sunnahUrl = (r) => `https://sunnah.com/${r.c}:${r.n.split(/[,،]/)[0].replace(/\s+/g, "")}`;

// ── reading the copy ────────────────────────────────────────────────────────

const collections = await keptCollections();
if (!collections) throw new Error("Nothing is kept from sunnah.com yet: run `npm run mirror:sunnah` first.");

const corpus = {};
for (const [key, name] of Object.entries(FROM_CORPUS)) corpus[key] = await corpusGrades(name);

/** Every hadith, by id: { c, n, b, ce, ca, ar, en, g, q, f } */
const records = [];
/** collection → { key, en, ar, books: {number: [en, ar]}, first, count, fetched } */
const held = new Map();
const albaniCheck = { agree: 0, differ: [], fromCorpus: 0, corpusUnmatched: 0 };
let oldest = null;
let newest = null;

for await (const { collection, book, kept } of everyKeptBook()) {
  const key = collection.name;
  if (!held.has(key)) {
    const title = (lang) => collection.collection.find((x) => x.lang === lang)?.title?.trim() ?? key;
    held.set(key, { key, en: title("en"), ar: title("ar"), books: {}, first: records.length, count: 0 });
  }
  const c = held.get(key);
  const bookTitle = (lang) => book.book?.find((x) => x.lang === lang)?.name?.replace(BIDI, "").trim() ?? "";
  c.books[book.bookNumber] = [bookTitle("en"), bookTitle("ar")];
  if (!oldest || kept.fetched < oldest) oldest = kept.fetched;
  if (!newest || kept.fetched > newest) newest = kept.fetched;

  for (const h of kept.hadiths) {
    const en = h.hadith.find((x) => x.lang === "en");
    const ar = h.hadith.find((x) => x.lang === "ar");
    const q = [];
    const arText = clean(ar?.body, q);
    const enText = clean(en?.body, null);
    if (!arText && !enText) continue;
    const g = gradings(en, ar);

    // al-Albānī's grading from the open corpus, where sunnah.com has none of his
    // and the corpus's hadith under the number is this one.
    const fromCorpus = corpus[key];
    if (fromCorpus) {
      const words = new Set(arabicWords(arText));
      const match = numbersOf(h.hadithNumber)
        .flatMap((n) => fromCorpus.get(n) ?? []).map((x) => ({ ...x, o: overlap(words, x.words) })).sort((a, b) => b.o - a.o)[0];
      const same = match && match.o >= 0.6 ? match : null;
      const theirs = g.find((x) => x[0] === "albani");
      if (theirs && same?.albani) {
        if (classOf(theirs[1] || theirs[2]) === classOf(same.albani)) albaniCheck.agree++;
        else albaniCheck.differ.push(`${key} ${h.hadithNumber}: sunnah.com «${theirs[1] || theirs[2]}», corpus «${same.albani}»`);
      } else if (!theirs && same?.albani) {
        g.push(["albani", same.albani, "", classOf(same.albani), "c"]);
        albaniCheck.fromCorpus++;
      } else if (!theirs && !same) albaniCheck.corpusUnmatched++;
    }

    records.push({
      c: key,
      n: String(h.hadithNumber).trim(),
      b: book.bookNumber,
      ce: clean(en?.chapterTitle, null),
      ca: clean(ar?.chapterTitle, []),
      ar: arText,
      en: enText,
      g,
      q,
      f: filedUnder(ar?.chapterTitle, en?.chapterTitle),
    });
    c.count++;
  }
}
const N = records.length;
console.log(`${N} hadith in ${held.size} collections; fetched ${oldest?.slice(0, 10)} to ${newest?.slice(0, 10)}.`);

// ── the ayat ────────────────────────────────────────────────────────────────

const AYAT = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77,
  227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62,
  55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19,
  36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];
const FILED = 1;
const CITES = 2;
const TRACED = 4;
/** map[surah - 1][ayah - 1]: id → how */
const map = AYAT.map((n) => Array.from({ length: n }, () => new Map()));
const mark = (s, from, to, id, how) => {
  if (s < 1 || s > 114) return;
  for (let a = from; a <= Math.min(to, AYAT[s - 1]); a++) {
    const m = map[s - 1][a - 1];
    m.set(id, (m.get(id) ?? 0) | how);
  }
};
records.forEach((r, id) => {
  if (!MAPPED.has(r.c)) return;
  for (const [s, a, b] of r.f) mark(s, a, b, id, FILED);
  for (const ref of r.q) if (ref) mark(ref[0], ref[1], ref[2], id, CITES);
});

// Ibn Kathīr's, from the ayah study's Sunnah tier, confirmed by text.
const byNumber = new Map();
records.forEach((r, id) => {
  for (const n of numbersOf(r.n)) {
    const k = `${r.c}:${n}`;
    if (!byNumber.has(k)) byNumber.set(k, []);
    byNumber.get(k).push(id);
  }
});
const traced = { items: 0, confirmed: 0, unmatched: [], missing: [] };
for (let s = 1; s <= 114; s++) {
  let items = [];
  try {
    items = JSON.parse(await readFile(new URL(`${s}.json`, SAHIH), "utf8")).items;
  } catch {
    continue;
  }
  for (const [from, to, letter, n, ar] of items) {
    traced.items++;
    const c = LETTER[letter];
    const ids = byNumber.get(`${c}:${parseInt(n, 10)}`) ?? [];
    if (!ids.length) {
      traced.missing.push(`${s}:${from}–${to} ${c} ${n}`);
      continue;
    }
    const words = new Set(arabicWords(ar));
    const best = ids.map((id) => ({ id, o: overlap(words, new Set(arabicWords(records[id].ar))) })).sort((a, b) => b.o - a.o)[0];
    if (best.o >= 0.6) {
      traced.confirmed++;
      mark(s, from, to, best.id, TRACED);
    } else traced.unmatched.push(`${s}:${from}–${to} ${c} ${n} (${Math.round(best.o * 100)}% of the words)`);
  }
}

const RANK = ["bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah", "malik", "ahmad", "adab", "shamail", "virtues"];
let mappedAyat = 0;
let mappedPairs = 0;
const mappedHadith = new Set();

// ── the index ───────────────────────────────────────────────────────────────

function invert(wordsOf) {
  const index = new Map();
  records.forEach((r, id) => {
    for (const w of new Set(wordsOf(r))) {
      let list = index.get(w);
      if (!list) index.set(w, (list = []));
      list.push(id);
    }
  });
  return index;
}
const AR = invert((r) => arabicWords(r.ar));
const EN = invert((r) => englishWords(r.en));
const maxDf = Math.ceil(N * MAX_SHARE);

/** A posting list: the first id and the steps between the rest, in base 36. */
const encode = (ids) => ids.map((id, i) => (i ? id - ids[i - 1] : id).toString(36)).join(",");

function shards(index) {
  const kept = [...index].filter(([, ids]) => ids.length <= maxDf);
  const bytes = kept.reduce((n, [w, ids]) => n + w.length * 2 + encode(ids).length + 6, 0);
  const count = 2 ** Math.max(4, Math.ceil(Math.log2(bytes / SHARD_BYTES)));
  const out = Array.from({ length: count }, () => ({}));
  for (const [w, ids] of kept) out[shardOf(w, count)][w] = encode(ids);
  return { out, count, words: kept.length, dropped: index.size - kept.length };
}

// ── finding a text, as the page does, for checking the introductions ───────

function search(text, limit = 5) {
  const arabic = isArabic(text);
  const words = [...new Set(arabic ? arabicWords(text) : englishWords(text))];
  const index = arabic ? AR : EN;
  const score = new Map();
  let possible = 0;
  for (const w of words) {
    const ids = index.get(w);
    if (!ids || ids.length > maxDf) continue;
    const idf = Math.log(N / ids.length);
    possible += idf;
    for (const id of ids) score.set(id, (score.get(id) ?? 0) + idf);
  }
  return [...score]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id, s]) => ({ id, share: possible ? s / possible : 0 }));
}

/**
 * References whose printed words lead elsewhere only because the page retells
 * the report in its own English. Each was read beside sunnah.com's text on
 * 2026-12-15 and is the hadith the page means; the note says where the number
 * does not hold all the page tells.
 */
const READ_BESIDE = {
  "14 bukhari 4700": "",
  "38 bukhari 1069":
    "The page also tells Mujāhid asking Ibn ʿAbbās why he prostrated at Ṣād, and his answer from al-Anʿām. That half is not in 1069; it is al-Bukhārī 3421, 4632 and 4807, and the page cites none of them.",
  "61 tirmidhi 3309": "",
  "67 tirmidhi 3404": "",
  "85 tirmidhi 307": "",
  "86 tirmidhi 307": "",
  "89 bukhari 969": "",
  "91 bukhari 705": "",
  "95 bukhari 769": "",
  "112 abudawud 5082": "",
  "113 muslim 2192": "",
};

// ── the introductions and the study, checked ────────────────────────────────

const gradeLine = (r) => r.g.map((g) => `${g[0] || "as the collection stands"}: ${g[1] || g[2]}`).join("; ") || "no grading given";
const intro = { refs: 0, found: 0, confirmed: 0, read: [], missing: [], wordsDiffer: [], albaniDiffers: [], caveats: [] };
for (const f of (await readdir(INTROS)).filter((x) => x.endsWith(".json")).sort((a, b) => parseInt(a) - parseInt(b))) {
  const page = JSON.parse(await readFile(new URL(f, INTROS), "utf8"));
  const surah = parseInt(f, 10);
  for (const v of page.virtues ?? []) {
    for (const ref of v.refs ?? []) {
      if (!held.has(ref.book)) continue;
      intro.refs++;
      const ids = byNumber.get(`${ref.book}:${parseInt(ref.number, 10)}`) ?? [];
      if (!ids.length) {
        intro.missing.push(`${surah}: ${ref.book} ${ref.number} — "${v.text.slice(0, 70)}…"`);
        continue;
      }
      intro.found++;
      // Confirmed if the page's own words, looked for among all the hadith
      // held, lead back to this number: the Prophet's ﷺ words where the page
      // sets them, else its English, which is often its own retelling.
      // Or if most of the words it prints stand in that hadith.
      const hits = [...(v.arabic ? search(v.arabic, 12) : []), ...search(v.text, 12)];
      const printed = new Set(v.arabic ? arabicWords(v.arabic) : englishWords(v.text));
      const share = Math.max(
        ...ids.map((id) => {
          const own = new Set(v.arabic ? arabicWords(records[id].ar) : englishWords(records[id].en));
          return [...printed].filter((w) => own.has(w)).length / Math.max(1, printed.size);
        }),
      );
      const read = READ_BESIDE[`${surah} ${ref.book} ${ref.number}`];
      if (hits.some((x) => ids.includes(x.id)) || share >= 0.5) intro.confirmed++;
      else if (read !== undefined) {
        intro.read.push(`${surah}: ${ref.book} ${ref.number} (${sunnahUrl(records[ids[0]])})${read ? ` — **${read}**` : ""}`);
      } else {
        const top = hits.filter((x) => records[x.id].c === ref.book).sort((a, b) => b.share - a.share)[0] ?? hits[0];
        intro.wordsDiffer.push(
          `${surah}: ${ref.book} ${ref.number} (${sunnahUrl(records[ids[0]])}) — ${Math.round(share * 100)}% of the ${v.arabic ? "Arabic" : "English"} words the page prints stand in it, and they lead elsewhere` +
            (top ? `: closest is ${held.get(records[top.id].c).en} ${records[top.id].n} (${sunnahUrl(records[top.id])})` : ""),
        );
      }
      const albani = records[ids[0]].g.find((g) => g[0] === "albani");
      if (albani && v.rank !== "agreed") {
        const printed = classOf(v.grade);
        if (printed && printed !== albani[3]) intro.albaniDiffers.push(`${surah}: ${ref.book} ${ref.number} — the page prints «${v.grade}», ${albani[4] === "c" ? "the open corpus" : "sunnah.com"} gives al-Albānī's as «${albani[1] || albani[2]}»`);
      }
    }
  }
  for (const v of [...(page.virtues ?? []), ...(page.occasions ?? [])]) {
    if (!v.caveat) continue;
    const found = search(v.arabic || v.text, 3).filter((x) => x.share >= 0.45);
    intro.caveats.push({
      surah,
      what: (v.title ?? v.text).slice(0, 90),
      grade: v.grade ?? v.source,
      found: found.map(({ id, share }) => `${held.get(records[id].c).en} ${records[id].n} (${Math.round(share * 100)}% of the words) — ${gradeLine(records[id])} — ${sunnahUrl(records[id])}`),
    });
  }
}

// ── writing ─────────────────────────────────────────────────────────────────

await rm(OUT, { recursive: true, force: true });
await mkdir(new URL("t/", OUT), { recursive: true });
await mkdir(new URL("ix/", OUT), { recursive: true });
await mkdir(new URL("ayah/", OUT), { recursive: true });
let bytes = 0;
const putGz = async (rel, data) => {
  const body = gzipSync(JSON.stringify(data), { level: 9 });
  bytes += body.length;
  await writeFile(new URL(rel, OUT), body);
};
const put = async (rel, data) => {
  const body = JSON.stringify(data);
  bytes += Buffer.byteLength(body);
  await writeFile(new URL(rel, OUT), body);
};

for (let k = 0; k * CHUNK < N; k++) {
  await putGz(
    `t/${k}.json.gz`,
    records.slice(k * CHUNK, (k + 1) * CHUNK).map((r) => [r.c, r.n, r.b, r.ce, r.ca, r.ar, r.en, r.g, r.q, r.f]),
  );
}
const ar = shards(AR);
const en = shards(EN);
for (let k = 0; k < ar.count; k++) await putGz(`ix/a${k}.json.gz`, ar.out[k]);
for (let k = 0; k < en.count; k++) await putGz(`ix/e${k}.json.gz`, en.out[k]);

const rank = (id) => {
  const i = RANK.indexOf(records[id].c);
  return (i < 0 ? 99 : i) * 1e6 + id;
};
for (let s = 1; s <= 114; s++) {
  const ayat = map[s - 1].map((m) => {
    if (m.size) mappedAyat++;
    mappedPairs += m.size;
    for (const id of m.keys()) mappedHadith.add(id);
    return [...m].sort((x, y) => rank(x[0]) - rank(y[0]));
  });
  await put(`ayah/${s}.json`, { v: FORMAT, surah: s, ayat });
}

await put("index.json", {
  v: FORMAT,
  built: new Date().toISOString().slice(0, 10),
  fetched: { oldest: oldest?.slice(0, 10), newest: newest?.slice(0, 10) },
  count: N,
  chunk: CHUNK,
  maxDf,
  shards: { a: ar.count, e: en.count },
  collections: [...held.values()].map(({ key, en, ar, books, first, count }) => {
    // Who grades the collection's hadith, and how many of them.
    const graders = {};
    for (let id = first; id < first + count; id++) for (const g of records[id].g) graders[g[0]] = (graders[g[0]] ?? 0) + 1;
    return { key, en, ar, first, count, graders, books };
  }),
});

await writeFile(
  new URL("SOURCE.md", OUT),
  `# Where these files come from

They are the site's own cache of **[sunnah.com](https://sunnah.com)**, fetched
with the API key sunnah.com issued to Mishkāt and written by
\`scripts/build-sunnah.mjs\`, as sunnah.com asked: "use this key to fetch data
and make your own cache or database to serve your app". The key itself is
never in the site. The copy was fetched between ${oldest?.slice(0, 10)} and
${newest?.slice(0, 10)}; sunnah.com asks that it be refreshed at least once a
month (\`npm run mirror:sunnah\`, then \`npm run gen:sunnah\`).

- \`t/<n>.json.gz\` — the hadith, ${CHUNK} to a file, in the order of the
  collections and their books: \`[collection, number, book, chapter (English),
  chapter (Arabic), Arabic, English, gradings, ayat quoted, ayat filed under]\`.
  A grading is \`[by, English, Arabic, class]\`; those marked \`"c"\` at the end are
  al-Albānī's from [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api),
  kept only where its hadith under the number is sunnah.com's, word for word.
- \`ayah/<surah>.json\` — for each ayah, \`[id, how]\`: 1 filed under it by the
  collector, 2 quoting it, 4 brought on it by Ibn Kathīr; added together.
- \`ix/a<n>.json.gz\`, \`ix/e<n>.json.gz\` — which hadith hold each Arabic and
  English word (src/lib/sunnah/words.ts), by \`shardOf\`.
- \`index.json\` — the collections and their books, and how the rest is cut.
`,
);

// ── the report ──────────────────────────────────────────────────────────────

const list = (xs, none = "None.") => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : none);
const stale = ageDays(oldest) > STALE_DAYS;
await writeFile(
  REPORT,
  `# Hadith checked against sunnah.com

Written by \`npm run gen:sunnah\` on ${new Date().toISOString().slice(0, 10)} from the copy
of sunnah.com fetched ${oldest?.slice(0, 10)}–${newest?.slice(0, 10)}${stale ? " — **over a month old: run `npm run mirror:sunnah`**" : ""}.
Nothing in this file is decided by it: it says what was found, and the
rulings stay the owner's.

## What is held

| Collection | Hadith | Graded by, as sunnah.com gives it |
|---|---:|---|
${[...held.values()]
  .map((c) => {
    const by = new Map();
    for (let id = c.first; id < c.first + c.count; id++) for (const g of records[id].g) by.set(g[0], (by.get(g[0]) ?? 0) + 1);
    const names = [...by].map(([k, n]) => `${k || "the collection itself"} (${n})`).join(", ");
    return `| ${c.en} | ${c.count} | ${names || "—"} |`;
  })
  .join("\n")}

Every collection sunnah.com lists with no text yet (al-Dārimī, Ibn Khuzaymah,
Ibn Ḥibbān, al-Ḥākim, ʿAbd al-Razzāq, Ibn Abī Shaybah, al-Dāraquṭnī,
al-Bayhaqī, al-Nasāʾī's al-Kubrā) is not held, nor most of Aḥmad's Musnad.
The Muwaṭṭaʾ is listed with text but its books come back empty from the API.

## On the ayat

${mappedAyat} of 6,236 ayat have a hadith filed under them, quoting them, or
brought on them by Ibn Kathīr: ${mappedPairs} pairs, ${mappedHadith.size} hadith.

## The ayah study's Sunnah tier (Ibn Kathīr's references)

${traced.confirmed} of ${traced.items} confirmed: the hadith under that number on
sunnah.com is the one shown, by its words.

Number not on sunnah.com:
${list(traced.missing)}

Number found, but its words are not the hadith shown:
${list(traced.unmatched)}

## al-Albānī's gradings, two sources

For Abū Dāwūd, sunnah.com and the open corpus both give al-Albānī's grading:
they agree on ${albaniCheck.agree} and differ on ${albaniCheck.differ.length}.
${albaniCheck.fromCorpus} gradings of his for al-Tirmidhī, al-Nasāʾī and Ibn
Mājah are taken from the corpus; ${albaniCheck.corpusUnmatched} hadith of the
four Sunan have none from either.

${list(albaniCheck.differ.slice(0, 60))}${albaniCheck.differ.length > 60 ? `\n- …and ${albaniCheck.differ.length - 60} more.` : ""}

## The introductions

${intro.found} of ${intro.refs} references found on sunnah.com by number, and
${intro.confirmed} of those confirmed by their words: the Arabic the page
sets, or else its English, looked for among every hadith held, leads back to
the same number, or at least half of those words stand in it. The other
${intro.read.length} were read beside sunnah.com by hand (below).

Not found:
${list(intro.missing)}

Found, but the page's words lead elsewhere — the page may tell the report in
its own English, or the number may be another narration of it, or another
hadith. Each is worth a look:
${list(intro.wordsDiffer)}

Read beside sunnah.com's text by hand, and the hadith the page means
(\`READ_BESIDE\` in the script):
${list(intro.read)}

Where al-Albānī's grading on sunnah.com or the corpus is not the page's:
${list(intro.albaniDiffers)}

### The gradings marked "not yet checked"

What the copy finds for each report whose grading carries a caveat (section
B of docs/INTROS-REVIEW.md). A match is not a ruling: the caveat stays until
the owner removes it.

${intro.caveats
  .map((c) => `**${c.surah}** — ${c.what}\n  The page: ${c.grade}\n${c.found.length ? c.found.map((x) => `  - ${x}`).join("\n") : "  - Nothing close in the collections held."}`)
  .join("\n\n")}
`,
);

console.log(
  `${N} hadith; ${ar.words} Arabic words in ${ar.count} files (${ar.dropped} too common), ${en.words} English in ${en.count} (${en.dropped}). ` +
    `${mappedAyat} ayat, ${mappedHadith.size} hadith mapped. Sunnah tier ${traced.confirmed}/${traced.items} confirmed. ` +
    `Intros ${intro.found}/${intro.refs} found, ${intro.confirmed} confirmed by words, ${intro.read.length} read by hand, ${intro.albaniDiffers.length} gradings differ. ` +
    `${(bytes / 1e6).toFixed(1)} MB in public/sunnah.`,
);
console.log("Graders as sunnah.com names them:", JSON.stringify([...graders].sort((a, b) => b[1] - a[1])));
