/**
 * The copy of sunnah.com this machine keeps, as the scripts read it.
 *
 * `npm run mirror:sunnah` fills it (scripts/mirror-sunnah.mjs says how, and
 * why the key never leaves that script); `npm run gen:sunnah` reads it. It is
 * kept under node_modules/.cache, out of the repository, one gzipped file a
 * book: `<collection>/<book>.json.gz`, beside `<collection>/books.json` and
 * `collections.json`.
 */
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

export const SUNNAH_CACHE = new URL("../node_modules/.cache/mishkat/sunnah/", import.meta.url);

/** "Refresh the data at least once a month," sunnah.com asked. */
export const STALE_DAYS = 30;

export const ageDays = (iso) => (Date.now() - Date.parse(iso)) / 864e5;

export async function readKept(url, fallback = null) {
  try {
    const raw = await readFile(url);
    return JSON.parse((url.pathname.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8"));
  } catch {
    return fallback;
  }
}

export const bookFile = (collection, book) => new URL(`${collection}/${encodeURIComponent(book)}.json.gz`, SUNNAH_CACHE);

/** `{ fetched, total, data: [collection…] }`, or null. */
export const keptCollections = () => readKept(new URL("collections.json", SUNNAH_CACHE));

/** `{ fetched, total, data: [book…] }`, or null. */
export const keptBooks = (collection) => readKept(new URL(`${collection}/books.json`, SUNNAH_CACHE));

/** `{ fetched, collection, book, total, hadiths: [hadith…] }`, or null. */
export const keptBook = (collection, book) => readKept(bookFile(collection, book));

/** Every kept book, in the order of the collections and of their books. */
export async function* everyKeptBook() {
  const collections = await keptCollections();
  if (!collections) throw new Error("Nothing is kept from sunnah.com yet: run `npm run mirror:sunnah` first.");
  for (const collection of collections.data) {
    const books = await keptBooks(collection.name);
    if (!books) continue;
    for (const book of books.data) {
      const kept = await keptBook(collection.name, book.bookNumber);
      if (kept) yield { collection, book, kept };
    }
  }
}
