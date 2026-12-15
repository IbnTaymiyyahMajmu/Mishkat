/**
 * sunnah.com, kept on this machine.
 *
 * Sunnah.com issued Mishkāt an API key on 2026-12-15 with three conditions:
 * the key is never bundled with the app; the data is fetched with it into a
 * cache of our own that the app is served from; and that cache is refreshed
 * at least once a month, for the corrections they make. The plan is capped at
 * 5 requests a second and 5,000 a day.
 *
 * So this script is the only thing that ever holds the key. It reads it from
 * `.env.local` (`SUNNAH_API_KEY`, which must never be given a `NEXT_PUBLIC_`
 * prefix) and keeps every book of every collection the API serves, one
 * gzipped file a book (scripts/sunnah-cache.mjs). The generator
 * (`npm run gen:sunnah`) reads only that copy, and what it writes into
 * `public/sunnah` is the site's own cache, as sunnah.com asked.
 *
 * Why the API and not the SQL dump their message also offers: the dump's
 * address sits behind a Cloudflare challenge that answers a script with 403,
 * and getting past a bot check is not ours to do. The API is enough. It does
 * not list a collection whole, but it lists a book a hundred hadith at a time,
 * so every collection that has text comes to about 1,100 requests, a quarter
 * of one day's allowance. The script keeps to 4 a second across four books
 * fetched at once, counts what it has asked today, and stops short of the cap;
 * run it again the next day and it goes on from the book it stopped at.
 *
 *   npm run mirror:sunnah             fetch what is missing or over 30 days old
 *   npm run mirror:sunnah -- --check  say what is kept and how old; fetch nothing
 *   npm run mirror:sunnah -- --all    fetch everything again, whatever its age
 */
import { mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { SUNNAH_CACHE, STALE_DAYS, ageDays, bookFile, keptBooks, keptCollections, readKept } from "./sunnah-cache.mjs";

const API = "https://api.sunnah.com/v1/";
/** Their plan allows 5,000 a day; this leaves room for anything asked by hand. */
const DAILY_CAP = 4500;
/** Their plan allows 5 a second. */
const GAP_MS = 250;
const AT_ONCE = 4;

const args = new Set(process.argv.slice(2));
const checkOnly = args.has("--check");
const everything = args.has("--all");

try {
  process.loadEnvFile(new URL("../.env.local", import.meta.url));
} catch {
  /* the key may come from the environment instead */
}
const KEY = process.env.SUNNAH_API_KEY;
if (!checkOnly && !KEY) {
  console.error("No SUNNAH_API_KEY in .env.local or in the environment.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await mkdir(SUNNAH_CACHE, { recursive: true });

// The allowance is counted by the UTC day.
const budgetFile = new URL("budget.json", SUNNAH_CACHE);
const budget = await readKept(budgetFile, {});
const day = new Date().toISOString().slice(0, 10);
let asked = budget[day] ?? 0;
const saveBudget = () => writeFile(budgetFile, JSON.stringify(budget), "utf8");

/** The next moment a request may start, shared by every book being fetched. */
let nextSlot = 0;
async function slot() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + GAP_MS;
  if (at > now) await sleep(at - now);
}

class Spent extends Error {}
/** Their server answered with an error in the body, under a 200. */
class Refused extends Error {}

/** One request: paced, counted, retried on a busy or failing server. */
async function ask(path) {
  for (let attempt = 1; ; attempt++) {
    if (asked >= DAILY_CAP) throw new Spent();
    await slot();
    asked++;
    budget[day] = asked;
    let res;
    try {
      res = await fetch(API + path, { headers: { "X-API-Key": KEY } });
    } catch (error) {
      if (attempt >= 5) throw error;
      await sleep(1000 * attempt);
      continue;
    }
    if (res.ok) {
      const j = await res.json();
      if (j?.error) throw new Refused(`${j.error.code} for ${path}: ${j.error.details}`);
      return j;
    }
    // Too many at once: wait, longer each time. Their limit is per second,
    // but a burst from four books can still trip it.
    if (res.status === 429 || res.status >= 500) {
      if (attempt >= 8) throw new Error(`${res.status} for ${path}, eight times`);
      await sleep((res.status === 429 ? 5000 : 2000) * attempt);
      continue;
    }
    throw new Error(`${res.status} for ${path}: ${(await res.text()).slice(0, 200)}`);
  }
}

/** Every page of a list, joined. */
async function all(path) {
  const data = [];
  let total = 0;
  for (let page = 1; ; page++) {
    const j = await ask(`${path}${path.includes("?") ? "&" : "?"}limit=100&page=${page}`);
    data.push(...j.data);
    total = j.total;
    if (!j.next || j.data.length < 100 || data.length >= total) break;
  }
  return { fetched: new Date().toISOString(), total, data };
}

/**
 * A book their server will not list — al-Tirmidhī's Book of Food answers every
 * page with an error — asked for a hadith at a time across the numbers the
 * book runs over. Those it still will not give are named in the file.
 */
async function oneByOne(c, b) {
  const book = (await keptBooks(c))?.data.find((x) => x.bookNumber === b);
  const from = Number(book?.hadithStartNumber);
  const to = Number(book?.hadithEndNumber);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 600) throw new Error(`${c} ${b} cannot be listed, and has no range to ask by`);
  const data = [];
  const unavailable = [];
  for (let n = from; n <= to; n++) {
    try {
      data.push(await ask(`collections/${c}/hadiths/${n}`));
    } catch (error) {
      if (error instanceof Spent) throw error;
      unavailable.push(n);
    }
  }
  return { fetched: new Date().toISOString(), total: data.length, data, unavailable };
}

const fresh = (kept) => kept && !everything && ageDays(kept.fetched) <= STALE_DAYS;

let stopped = false;
let fetched = 0;
let kept = 0;
let stale = 0;
let books = 0;
let oldest = null;

try {
  let collections = await keptCollections();
  if (!checkOnly && !(collections && !everything && ageDays(collections.fetched) <= 1)) {
    collections = await all("collections");
    await writeFile(new URL("collections.json", SUNNAH_CACHE), JSON.stringify(collections), "utf8");
  }
  if (!collections) {
    console.log("Nothing is kept yet. Run `npm run mirror:sunnah`.");
    process.exit(0);
  }

  // A collection whose totalAvailableHadith is 0 is a name in their catalogue
  // with no text behind it yet.
  const wanted = collections.data.filter((c) => Number(c.totalAvailableHadith) > 0);
  const queue = [];
  for (const c of wanted) {
    await mkdir(new URL(`${c.name}/`, SUNNAH_CACHE), { recursive: true });
    let list = await keptBooks(c.name);
    if (!checkOnly && !fresh(list)) {
      list = await all(`collections/${c.name}/books`);
      await writeFile(new URL(`${c.name}/books.json`, SUNNAH_CACHE), JSON.stringify(list), "utf8");
    }
    for (const b of list?.data ?? []) queue.push([c.name, b.bookNumber]);
  }
  books = queue.length;

  const work = [];
  for (const [c, b] of queue) {
    const k = await readKept(bookFile(c, b));
    if (k) {
      kept++;
      if (!oldest || k.fetched < oldest) oldest = k.fetched;
      if (ageDays(k.fetched) > STALE_DAYS) stale++;
    }
    if (!fresh(k)) work.push([c, b]);
  }

  if (!checkOnly) {
    let next = 0;
    const worker = async () => {
      while (next < work.length) {
        const [c, b] = work[next++];
        let list;
        try {
          list = await all(`collections/${c}/books/${encodeURIComponent(b)}/hadiths`);
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          list = await oneByOne(c, b);
          console.log(`  ${c} ${b}: their server would not list it (${error.message.slice(0, 60)}…); ${list.data.length} hadith asked for one by one${list.unavailable.length ? `, ${list.unavailable.length} unavailable` : ""}.`);
        }
        const had = await readKept(bookFile(c, b));
        await writeFile(
          bookFile(c, b),
          gzipSync(JSON.stringify({ fetched: list.fetched, collection: c, book: b, total: list.total, hadiths: list.data, ...(list.unavailable?.length ? { unavailable: list.unavailable } : {}) })),
        );
        if (!had) kept++;
        fetched++;
        if (fetched % 25 === 0) {
          await saveBudget();
          console.log(`  ${fetched} of ${work.length} books · now ${c} ${b} · ${asked} requests today`);
        }
      }
    };
    // A worker that meets the cap stops; the others finish the book in hand.
    const ends = await Promise.allSettled(Array.from({ length: AT_ONCE }, worker));
    const failed = ends.find((e) => e.status === "rejected" && !(e.reason instanceof Spent));
    if (failed) throw failed.reason;
    if (ends.some((e) => e.status === "rejected")) throw new Spent();
  }
} catch (error) {
  if (!(error instanceof Spent)) {
    await saveBudget();
    throw error;
  }
  stopped = true;
}

if (!checkOnly) await saveBudget();
console.log(
  checkOnly
    ? `${kept} of ${books} books kept; ${stale} over ${STALE_DAYS} days old; oldest fetched ${oldest?.slice(0, 10) ?? "—"}.`
    : `${fetched} books fetched; ${kept} of ${books} kept. ${asked} of ${DAILY_CAP} requests used today (${day}, UTC).` +
        (stopped ? " Stopped at today's cap: run it again tomorrow and it goes on from the book it stopped at." : ""),
);
