/**
 * The introductions in the site's other languages: what is to be translated,
 * where a translator finds the original Arabic, and whether a translation says
 * everything the English says and nothing else.
 *
 *   node scripts/intro-i18n.mjs strings <lang> <n>     what to translate, as JSON
 *   node scripts/intro-i18n.mjs refs <n>               the hadith and ayat each string names
 *   node scripts/intro-i18n.mjs ayah 15:87[-88]        the ayah, from the muṣḥaf text the site ships
 *   node scripts/intro-i18n.mjs qfind <arabic words>   which ayah has these words
 *   node scripts/intro-i18n.mjs hadith <book> <n>      the hadith in its own Arabic
 *   node scripts/intro-i18n.mjs check [lang] [n...]    (npm run check:intro-translations)
 *   node scripts/intro-i18n.mjs merge <lang> <n>       put a long surah written in parts together
 *   node scripts/intro-i18n.mjs pairs <lang> <n>       the English and the translation, line by line
 *   node scripts/intro-i18n.mjs stamp [lang] [n...]    record which English a translation was made from
 *
 * A translation is `public/intros/<lang>/<n>.json`: an object from a place in
 * the English introduction — `lede`, `names.0.note`, `occasions.2.story.1` — to
 * what is written there in that language. The page fetches the reader's one
 * file and puts each string where the English stood (lib/intros/translated.ts).
 * What is not written — numbers, the Arabic quoted from the scholars, the names
 * of the works, the standing of a report — is never in a translation, so a
 * translation cannot change it.
 *
 * The rule a translation is held to is the owner's: nothing added to the text
 * and nothing taken from it. This script cannot read meaning; it checks what
 * can be counted — every string there and no other, every ayah reference, every
 * number, every ﷺ, every mark of a report's standing and of a doubt — and leaves
 * the meaning to a reader, side by side (`pairs`).
 *
 * `stamp` writes src/content/intro-translations.json, a fingerprint of the
 * English each file was translated from. When an English introduction is
 * corrected, `check` says which translations of it are now behind.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const INTROS = new URL("src/content/intros/", ROOT);
const OUT = new URL("public/intros/", ROOT);
const STAMPS = new URL("src/content/intro-translations.json", ROOT);
const MORPH = new URL("public/corpus/morph/", ROOT);
const HADITH = new URL("node_modules/.cache/mishkat/", ROOT);

export const LANGS = ["ar", "ur", "fa", "ps", "es"];
const ARABIC_SCRIPT = new Set(["ar", "ur", "fa", "ps"]);

/**
 * What is not written, and so not translated: numbers, the quoted Arabic and
 * whose it is, the standing of a report as a key, the links to the hadith
 * collections, Ibn ʿĀshūr's own words, and a name's transliteration — which a
 * reader of Arabic script is not shown, and a reader of Spanish is shown as
 * the English has it.
 */
const KEPT = new Set(["surah", "arabic", "place", "period", "rank", "refs", "work", "quote", "ayah", "voices", "from", "to", "ayat"]);

/**
 * What an Arabic reader is not shown, because the Arabic is already in front
 * of them: al-Mukhtaṣar's aim (the page prints his own words above it), the
 * line saying what a quoted scholar says (his words are under it), and what a
 * name of the surah means (the name is Arabic).
 */
const NOT_IN_ARABIC = [/^aim$/, /\.says$/, /^names\.\d+\.meaning$/];

/** The strings of an introduction that a language translates, by place. */
export function strings(intro, lang) {
  const out = {};
  const walk = (value, path, key) => {
    if (key !== null && KEPT.has(key)) return;
    if (typeof value === "string") {
      out[path] = value;
      return;
    }
    if (Array.isArray(value)) value.forEach((v, i) => walk(v, path ? `${path}.${i}` : String(i), null));
    else if (value && typeof value === "object") for (const k of Object.keys(value)) walk(value[k], path ? `${path}.${k}` : k, k);
  };
  walk(intro, "", null);
  for (const path of Object.keys(out)) {
    if (/^names\.\d+\.name$/.test(path)) delete out[path];
    // Only the attested list shows what a scholar says; elsewhere it is not on the page.
    else if (/\.says$/.test(path) && !path.startsWith("revelation.attested.")) delete out[path];
    else if (lang === "ar" && NOT_IN_ARABIC.some((re) => re.test(path))) delete out[path];
  }
  return out;
}

