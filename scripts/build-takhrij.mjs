/**
 * Takhrīj: where every hadith the tafsirs bring comes from.
 *
 * The commentaries on the site's shelf quote the Prophet ﷺ tens of thousands
 * of times, and almost never say where the hadith is or how it is graded.
 * Tracing a report to the collections and setting their gradings beside it is
 * the work of a muḥaqqiq; this does it for every report on the shelf at once,
 * from the site's own copy of sunnah.com (public/sunnah, written by
 * `npm run gen:sunnah`), so a reader of any tafsir sees, after each report,
 * the collections it stands in, as a printed edition's notes would give them.
 *
 * For each work copied from tafsir.app (public/tafsir), each passage is cut
 * into paragraphs exactly as the page cuts it (src/lib/quran/paragraphs.ts),
 * and in each paragraph:
 *
 *   **A report** begins where the author says the Prophet ﷺ said or did
 *   something — «قال رسول الله ﷺ», «عن النبي ﷺ», «أن رسول الله ﷺ», «يرفعه» —
 *   and its words are what follows: the quotation, where he sets it between
 *   quotation marks, or else the words up to the next report, the end of the
 *   paragraph, or a phrase that closes one («رواه», «أخرجه», «هذا حديث»).
 *
 *   **It is found** in a hadith of the copy when the two share long runs of
 *   words in the same order, over most of the report. Single shared words
 *   prove nothing — «قال رسول الله ﷺ» is in half of them — so only runs count,
 *   and only the words that carry a meaning: not «صلى الله عليه وسلم», not
 *   «عن», and not the Qurʾān. A report and a hadith that both quote the ayah
 *   under discussion share its words without being one report, so any run of
 *   words the Qurʾān itself has is not counted.
 *
 *   **Near** is a hadith with a shorter run, over less of the report: often
 *   the same hadith in other words, often not. It is never shown as found.
 *   It becomes found only when the author, or his editor in a note, names the
 *   collection it stands in — «رواه مسلم», «أخرجه أبو داود» — and the near
 *   hadith is in that collection.
 *
 *   **What the author says** of where it is — «رواه مسلم», «وفي الصحيحين»,
 *   «قال البخاري: حدثنا…», «أخرجه الطبراني» — is read beside the report, and
 *   so is what his editor says in a note after it, each kept as its own
 *   voice. The page then says whether the copy finds it there.
 *
 * Everything found is kept by the copy's own numbering of the hadith, which
 * is why this runs after gen:sunnah, from the same build: the index records
 * which build of the copy it was made from, and the page uses nothing made
 * from another.
 *
 * It measures itself. Ibn Kathīr's editor gives the number of each hadith he
 * finds in the Ṣaḥīḥayn and the Sunan, and the ayah study's Sunnah tier has
 * 3,585 of them, each confirmed on sunnah.com by its words
 * (public/corpus/sahih). That is a set of right answers: for each, this says
 * whether the report was found, found under that number, found under another
 * hadith, or missed. The figures and a sample of what was found, to be read
 * by hand, go to docs/TAKHRIJ-CHECK.md.
 *
 * Written to public/sunnah/takhrij:
 *
 *   index.json           the works, what each holds, the measure
 *   w/<work>.json.gz     for each passage, where each report ends and what
 *                        was found for it
 *   ayah/<surah>-<k>.json.gz  for each ayah, the hadith the commentators
 *                        bring on it, each once, with who brings it; twenty
 *                        ayat to a file (k = ⌊(ayah − 1) / 20⌋), al-Baqara's
 *                        whole being half a megabyte
 *   back/<n>.json.gz     for each hadith of the copy, the ayat it is brought on
 *
 *   npm run gen:takhrij                 everything (after gen:sunnah)
 *   npm run gen:takhrij -- --work=qurtubi   one work, written to nothing: for
 *                                       trying a change to the reading
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { arabicWords } from "../src/lib/sunnah/words.ts";
import { paragraphs } from "../src/lib/quran/paragraphs.ts";

const ROOT = new URL("../", import.meta.url);
const SUNNAH = new URL("public/sunnah/", ROOT);
const TAFSIR = new URL("public/tafsir/", ROOT);
const OUT = new URL("public/sunnah/takhrij/", ROOT);
const GOLD = new URL("public/corpus/sahih/", ROOT);
const UTHMANI = new URL("node_modules/.cache/mishkat/", ROOT);
const REPORT = new URL("docs/TAKHRIJ-CHECK.md", ROOT);
const FORMAT = 1;
/** Hadith of the copy to a file of `back/`. */
const BACK_CHUNK = 512;
const AYAH_BLOCK = 20;

const ch = (c) => String.fromCharCode(c);
/** sunnah.com's marks around the Qurʾān a hadith quotes. */
const H_OPEN = ch(0xfd3f);
const H_CLOSE = ch(0xfd3e);
const WORD_OR_BLESSING = new RegExp(`[${ch(0x0600)}-${ch(0x06ff)}]+|${ch(0xfdfa)}`, "g");
const VOWELS = new RegExp(`[${ch(0x064b)}-${ch(0x065f)}${ch(0x0670)}]`, "g");

/** The collections that are books of hadith in their own right, in the order a takhrīj gives them. */
const PRIMARY = ["bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah", "ahmad", "malik", "adab", "shamail"];
/** Books that gather hadith from the others: shown only where none of those has it. */
const SECONDARY = ["mishkat", "riyadussalihin", "bulugh", "nawawi40", "forty", "hisn", "virtues", "thulathiyyat", "qudsi40", "shahwaliullah40"];
const RANK = [...PRIMARY, ...SECONDARY];
const rankOf = (c) => {
  const i = RANK.indexOf(c);
  return i < 0 ? RANK.length : i;
};

/** What the author or his editor may name, held in the copy (lower case) or not (upper case). */
export const NAMED = {
  b: "bukhari",
  m: "muslim",
  d: "abudawud",
  t: "tirmidhi",
  n: "nasai",
  j: "ibnmajah",
  a: "ahmad",
};

// ── words ────────────────────────────────────────────────────────────────────

const W = (s) => arabicWords(s).join(" ");

/**
 * Words that say nothing about which report is meant: the blessing on the
 * Prophet ﷺ, the words a chain is made of, and the little words of Arabic.
 * They are kept in a run of words — a run is words in a row — but not counted
 * in how long it is or in how much of a report it covers.
 */
const STOP = new Set(
  `صلي الله عليه وسلم ﷺ قال قالت يقول فقال وقال رسول النبي عن ان من في ما لا الي علي يا ثم قد هو هي او اذا اذ ذلك هذا هذه التي الذي الذين
  كان وكان فكان لم لن ولا وما ومن وفي فلما لما حتي انه انها انهم انما بن ابن ابي ابو ام بنت حدثنا اخبرنا حدثني اخبرني ثنا انا نا سمعت عنه عنها
  رضي تعالي عز وجل له لها لهم به بها فيه فيها منه منها كل بعض اي او ام بل الا ولكن لكن مع عند قبل بعد اليه عليها عليهم وهو وهي فهو فهي اني انا
  نحن انت انتم هم هن وان فان واذا فاذا قلت قلنا قالوا فقالوا يقولون`
    .split(/\s+/)
    .map((w) => W(w))
    .filter(Boolean),
);

/** The ligature of the blessing on the Prophet ﷺ, kept as a word of its own. */
const SAW = ch(0xfdfa);

/** Filled from the copy's chains, in the worker. */
const NAMES = new Set();

/** The phrases that open a report of what the Prophet ﷺ said or did. */
const MARKERS = (() => {
  const out = [];
  const firsts = ["قال", "ان", "عن", "سمعت", "كان", "رايت", "سيل", "سالت", "سالنا", "خطبنا", "قلت", "قالوا", "اتي", "اتيت", "جاء", "صلي", "دخل", "خرج", "امر", "امرنا", "نهي", "نهانا", "بعث", "حدثنا", "اخبرنا", "اخبر", "كنا", "مر", "مع", "سال", "قام", "اقبل"];
  const whom = [["رسول", "الله"], ["النبي"]];
  for (const f of firsts) for (const pre of ["", "و", "ف"]) for (const w of whom) out.push([pre + f, ...w]);
  for (const w of whom) {
    out.push(["قال", "لي", ...w], ["قال", "لنا", ...w], ["يا", ...w], ["قال", "لهم", ...w]);
  }
  out.push(["يرفعه"], ["رفعه"], ["مرفوعا"], ["يبلغ", "به", "النبي"], ["يرفعه", "الي", "النبي"]);
  // The Prophet ﷺ named by the blessing alone: «قال ﷺ», «قوله عليه الصلاة والسلام».
  const blessings = [[SAW], ["صلي", "الله", "عليه", "وسلم"], ["عليه", "الصلاه", "والسلام"], ["عليه", "السلام"]];
  for (const f of ["قال", "وقال", "فقال", "قوله", "ولقوله", "لقوله", "كقوله", "وقوله", "يقول", "ويقول", "امر", "نهي", "وكان", "كان"]) for (const b of blessings) out.push([f, ...b]);
  // A report cited as one, whoever it ends at: «ثبت في الصحيح», «وفي الحديث».
  for (const pre of ["في", "وفي", "ثبت في", "وثبت في", "كما في", "جاء في", "وجاء في", "ورد في", "وورد في"]) {
    for (const where of [["الصحيح"], ["الصحيحين"], ["الحديث"], ["الحديث", "الصحيح"], ["صحيح", "البخاري"], ["صحيح", "مسلم"], ["السنن"], ["المسند"]]) out.push([...pre.split(" "), ...where]);
  }
  // Spelt as the index spells them, so «أنّ» and «إن» are the one «ان».
  return out.map((m) => m.map((w) => (w === SAW ? w : W(w) || w)));
})();
/** An opening that names the Prophet ﷺ, as against one that cites "the hadith" or "the Ṣaḥīḥ", or «عليه السلام» alone. */
const explicit = (m) => m.some((w) => w === SAW || w === "النبي" || w === "رسول" || w === "يرفعه" || w === "رفعه" || w === "مرفوعا" || w === "الصلاه" || w === "صلي");
const MARKER_FIRST = new Map();
for (const m of MARKERS) {
  if (!MARKER_FIRST.has(m[0])) MARKER_FIRST.set(m[0], []);
  MARKER_FIRST.get(m[0]).push(m);
}
/** A report's own words end at these: the author has gone on to say where it is, or what it is worth. */
const CLOSERS = new Set(["رواه", "ورواه", "اخرجه", "واخرجه", "خرجه", "وخرجه", "اخرجاه", "خرجاه", "متفق", "اسناده", "واسناده", "رواية", "اخرج", "واخرج"].map(W));
const CLOSING_PAIRS = [["هذا", "حديث"], ["قال", "ابو", "عيسي"], ["هذا", "اسناد"], ["حديث", "حسن"], ["حديث", "صحيح"]].map((p) => p.map(W));

/** Verbs by which an author says who has a hadith. */
const SAYS_WHO = new Set(
  ["رواه", "ورواه", "روي", "وروي", "فرواه", "اخرجه", "واخرجه", "خرجه", "وخرجه", "اخرج", "واخرج", "خرج", "وخرج", "ذكره", "وذكره", "اورده", "واورده", "رواهما", "اخرجهما", "وصححه", "صححه", "حسنه", "وحسنه"].map(W),
);
/** A collector's name, as the author writes it. */
const WHO = [
  [["البخاري"], "b"],
  [["مسلم"], "m"],
  [["ابو", "داود"], "d"],
  [["ابي", "داود"], "d"],
  [["ابا", "داود"], "d"],
  [["الترمذي"], "t"],
  [["النسايي"], "n"],
  [["ابن", "ماجه"], "j"],
  [["ابن", "ماجة"], "j"],
  [["احمد"], "a"],
  [["الامام", "احمد"], "a"],
  [["مالك"], "M"],
  [["الطبراني"], "T"],
  [["الحاكم"], "H"],
  [["البيهقي"], "B"],
  [["الدارقطني"], "Q"],
  [["ابن", "حبان"], "I"],
  [["ابن", "خزيمه"], "K"],
  [["الدارمي"], "D"],
  [["ابو", "يعلي"], "Y"],
  [["ابي", "يعلي"], "Y"],
  [["البزار"], "Z"],
  [["عبد", "الرزاق"], "R"],
  [["ابن", "ابي", "شيبه"], "S"],
  [["ابن", "مردويه"], "W"],
  [["ابن", "ابي", "حاتم"], "A"],
  [["ابن", "جرير"], "J"],
  [["سعيد", "بن", "منصور"], "F"],
  [["ابن", "المنذر"], "N"],
  [["ابو", "نعيم"], "U"],
  [["ابي", "نعيم"], "U"],
  [["ابن", "عدي"], "E"],
].map(([words, code]) => [words.map(W), code]);
const BOTH = new Set(["الصحيحين", "اخرجاه", "خرجاه", "الشيخان", "الشيخين", "متفق"].map(W));
/** Words that lead into the sentence after a report, not end it. */
const LEAD_INS = new Set(["وقد", "قد", "ثم", "و", "ف", "وكذا", "كذا", "وكذلك", "وهكذا", "وهذا", "هذا", "وفي", "في", "ولهذا", "وله", "وقال", "قال"].map(W));
const PROPHET = new Set(["رسول", "النبي"].map(W));
const CHAIN_START = new Set(["حدثنا", "اخبرنا", "حدثني", "اخبرني", "ثنا", "انا"].map(W));
const BOOK_OF = new Map([
  [W("صحيح"), ["b", "m"]],
  [W("صحيحه"), ["b", "m"]],
  [W("سنن"), ["d", "n", "j"]],
  [W("مسند"), ["a"]],
  [W("جامع"), ["t"]],
]);