const readIntro = (n) => JSON.parse(readFileSync(new URL(`${n}.json`, INTROS), "utf8"));
const fileOf = (lang, n) => new URL(`${lang}/${n}.json`, OUT);
const readTranslation = (lang, n) => {
  const file = fileOf(lang, n);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
};
const fingerprint = (obj) => createHash("sha1").update(JSON.stringify(obj)).digest("hex").slice(0, 12);

// ── what a string names ─────────────────────────────────────────────────────

/** `18:23`, `18:23–24` — as the page finds them to link (Prose, in SurahIntro). */
const AYAH = /(?<![\d:.])(\d{1,3}):(\d{1,3})(?:[–-](\d{1,3}))?(?![\d:])/g;
const ayahRefs = (s) => [...s.matchAll(AYAH)].map((m) => m[0].replace("-", "–"));

const BOOKS = [
  ["bukhari", /(?:Ṣaḥīḥ )?al-Bukhārī/],
  ["muslim", /(?:Ṣaḥīḥ )?Muslim/],
  ["abudawud", /Abū Dāwūd/],
  ["tirmidhi", /al-Tirmidhī/],
  ["nasai", /al-Nasāʾī/],
  ["ibnmajah", /Ibn Mājah/],
];

/** "(al-Bukhārī 756, Muslim 394)", "Ṣaḥīḥ Muslim, 809", "al-Tirmidhī (3364)". */
function hadithRefs(s) {
  const out = [];
  for (const [book, name] of BOOKS) {
    const re = new RegExp(`${name.source},? \\(?(\\d{1,4})`, "g");
    for (const m of s.matchAll(re)) out.push(`${book} ${m[1]}`);
  }
  return out;
}

// ── the original Arabic ─────────────────────────────────────────────────────

const morph = new Map();
function ayahText(surah, ayah) {
  if (!morph.has(surah)) morph.set(surah, JSON.parse(readFileSync(new URL(`${surah}.json`, MORPH), "utf8")).ayat);
  const words = morph.get(surah)[ayah - 1];
  if (!words) return null;
  return words.map((segments) => segments.map((s) => s[0]).join("")).join(" ");
}