// ── the main thread ──────────────────────────────────────────────────────────

if (isMainThread) {
  const args = process.argv.slice(2);
  const only = args.find((a) => a.startsWith("--work="))?.slice(7);
  const started = Date.now();

  const index = JSON.parse(readFileSync(new URL("index.json", SUNNAH), "utf8"));
  const works = readdirSync(TAFSIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(new URL(`${d.name}/index.json`, TAFSIR)))
    .map((d) => d.name)
    .filter((w) => !only || w === only)
    .sort();
  if (!works.length) {
    console.error(only ? `No copied work "${only}".` : "No works in public/tafsir.");
    process.exit(1);
  }

  console.log(`Reading the Qurʾān's phrases…`);
  const quran = quranGrams();
  console.log(`${quran.length.toLocaleString()} phrases of four words. ${works.length} works to read.`);

  const results = [];
  const queue = [...works].sort((a, b) => size(b) - size(a));
  const threads = Math.max(1, Math.min(queue.length, availableParallelism() - 1));
  await Promise.all(
    Array.from({ length: threads }, async () => {
      while (queue.length) {
        const work = queue.shift();
        const done = await new Promise((resolve, reject) => {
          const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { work, quran } });
          worker.once("message", resolve);
          worker.once("error", reject);
        });
        results.push(done);
        const s = done.stats;
        console.log(
          `  ${work.padEnd(22)} ${String(s.reports).padStart(5)} reports  ${String(s.found).padStart(5)} found  ${String(s.near).padStart(5)} near  ${String(s.none).padStart(5)} not found  (${Math.round((Date.now() - started) / 1000)}s)`,
        );
      }
    }),
  );
  results.sort((a, b) => a.work.localeCompare(b.work));

  if (only) {
    const r = results[0];
    console.log(JSON.stringify(r.stats, null, 1));
    if (r.gold) console.log(JSON.stringify(r.gold.counts, null, 1));
    if (r.gold && args.includes("--wrong")) for (const w of r.gold.wrongs) console.log("WRONG", w);
    if (r.gold && args.includes("--missed")) for (const w of r.gold.missed) console.log("MISSED", w);
    for (const x of r.samples.slice(0, 30)) console.log(`\n— ${x.at} ${x.st} ${x.why}\n  T: ${x.text}\n  H: ${x.hadith}`);
    process.exit(0);
  }

  await write(index, works, results, started);
}

function size(work) {
  return readdirSync(new URL(`${work}/`, TAFSIR)).length;
}

/**
 * Every phrase of four words the Qurʾān has, as the words of a hadith are
 * spelt: the muṣḥaf's own text, and the ayat as the tafsirs quote them, which
 * is the spelling of their editions (الصلاة, not الصلوة).
 */
function quranGrams() {
  const grams = new Set();
  const grams4 = (text) => {
    const w = arabicWords(text);
    const out = [];
    for (let i = 0; i + 4 <= w.length; i++) out.push(w.slice(i, i + 4).join(" "));
    return out;
  };
  for (let s = 1; s <= 114; s++) {
    const file = new URL(`quran_verses_uthmani_chapter_number_${s}.json`, UTHMANI);
    if (!existsSync(file)) continue;
    // The muṣḥaf's small alif is read as an alif, its wasla alif as an alif.
    for (const v of JSON.parse(readFileSync(file, "utf8")).verses) for (const g of grams4(v.text_uthmani.replaceAll(ch(0x0670), "ا").replaceAll(ch(0x0671), "ا"))) grams.add(g);
  }
  // An edition now and then leaves a ﴿ unclosed, and what follows it — a
  // chain, a comment — would be taken for the Qurʾān. So a phrase is taken
  // from the tafsirs' quotations only where two of them quote it.
  const seenIn = new Map();
  const quoting = ["ibn-katheer", "tabari", "baghawi", "qurtubi", "jalalayn", "samaani", "zad-almaseer", "fath-alqadeer"];
  for (const work of quoting) {
    const dir = new URL(`${work}/`, TAFSIR);
    if (!existsSync(dir)) continue;
    const mine = new Set();
    for (const f of readdirSync(dir)) {
      if (!/^\d+-\d+\.json$/.test(f)) continue;
      for (const [, , text] of JSON.parse(readFileSync(new URL(f, dir), "utf8")).passages) for (const m of text.matchAll(/﴿([^﴿﴾]*)﴾/g)) for (const g of grams4(m[1])) mine.add(g);
    }
    for (const g of mine) seenIn.set(g, (seenIn.get(g) ?? 0) + 1);
  }
  for (const [g, k] of seenIn) if (k >= 2) grams.add(g);
  return [...grams];
}

// ── the worker: one work ─────────────────────────────────────────────────────