const plain = (s) =>
  s
    .normalize("NFC")
    .replace(/[ً-ٰٟۖ-ۭـ]/g, "")
    .replace(/[ٱأإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();

const collections = new Map();
function hadithText(book, number) {
  if (!collections.has(book)) {
    const file = new URL(`hadith-ara-${book}.json`, HADITH);
    if (!existsSync(file)) return null;
    collections.set(book, JSON.parse(readFileSync(file, "utf8")).hadiths);
  }
  const all = collections.get(book);
  // Ṣaḥīḥ Muslim is cited by ʿAbd al-Bāqī's number, which the corpus keeps as
  // "804.01" for 804a; the others by the corpus's own number.
  const found =
    book === "muslim"
      ? all.filter((h) => Math.floor(parseFloat(h.arabicnumber)) === Number(number))
      : all.filter((h) => Number(h.hadithnumber) === Number(number));
  return found.map((h) => ({
    number: book === "muslim" ? String(h.arabicnumber) : String(h.hadithnumber),
    text: h.text.replace(/[‎‏]/g, "").replace(/\s+/g, " ").trim(),
  }));
}

// ── checking a translation ──────────────────────────────────────────────────

const MARKS = /[{](hasan|disputed|reported)[}]/g;
const DOUBTS = /[{][?][^}]*[}]/g;
const count = (s, re) => (s.match(re) ?? []).length;
const multiset = (list) => list.slice().sort().join(" ");
const digits = (s) => s.match(/\d+/g) ?? [];

/**
 * What is wrong with one string, as errors (must be fixed) and warnings (to be
 * looked at by a reader: a string much shorter or longer than the English may
 * have lost or gained something).
 */
function inspect(lang, path, en, tr) {
  const errors = [];
  const warnings = [];
  if (typeof tr !== "string" || !tr.trim()) return { errors: ["empty"], warnings };
  for (const rank of ["hasan", "disputed", "reported"]) {
    const a = count(en, new RegExp(`[{]${rank}[}]`, "g"));
    const b = count(tr, new RegExp(`[{]${rank}[}]`, "g"));
    if (a !== b) errors.push(`{${rank}} ×${a} in English, ×${b} here`);
  }
  if (count(en, DOUBTS) !== count(tr, DOUBTS)) errors.push(`{?…} ×${count(en, DOUBTS)} in English, ×${count(tr, DOUBTS)} here`);
  if (/[{][?][}]/.test(tr)) errors.push("{?} with no reason in it");
  const stray = tr.replace(MARKS, "").replace(DOUBTS, "");
  if (/[{}]/.test(stray)) errors.push("a brace that is not one of the marks");
  if (multiset(ayahRefs(en)) !== multiset(ayahRefs(tr)))
    errors.push(`ayah references differ: English [${ayahRefs(en).join(", ")}], here [${ayahRefs(tr).join(", ")}]`);
  const enDigits = digits(en.replace(AYAH, ""));
  const trDigits = digits(tr.replace(AYAH, ""));
  const missing = enDigits.filter((d) => {
    const i = trDigits.indexOf(d);
    if (i < 0) return true;
    trDigits.splice(i, 1);
    return false;
  });
  if (missing.length) errors.push(`numbers missing: ${missing.join(", ")}`);
  if (/[٠-٩۰-۹]/.test(tr)) errors.push("Arabic-Indic digits: the site writes 0–9");
  if (count(en, /ﷺ/g) !== count(tr, /ﷺ/g)) errors.push(`ﷺ ×${count(en, /ﷺ/g)} in English, ×${count(tr, /ﷺ/g)} here`);
  if (ARABIC_SCRIPT.has(lang)) {
    const latin = tr.replace(MARKS, "").match(/[A-Za-zÀ-ɏḀ-ỿ]{2,}/g);
    if (latin) errors.push(`Latin letters left: ${[...new Set(latin)].slice(0, 6).join(", ")}`);
  } else if (en.length > 24 && tr === en) {
    warnings.push("identical to the English");
  }
  const ratio = tr.length / Math.max(1, en.length);
  const [lo, hi] = ARABIC_SCRIPT.has(lang) ? [0.5, 1.9] : [0.75, 1.9];
  if (en.length > 60 && (ratio < lo || ratio > hi)) warnings.push(`length ${Math.round(ratio * 100)}% of the English`);
  const opens = count(tr, /[“«]/g);
  const closes = count(tr, /[”»]/g);
  if (opens !== closes) warnings.push(`quotation marks unbalanced: ${opens} open, ${closes} close`);
  return { errors, warnings };
}

function checkOne(lang, n, stamps) {
  const en = strings(readIntro(n), lang);
  const tr = readTranslation(lang, n);
  if (!tr) return { missing: true, errors: [], warnings: [] };
  const errors = [];
  const warnings = [];
  for (const path of Object.keys(en)) {
    if (!(path in tr)) {
      errors.push(`${path}: not translated`);
      continue;
    }
    const r = inspect(lang, path, en[path], tr[path]);
    errors.push(...r.errors.map((e) => `${path}: ${e}`));
    warnings.push(...r.warnings.map((w) => `${path}: ${w}`));
  }
  for (const path of Object.keys(tr)) if (!(path in en)) errors.push(`${path}: not in the English`);
  const stamp = stamps?.[lang]?.[n];
  if (stamp && stamp !== fingerprint(en)) warnings.push("the English has changed since this was translated");
  return { missing: false, errors, warnings };
}

// ── the commands ────────────────────────────────────────────────────────────

const [command, ...rest] = process.argv.slice(2);
const surahs = (list) => (list.length ? list.map(Number) : Array.from({ length: 114 }, (_, i) => i + 1));
const parseLangs = (word) => (word && LANGS.includes(word) ? [word] : LANGS);

if (command === "strings") {
  const [lang, n] = rest;
  console.log(JSON.stringify(strings(readIntro(Number(n)), lang), null, 2));
} else if (command === "refs") {
  const intro = readIntro(Number(rest[0]));
  const all = strings(intro, "es");
  const out = {};
  for (const [path, s] of Object.entries(all)) {
    const a = ayahRefs(s);
    const h = hadithRefs(s);
    if (a.length || h.length) out[path] = { ayat: a, hadith: h };
  }
  intro.virtues?.forEach((v, i) => {
    if (v.refs?.length) out[`virtues.${i}`] = { ...(out[`virtues.${i}`] ?? {}), hadith: v.refs.map((r) => `${r.book} ${r.number}`) };
  });
  console.log(JSON.stringify(out, null, 2));
} else if (command === "ayah") {
  for (const ref of rest) {
    const m = /^(\d+):(\d+)(?:[-–](\d+))?$/.exec(ref);
    if (!m) {
      console.log(`${ref}: write it as 15:87 or 15:87-88`);
      continue;
    }
    const s = Number(m[1]);
    for (let a = Number(m[2]); a <= Number(m[3] ?? m[2]); a++) console.log(`${s}:${a}  ${ayahText(s, a) ?? "(no such ayah)"}`);
  }
} else if (command === "qfind") {
  const wanted = plain(rest.join(" "));
  let found = 0;
  for (let s = 1; s <= 114 && found < 20; s++) {
    const ayat = JSON.parse(readFileSync(new URL(`${s}.json`, MORPH), "utf8")).ayat;
    ayat.forEach((_, i) => {
      const text = ayahText(s, i + 1);
      if (found < 20 && plain(text).includes(wanted)) {
        console.log(`${s}:${i + 1}  ${text}`);
        found++;
      }
    });
  }
  if (!found) console.log("not found — try fewer words, without vowel marks");
} else if (command === "hadith") {
  const [book, number] = rest;
  const found = hadithText(book, number);
  if (found === null) console.log(`no copy of ${book} here: the six books are bukhari muslim abudawud tirmidhi nasai ibnmajah`);
  else if (!found.length) console.log(`${book} ${number}: not in the corpus`);
  else for (const h of found) console.log(`${book} ${h.number}\n${h.text}\n`);
} else if (command === "merge") {
  // A long surah may be written in parts — <n>.part1.json, <n>.part2.json — and
  // put together here, in the English order, with the parts removed.
  const [lang, n] = rest;
  const dir = new URL(`${lang}/`, OUT);
  const parts = readdirSync(dir)
    .filter((f) => new RegExp(`^${n}\\.part\\d+\\.json$`).test(f))
    .sort((a, b) => Number(a.match(/part(\d+)/)[1]) - Number(b.match(/part(\d+)/)[1]));
  if (!parts.length) {
    console.log(`no parts of ${lang}/${n} to merge`);
  } else {
    const all = Object.assign({}, readTranslation(lang, Number(n)) ?? {}, ...parts.map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"))));
    const order = Object.keys(strings(readIntro(Number(n)), lang));
    const out = {};
    for (const path of order) if (path in all) out[path] = all[path];
    for (const path of Object.keys(all)) if (!(path in out)) out[path] = all[path];
    writeFileSync(fileOf(lang, n), JSON.stringify(out, null, 1) + "\n");
    for (const f of parts) unlinkSync(new URL(f, dir));
    console.log(`merged ${parts.length} parts into ${lang}/${n}.json`);
  }
} else if (command === "pairs") {
  const [lang, n] = rest;
  const en = strings(readIntro(Number(n)), lang);
  const tr = readTranslation(lang, Number(n)) ?? {};
  for (const [path, s] of Object.entries(en)) console.log(`── ${path}\nEN  ${s}\n${lang.toUpperCase()}  ${tr[path] ?? "(missing)"}\n`);
} else if (command === "check") {
  const langs = parseLangs(rest[0]);
  const list = surahs(LANGS.includes(rest[0]) ? rest.slice(1) : rest);
  const stamps = existsSync(STAMPS) ? JSON.parse(readFileSync(STAMPS, "utf8")) : {};
  let errors = 0;
  let warnings = 0;
  let missing = 0;
  for (const lang of langs) {
    for (const n of list) {
      const r = checkOne(lang, n, stamps);
      if (r.missing) {
        missing++;
        continue;
      }
      if (r.errors.length || r.warnings.length) console.log(`${lang}/${n}.json`);
      for (const e of r.errors) console.log(`  ✗ ${e}`);
      for (const w of r.warnings) console.log(`  · ${w}`);
      errors += r.errors.length;
      warnings += r.warnings.length;
    }
  }
  console.log(`\n${errors} errors, ${warnings} to look at, ${missing} not translated yet (${langs.join(" ")} × ${list.length})`);
  process.exitCode = errors ? 1 : 0;
} else if (command === "stamp") {
  const langs = parseLangs(rest[0]);
  const list = surahs(LANGS.includes(rest[0]) ? rest.slice(1) : rest);
  const stamps = existsSync(STAMPS) ? JSON.parse(readFileSync(STAMPS, "utf8")) : {};
  for (const lang of langs) {
    stamps[lang] ??= {};
    for (const n of list) if (readTranslation(lang, n)) stamps[lang][n] = fingerprint(strings(readIntro(n), lang));
  }
  writeFileSync(STAMPS, JSON.stringify(stamps, null, 1) + "\n");
  console.log(`stamped ${langs.join(" ")}`);
} else {
  console.log(readFileSync(new URL(import.meta.url)).toString().split("*/")[0]);
}