if (!isMainThread) {
  const { work, quran } = workerData;
  const QURAN = new Set(quran);

  // The copy, every hadith by its id, and every word by the hadith it is in.
  const records = [];
  for (let k = 0; ; k++) {
    const file = new URL(`t/${k}.json.gz`, SUNNAH);
    if (!existsSync(file)) break;
    for (const r of JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"))) records.push(r);
  }
  const N = records.length;
  const tokensOf = new Array(N);
  const postings = new Map();
  records.forEach((r, id) => {
    const words = arabicWords(r[5].replaceAll(H_OPEN, " ").replaceAll(H_CLOSE, " "));
    tokensOf[id] = words;
    for (const w of new Set(words)) {
      if (STOP.has(w)) continue;
      let list = postings.get(w);
      if (!list) postings.set(w, (list = []));
      list.push(id);
    }
  });
  const MAX_DF = Math.ceil(N * 0.04);

  // The names chains are made of. A run of them — «حدثنا محمد بن بشار حدثنا
  // صفوان بن عيسى» — is the same in every hadith that came by that route,
  // whatever it says, so they are not counted as a report's words. They are
  // learnt from the copy itself: the words that stand before a hadith's text
  // begins (its first quotation mark, or the blessing on the Prophet ﷺ) far
  // more often than after.
  const inChain = new Map();
  const inText = new Map();
  records.forEach((r) => {
    const ar = r[5];
    const q = ar.indexOf('"');
    const b = ar.indexOf("صلى الله عليه وسلم");
    const cut = [q, b].filter((x) => x > 0).sort((x, y) => x - y)[0] ?? 0;
    for (const w of arabicWords(ar.slice(0, cut))) inChain.set(w, (inChain.get(w) ?? 0) + 1);
    for (const w of arabicWords(ar.slice(cut))) inText.set(w, (inText.get(w) ?? 0) + 1);
  });
  for (const [w, k] of inChain) if (k >= 8 && k / (k + (inText.get(w) ?? 0)) >= 0.85) NAMES.add(w);
  const positionsCache = new Map();
  const positions = (id) => {
    let at = positionsCache.get(id);
    if (at) return at;
    at = new Map();
    tokensOf[id].forEach((w, i) => (at.has(w) ? at.get(w).push(i) : at.set(w, [i])));
    if (positionsCache.size > 4000) positionsCache.delete(positionsCache.keys().next().value);
    positionsCache.set(id, at);
    return at;
  };

  const byNumber = new Map();
  records.forEach((r, id) => {
    for (const n of String(r[1]).split(/[,،]/).map((x) => parseInt(x, 10)).filter(Number.isFinite)) {
      const key = `${r[0]}:${n}`;
      if (!byNumber.has(key)) byNumber.set(key, []);
      byNumber.get(key).push(id);
    }
  });

  const albani = (id) => records[id][7].find((g) => g[0] === "albani");

  /** The hadith of the copy nearest a report's words, each with how near. */
  function candidates(seg) {
    const content = seg.filter((t) => t.c);
    const score = new Map();
    for (const w of new Set(content.map((t) => t.w))) {
      const list = postings.get(w);
      if (!list || list.length > MAX_DF) continue;
      const idf = Math.log(N / list.length);
      for (const id of list) score.set(id, (score.get(id) ?? 0) + idf);
    }
    const top = [...score].sort((a, b) => b[1] - a[1]).slice(0, 40);
    const words = seg.map((t) => t.w);
    // How much a word says about which hadith is meant: «المفتاح» more than «بالله».
    const weightOf = (w) => Math.log(N / Math.max(1, postings.get(w)?.length ?? 1));
    const out = [];
    for (const [id] of top) {
      const at = positions(id);
      const their = tokensOf[id];
      const covered = new Uint8Array(seg.length);
      let longest = 0;
      let longestAll = 0;
      const runs = [];
      for (let i = 0; i < seg.length; i++) {
        const js = at.get(words[i]);
        if (!js) continue;
        for (const j of js) {
          let k = 0;
          let c = 0;
          while (i + k < seg.length && j + k < their.length && words[i + k] === their[j + k]) {
            if (seg[i + k].c) c++;
            k++;
          }
          if (c > longest) longest = c;
          if (k > longestAll) longestAll = k;
          if (k >= 3 && c >= 2) runs.push([i, j, k]);
        }
      }
      // Each word of the hadith vouches for one place in the report, the
      // longest runs first: a report that says a phrase twice ("…between my
      // shoulders, or he said, between my breast…") is not twice as like a
      // hadith that says it once — but one that says «ربع القرآن» four times
      // is like a hadith that says it four times.
      const claimed = new Uint8Array(their.length);
      runs.sort((a, b) => b[2] - a[2]);
      for (const [i, j, k] of runs)
        for (let x = 0; x < k; x++)
          if (!claimed[j + x] && !covered[i + x]) {
            claimed[j + x] = 1;
            covered[i + x] = 1;
          }
      let hit = 0;
      let weight = 0;
      let weightHit = 0;
      for (let i = 0; i < seg.length; i++) {
        if (!seg[i].c) continue;
        const wt = weightOf(words[i]);
        weight += wt;
        if (covered[i]) {
          hit++;
          weightHit += wt;
        }
      }
      const coverage = content.length ? hit / content.length : 0;
      const weighted = weight ? weightHit / weight : 0;
      out.push({ id, longest, longestAll, coverage, weighted, collection: records[id][0] });
    }
    return out;
  }

  /** How a candidate stands: "f" found, "n" near, or nothing. */
  function standing(c, contentCount) {
    // Found: long runs over most of the report — most of what is rare in it too,
    // so that a formula it shares with a hundred hadith does not carry it.
    if (c.longest >= 4 && c.longestAll >= 6 && c.coverage >= 0.5 && c.weighted >= 0.45) return "f";
    // A short saying, quoted whole: every word of it in a row.
    if (contentCount <= 5 && contentCount >= 3 && c.longest >= contentCount && c.coverage >= 0.99 && c.weighted >= 0.99) return "f";
    if (c.longest >= 3 && c.longestAll >= 5 && c.coverage >= 0.3) return "n";
    return null;
  }

  /** The collections an author names in a stretch of words, and how. */
  function named(tokens) {
    const out = new Set();
    const ws = tokens.map((t) => t.w);
    for (let i = 0; i < ws.length; i++) {
      if (BOTH.has(ws[i])) {
        out.add("b");
        out.add("m");
      }
      for (const [words, code] of WHO) {
        if (!words.every((w, k) => ws[i + k] === w)) continue;
        const before = ws.slice(Math.max(0, i - 3), i);
        const after = ws.slice(i + words.length, i + words.length + 4);
        const said = before.some((w) => SAYS_WHO.has(w));
        // «قال البخاري: حدثنا…» — the author quoting the collector's own chain.
        const chain = (before.at(-1) === W("قال") || before.at(-1) === W("وقال")) && after.some((w) => CHAIN_START.has(w));
        // «وفي صحيح مسلم», «في سنن أبي داود», «في مسند الإمام أحمد».
        const book = before.length && BOOK_OF.get(before.at(-1))?.includes(code);
        if (said || chain || book) out.add(code);
      }
    }
    return [...out].join("");
  }

  /**
   * Every word of a paragraph, with where it stands in it, whether it is the
   * Qurʾān, and whether it is in an editor's note.
   */
  function tokenize(text) {
    const notes = [...text.matchAll(/\[\[[\s\S]*?\]\]/g)].map((m) => [m.index, m.index + m[0].length]);
    const quoted = [...text.matchAll(/﴿[^﴿﴾]*﴾/g)].map((m) => [m.index, m.index + m[0].length]);
    const inside = (ranges, at) => ranges.some(([a, b]) => at >= a && at < b);
    const tokens = [];
    for (const m of text.matchAll(WORD_OR_BLESSING)) {
      if (inside(notes, m.index)) continue;
      if (m[0] === SAW) {
        tokens.push({ w: SAW, s: m.index, e: m.index + 1, q: false, c: false });
        continue;
      }
      for (const w of arabicWords(m[0])) tokens.push({ w, s: m.index, e: m.index + m[0].length, q: inside(quoted, m.index), c: false });
    }
    for (let i = 0; i + 4 <= tokens.length; i++) {
      if (QURAN.has(`${tokens[i].w} ${tokens[i + 1].w} ${tokens[i + 2].w} ${tokens[i + 3].w}`)) for (let k = 0; k < 4; k++) tokens[i + k].q = true;
    }
    for (const t of tokens) t.c = !t.q && !STOP.has(t.w) && !NAMES.has(t.w);
    return { tokens, notes, quoted };
  }

  const markerAt = (tokens, i) => {
    for (const m of MARKER_FIRST.get(tokens[i].w) ?? []) if (m.every((w, k) => tokens[i + k]?.w === w)) return explicit(m) ? m.length : -m.length;
    return 0;
  };

  const QUOTES = { '"': '"', "«": "»", "“": "”", "(": ")" };

  /** The reports of one paragraph. */
  function reportsIn(text) {
    const { tokens, notes, quoted } = tokenize(text);
    const starts = [];
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].q) continue;
      const len = markerAt(tokens, i);
      if (len) {
        starts.push([i, Math.abs(len), len > 0]);
        i += Math.abs(len) - 1;
      }
    }
    const out = [];
    let lastEnd = 0;
    for (let r = 0; r < starts.length; r++) {
      const [at, len, prophetic] = starts[r];
      if (tokens[at].s < lastEnd) continue; // inside the quotation of the report before
      let i = at + len;
      // «صلى الله عليه وسلم» after the name is the blessing, not the report.
      while (i < tokens.length && [SAW, "صلي", "الله", "عليه", "وسلم", "الصلاه", "والسلام", "السلام"].includes(tokens[i].w) && i < at + len + 4) i++;
      const nextStart = r + 1 < starts.length ? starts[r + 1][0] : tokens.length;
      const from = tokens[i - 1]?.e ?? tokens[at].e;

      // A quotation opening within the next few words is the report.
      let seg = null;
      let endChar = 0;
      const lookTo = tokens[Math.min(i + 4, tokens.length - 1)]?.s ?? text.length;
      for (let p = from; p < Math.min(lookTo, from + 60); p++) {
        const closer = QUOTES[text[p]];
        if (!closer) continue;
        if (inside(quoted, p) || inside(notes, p)) continue;
        let c = text.indexOf(closer, p + 1);
        if (text[p] === "(") {
          // Some editions close a bracket with another opening one.
          const alt = text.indexOf("(", p + 1);
          if (alt > 0 && (c < 0 || alt < c) && /[.،,؛\s]*$/.test(text.slice(alt + 1, alt + 3))) c = alt;
        }
        if (c < 0 || c - p > 2500) break;
        const within = tokens.filter((t) => t.s > p && t.e <= c);
        if (within.filter((t) => t.c).length >= 4) {
          seg = within;
          endChar = c + 1;
        }
        break;
      }
      if (!seg) {
        let j = i;
        const cap = Math.min(nextStart, i + 90);
        for (; j < cap; j++) {
          if (CLOSERS.has(tokens[j].w) && j > i + 3) break;
          // A new chain of narrators begins another report.
          // — from the «قال» that names who tells it, «قال الإمام أحمد: حدثنا»;
          // not «حدثنا رسول الله ﷺ», which is inside a report, nor «أنا».
          if ((tokens[j].w === W("حدثنا") || tokens[j].w === W("اخبرنا")) && j > i + 3 && !PROPHET.has(tokens[j + 1]?.w)) {
            let b = 1;
            while (b <= 4 && j - b > i + 3 && tokens[j - b].w !== W("قال") && tokens[j - b].w !== W("وقال")) b++;
            if (b <= 4 && j - b > i + 3) {
              j -= b;
              break;
            }
          }
          if (CLOSING_PAIRS.some((p) => p.every((w, k) => tokens[j + k]?.w === w)) && j > i + 3) break;
        }
        // «…ساق العرش" وقد رواه مسلم»: the «وقد» opens what comes after.
        while (j > i && LEAD_INS.has(tokens[j - 1].w)) j--;
        seg = tokens.slice(i, j);
        endChar = seg.length ? seg[seg.length - 1].e : 0;
      }
      const content = seg.filter((t) => t.c).length;
      if (content < 3 || seg.length < 5) continue;

      // The end of a report is never inside the Qurʾān or a note: it moves past it.
      for (const [a, b] of [...quoted, ...notes]) if (endChar > a && endChar < b) endChar = b;
      // A note right after it is the editor's, on it: the mark comes after the note.
      const after = /^\s*\[\[[\s\S]*?\]\]/.exec(text.slice(endChar));
      const editorNote = after ? after[0] : "";
      const markAt = endChar + editorNote.length;
      lastEnd = endChar;

      const segEndToken = tokens.findIndex((t) => t.s >= endChar);
      const tail = tokens.slice(segEndToken < 0 ? tokens.length : segEndToken, Math.min(nextStart + 0, (segEndToken < 0 ? tokens.length : segEndToken) + 25));
      const head = tokens.slice(Math.max(0, at - 30), at);
      const au = named([...head, ...tail]);
      const ed = editorNote ? named(tokenize(editorNote.slice(2, -2)).tokens) : "";
      out.push({ start: tokens[at].s, end: markAt, seg, content, au, ed, prophetic });
    }
    return out;
  }

  // The work, passage by passage.
  const dir = new URL(`${work}/`, TAFSIR);
  const files = readdirSync(dir).filter((f) => /^\d+-\d+\.json$/.test(f));
  const marks = {};
  const stats = { reports: 0, found: 0, near: 0, none: 0, sahihayn: 0, sound: 0, weak: 0, otherFound: 0, attributed: 0, confirmed: 0, elsewhere: 0, unmatched: 0, notHeld: 0 };
  const samples = [];
  const forAyat = [];
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

  for (const f of files) {
    const surah = parseInt(f, 10);
    for (const [from, to, text] of JSON.parse(readFileSync(new URL(f, dir), "utf8")).passages) {
      const paras = paragraphs(text, work);
      const list = [];
      paras.forEach((p, pi) => {
        if (p.heading) return;
        let prev = null;
        for (const rep of reportsIn(p.text)) {
          const cands = candidates(rep.seg);
          const ranked = cands
            .map((c) => ({ ...c, st: standing(c, rep.content) }))
            .filter((c) => c.st)
            .sort((a, b) => b.coverage - a.coverage || b.longest - a.longest || rankOf(a.collection) - rankOf(b.collection));
          // Named by the author or his editor, and near in that collection: found.
          const named = new Set([...rep.au, ...rep.ed].filter((c) => NAMED[c]).map((c) => NAMED[c]));
          for (const c of ranked) if (c.st === "n" && named.has(c.collection)) c.st = "f";

          // One hadith of each collection, the nearest; the gathering books
          // only where no book of its own has it.
          const best = new Map();
          for (const c of ranked) if (c.st === "f" && !best.has(c.collection)) best.set(c.collection, c);
          // The same hadith in al-Bukhārī or Muslim is often worded a little
          // apart from the Sunan's: where the report is found elsewhere, their
          // nearer hadith is taken with it.
          if (best.size) for (const c of ranked) if (c.st === "n" && !best.has(c.collection) && (c.collection === "bukhari" || c.collection === "muslim") && c.coverage >= 0.4) best.set(c.collection, c);
          let found = [...best.values()];
          if (found.some((c) => PRIMARY.includes(c.collection))) found = found.filter((c) => PRIMARY.includes(c.collection));
          found.sort((a, b) => rankOf(a.collection) - rankOf(b.collection));
          const near = found.length ? null : ranked.find((c) => c.st === "n");
          const st = found.length ? "f" : near ? "n" : "x";
          // Not found, and the author did not say the Prophet ﷺ said it, or
          // there is too little of it to have looked for: not a report to mark.
          if (st === "x" && (!rep.prophetic || rep.content < 5)) continue;
          const ids = found.length ? found.map((c) => c.id) : near ? [near.id] : [];

          // A report cut in two by a second «قال رسول الله ﷺ» inside it, both
          // halves found in the same hadith: one report.
          if (prev && st === "f" && prev.st === "f" && prev.ids.some((id) => ids.includes(id))) {
            prev.end = rep.end;
            prev.ids = [...new Set([...prev.ids, ...ids])];
            prev.au = [...new Set(prev.au + rep.au)].join("");
            prev.ed = [...new Set(prev.ed + rep.ed)].join("");
            continue;
          }
          const mark = { para: pi, start: rep.start, end: rep.end, st, ids, au: rep.au, ed: rep.ed, words: rep.seg.filter((t) => t.c).map((t) => t.w) };
          list.push(mark);
          prev = mark;

          if (random() < 0.04 && samples.length < 400) {
            const h = ids.length ? records[ids[0]] : null;
            const c = found[0] ?? near;
            samples.push({
              at: `${surah}:${from}`,
              st,
              why: c ? `run ${c.longest}/${c.longestAll}, ${Math.round(c.coverage * 100)}%` : "",
              text: p.text.slice(rep.start, rep.end).replace(/\[\[[\s\S]*?\]\]/g, "").replace(/\s+/g, " ").slice(0, 220),
              hadith: h ? `${h[0]} ${h[1]}: ${h[5].replace(VOWELS, "").replace(/\s+/g, " ").slice(0, 220)}` : "—",
            });
          }
        }
      });
      if (!list.length) continue;

      for (const m of list) {
        stats.reports++;
        if (m.st === "f") {
          stats.found++;
          const cols = m.ids.map((id) => records[id][0]);
          if (cols.some((c) => c === "bukhari" || c === "muslim")) stats.sahihayn++;
          else {
            const gs = m.ids.map(albani).filter(Boolean);
            if (gs.some((g) => g[3] === "s")) stats.sound++;
            else if (gs.some((g) => g[3] === "w" || g[3] === "m")) stats.weak++;
            else stats.otherFound++;
          }
        } else if (m.st === "n") stats.near++;
        else stats.none++;
        const held = [...new Set([...m.au])].filter((c) => NAMED[c]);
        if ([...m.au].some((c) => !NAMED[c]) && !held.length) stats.notHeld++;
        if (held.length) {
          stats.attributed++;
          const cols = m.st === "f" ? m.ids.map((id) => records[id][0]) : [];
          if (held.some((c) => cols.includes(NAMED[c]))) stats.confirmed++;
          else if (cols.length) stats.elsewhere++;
          else stats.unmatched++;
        }
        forAyat.push({ surah, from, to, st: m.st, ids: m.ids, au: m.au + m.ed, words: m.words, text: paras[m.para].text.slice(m.start, m.end) });
      }
      marks[`${surah}:${from}`] = list.map((m) => [m.para, m.start, m.end, m.st, m.ids, m.au, m.ed]);
    }
  }

  // The measure: Ibn Kathīr's editor's numbers.
  let gold = null;
  if (work === "ibn-katheer") {
    const LETTER = { b: "bukhari", m: "muslim", d: "abudawud", t: "tirmidhi", n: "nasai", j: "ibnmajah" };
    const counts = { items: 0, right: 0, sameHadithElsewhere: 0, wrong: 0, near: 0, nearRight: 0, missed: 0, notReached: 0 };
    const wrongs = [];
    const missed = [];
    for (let s = 1; s <= 114; s++) {
      const file = new URL(`${s}.json`, GOLD);
      if (!existsSync(file)) continue;
      for (const [from, to, letter, num, ar] of JSON.parse(readFileSync(file, "utf8")).items) {
        const want = byNumber.get(`${LETTER[letter]}:${parseInt(num, 10)}`) ?? [];
        if (!want.length) continue;
        counts.items++;
        const goldWords = new Set(arabicWords(ar).filter((w) => !STOP.has(w)));
        // The report of his these words are: the mark on those ayat that shares most of them.
        const here = forAyat.filter((m) => m.surah === s && m.from <= to && m.to >= from);
        let bestMark = null;
        let bestShare = 0;
        for (const m of here) {
          const shared = m.words.filter((w) => goldWords.has(w)).length;
          const share = m.words.length ? shared / m.words.length : 0;
          if (shared >= 4 && share > bestShare) {
            bestShare = share;
            bestMark = m;
          }
        }
        if (!bestMark || bestShare < 0.4) {
          counts.notReached++;
          if (missed.length < 25) missed.push(`${s}:${from} ${LETTER[letter]} ${num} — no report of his read there carries its words`);
          continue;
        }
        const m = bestMark;
        // The same hadith, by the words the report and the right one share:
        // a chain of other names, or a longer or shorter telling, is still it.
        const core = m.words.filter((w) => goldWords.has(w));
        const sameText = (id) => {
          const w = new Set(tokensOf[id]);
          return core.filter((x) => w.has(x)).length / Math.max(1, core.length);
        };
        if (m.st === "f") {
          if (m.ids.some((id) => want.includes(id))) counts.right++;
          else if (m.ids.some((id) => sameText(id) >= 0.75)) counts.sameHadithElsewhere++;
          else {
            counts.wrong++;
            if (wrongs.length < 400) wrongs.push(`${s}:${from} wanted ${LETTER[letter]} ${num}, found ${m.ids.map((id) => `${records[id][0]} ${records[id][1]}`).join(", ")} — «${m.text.replace(/\[\[[\s\S]*?\]\]/g, "").replace(/\s+/g, " ").slice(0, 120)}»`);
          }
        } else if (m.st === "n") {
          counts.near++;
          if (m.ids.some((id) => want.includes(id) || sameText(id) >= 0.75)) counts.nearRight++;
        } else {
          counts.missed++;
          if (missed.length < 25) missed.push(`${s}:${from} ${LETTER[letter]} ${num} — «${m.text.replace(/\[\[[\s\S]*?\]\]/g, "").replace(/\s+/g, " ").slice(0, 120)}»`);
        }
      }
    }
    gold = { counts, wrongs, missed };
  }

  parentPort.postMessage({
    work,
    stats,
    marks,
    gold,
    samples,
    forAyat: forAyat.map(({ surah, from, to, st, ids, au, words, text }) => ({ surah, from, to, st, ids, au, words: st === "x" ? words : undefined, text: st === "f" ? undefined : text })),
  });

  function inside(ranges, at) {
    return ranges.some(([a, b]) => at >= a && at < b);
  }
}

// ── writing it out ───────────────────────────────────────────────────────────

async function write(index, works, results, started) {
  const records = [];
  for (let k = 0; ; k++) {
    const file = new URL(`t/${k}.json.gz`, SUNNAH);
    if (!existsSync(file)) break;
    for (const r of JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"))) records.push(r);
  }
  await rm(OUT, { recursive: true, force: true });
  await mkdir(new URL("w/", OUT), { recursive: true });
  await mkdir(new URL("ayah/", OUT), { recursive: true });
  await mkdir(new URL("back/", OUT), { recursive: true });
  const gz = (o) => gzipSync(JSON.stringify(o), { level: 9 });

  const workIndex = new Map(works.map((w, i) => [w, i]));
  for (const r of results) await writeFile(new URL(`w/${r.work}.json.gz`, OUT), gz({ v: FORMAT, work: r.work, marks: r.marks }));

  // For each ayah: the hadith found, each once, with who brings it; the near
  // ones; and the reports not found, gathered where two works give one report.
  const AYAT = surahLengths();
  const ayah = AYAT.map((n) => Array.from({ length: n }, () => []));
  for (const r of results) {
    const wi = workIndex.get(r.work);
    for (const m of r.forAyat) {
      const last = Math.min(m.to, AYAT[m.surah - 1]);
      for (let a = m.from; a <= last; a++) ayah[m.surah - 1][a - 1].push({ ...m, wi });
    }
  }
  const back = new Map();
  let ayatWith = 0;
  for (let s = 1; s <= 114; s++) {
    const out = ayah[s - 1].map((list) => {
      if (!list.length) return 0;
      ayatWith++;
      // Found: hadith that stand together in one report are one entry.
      const parent = new Map();
      const find = (x) => {
        while (parent.get(x) !== x) x = parent.get(x);
        return x;
      };
      const union = (a, b) => parent.set(find(a), find(b));
      for (const m of list) if (m.st === "f") for (const id of m.ids) if (!parent.has(id)) parent.set(id, id);
      for (const m of list) if (m.st === "f") for (const id of m.ids.slice(1)) union(m.ids[0], id);
      const groups = new Map();
      for (const m of list) {
        if (m.st !== "f") continue;
        const root = find(m.ids[0]);
        if (!groups.has(root)) groups.set(root, { ids: new Set(), by: new Map(), au: new Set() });
        const g = groups.get(root);
        m.ids.forEach((id) => g.ids.add(id));
        g.by.set(m.wi, [m.from, m.to]);
        for (const c of m.au) g.au.add(c);
      }
      // Near: by the hadith it is near, unless that hadith was found for another work.
      const near = new Map();
      for (const m of list) {
        if (m.st !== "n") continue;
        const id = m.ids[0];
        if (parent.has(id)) {
          const g = groups.get(find(id));
          if (!g.by.has(m.wi)) g.by.set(m.wi, [m.from, m.to, 1]);
          continue;
        }
        if (!near.has(id)) near.set(id, { by: new Map(), text: tidy(m.text) });
        near.get(id).by.set(m.wi, [m.from, m.to]);
      }
      // Not found: one report as two works word it, gathered by shared words.
      const none = [];
      for (const m of list) {
        if (m.st !== "x") continue;
        const words = new Set(m.words);
        const same = none.find((n) => jaccard(n.words, words) >= 0.5);
        if (same) {
          if (!same.by.has(m.wi)) same.by.set(m.wi, [m.from, m.to]);
          for (const c of m.au) same.au.add(c);
          continue;
        }
        none.push({ words, by: new Map([[m.wi, [m.from, m.to]]]), au: new Set(m.au), text: tidy(m.text) });
      }
      const byList = (by) => [...by].map(([wi, [from, to, near]]) => (near ? [wi, from, to, 1] : [wi, from, to]));
      const found = [...groups.values()]
        .map((g) => [[...g.ids].sort((a, b) => rankOf(records[a][0]) - rankOf(records[b][0]) || a - b), byList(g.by), [...g.au].join("")])
        .sort((a, b) => b[1].length - a[1].length || rankOf(records[a[0][0]][0]) - rankOf(records[b[0][0]][0]));
      return [found, [...near].map(([id, n]) => [id, byList(n.by), n.text]).sort((a, b) => b[1].length - a[1].length), none.map((n) => [n.text, byList(n.by), [...n.au].join("")]).sort((a, b) => b[1].length - a[1].length)];
    });
    for (let k = 0; k * AYAH_BLOCK < out.length; k++) {
      const ayat = out.slice(k * AYAH_BLOCK, (k + 1) * AYAH_BLOCK);
      if (ayat.some((a) => a !== 0)) await writeFile(new URL(`ayah/${s}-${k}.json.gz`, OUT), gz({ v: FORMAT, surah: s, first: k * AYAH_BLOCK + 1, ayat }));
    }
  }

  // Back from each hadith to the ayat it is brought on, and by whom.
  for (const r of results) {
    const wi = workIndex.get(r.work);
    const seen = new Set();
    for (const m of r.forAyat) {
      if (m.st !== "f") continue;
      for (const id of m.ids) {
        const key = `${id}|${m.surah}:${m.from}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const k = Math.floor(id / BACK_CHUNK);
        if (!back.has(k)) back.set(k, {});
        (back.get(k)[id] ??= []).push([wi, m.surah, m.from, m.to]);
      }
    }
  }
  for (const [k, list] of back) {
    for (const id of Object.keys(list)) list[id].sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
    await writeFile(new URL(`back/${k}.json.gz`, OUT), gz(list));
  }

  const stats = Object.fromEntries(results.map((r) => [r.work, r.stats]));
  const total = Object.values(stats).reduce((t, s) => {
    for (const [k, v] of Object.entries(s)) t[k] = (t[k] ?? 0) + v;
    return t;
  }, {});
  const gold = results.find((r) => r.gold)?.gold ?? null;
  const built = new Date().toISOString().slice(0, 10);
  await writeFile(
    new URL("index.json", OUT),
    JSON.stringify({ v: FORMAT, built, sunnah: index.built, backChunk: BACK_CHUNK, ayahBlock: AYAH_BLOCK, works, stats, total, gold: gold?.counts ?? null, ayat: ayatWith }),
  );
  await writeFile(REPORT, report({ built, index, stats, total, gold, results, ayatWith }), "utf8");
  console.log(
    `\n${total.reports.toLocaleString()} reports in ${works.length} works: ${total.found.toLocaleString()} found, ${total.near.toLocaleString()} near, ${total.none.toLocaleString()} not found. ` +
      `${ayatWith.toLocaleString()} ayat. ${gold ? `Ibn Kathīr's numbers: ${gold.counts.right + gold.counts.sameHadithElsewhere}/${gold.counts.items} found, ${gold.counts.wrong} wrong. ` : ""}` +
      `${Math.round((Date.now() - started) / 1000)}s. Report: docs/TAKHRIJ-CHECK.md`,
  );
}

function tidy(text) {
  return text
    .replace(/\[\[[\s\S]*?\]\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);
}

function jaccard(a, b) {
  let k = 0;
  for (const x of a) if (b.has(x)) k++;
  return k / Math.max(1, a.size + b.size - k);
}

function surahLengths() {
  return [
    7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
  ];
}

function report({ built, index, stats, total, gold, results, ayatWith }) {
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const rows = Object.entries(stats)
    .filter(([, s]) => s.reports)
    .sort((a, b) => b[1].reports - a[1].reports)
    .map(([w, s]) => `| ${w} | ${s.reports} | ${s.found} (${pct(s.found, s.reports)}) | ${s.sahihayn} | ${s.sound} | ${s.weak} | ${s.near} | ${s.none} | ${s.attributed ? `${s.confirmed}/${s.attributed}` : "—"} |`)
    .join("\n");
  const sample = [];
  for (const r of results) for (const x of r.samples) sample.push({ work: r.work, ...x });
  let seed = 11;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  sample.sort(() => random() - 0.5);
  const show = (st, n) =>
    sample
      .filter((x) => x.st === st)
      .slice(0, n)
      .map((x) => `- **${x.work} ${x.at}** (${x.why})\n  - tafsir: «${x.text}»\n  - copy: ${x.hadith}`)
      .join("\n");
  const g = gold?.counts;
  return `# Takhrīj: the hadith in the tafsirs, checked against sunnah.com

Written by \`npm run gen:takhrij\` on ${built}, from the build of the
sunnah.com copy dated ${index.built}. It says what was found and how well
the finding does; nothing in it is a ruling.

## The shelf

${total.reports} reports of what the Prophet ﷺ said or did, in ${Object.keys(stats).length} works:
${total.found} found in the copy (${pct(total.found, total.reports)}), ${total.near} only near
(${pct(total.near, total.reports)}), ${total.none} not found (${pct(total.none, total.reports)}).
${ayatWith} ayat have a report brought on them.

"Found" counts a report once, whatever number of collections it was found in.
Of those found: in al-Bukhārī or Muslim, ${total.sahihayn}; otherwise graded sound by
al-Albānī, ${total.sound}; otherwise graded weak by him, ${total.weak}.
"Named" is where the author says which collection has it and it is one the copy
holds: found there / named.

| Work | Reports | Found | Ṣaḥīḥayn | al-Albānī sound | al-Albānī weak | Near | Not found | Named: found there |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
${rows}

Not found is not weak. Most of Aḥmad's Musnad, al-Ṭabarānī, al-Ḥākim,
al-Bayhaqī, al-Dāraquṭnī, Ibn Ḥibbān and the Muwaṭṭaʾ are not in the copy, and
a report quoted in other words than the collection's may be missed.

## The measure: Ibn Kathīr's editor's numbers

${
  g
    ? `${g.items} reports Ibn Kathīr brings, whose number his editor gives and whose words
sunnah.com confirms (the ayah study's Sunnah tier).

| | |
|---|---:|
| Found, under that number | ${g.right} |
| Found, as the same hadith in another collection | ${g.sameHadithElsewhere} |
| **Found, but another hadith** | **${g.wrong}** |
| Only near | ${g.near} (${g.nearRight} of them the right hadith) |
| Not found | ${g.missed} |
| Not read as a report of the Prophet ﷺ | ${g.notReached} |

Found and right: ${pct(g.right + g.sameHadithElsewhere, g.right + g.sameHadithElsewhere + g.wrong)} of what was found.
Found at all: ${pct(g.right + g.sameHadithElsewhere, g.items)} of the ${g.items}.

Found, but another hadith:
${gold.wrongs.map((w) => `- ${w}`).join("\n") || "None."}

Missed (the first of them):
${gold.missed.map((w) => `- ${w}`).join("\n") || "None."}`
    : "Ibn Kathīr was not read this time."
}

## A sample to read by hand

Found:
${show("f", 30)}

Near:
${show("n", 15)}

Not found:
${show("x", 15)}
`;
}
