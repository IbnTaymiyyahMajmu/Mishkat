# Where these files come from

They are the site's own cache of **[sunnah.com](https://sunnah.com)**, fetched
with the API key sunnah.com issued to Mishkāt and written by
`scripts/build-sunnah.mjs`, as sunnah.com asked: "use this key to fetch data
and make your own cache or database to serve your app". The key itself is
never in the site. The copy was fetched between 2026-12-15 and
2026-12-15; sunnah.com asks that it be refreshed at least once a
month (`npm run mirror:sunnah`, then `npm run gen:sunnah`).

- `t/<n>.json.gz` — the hadith, 64 to a file, in the order of the
  collections and their books: `[collection, number, book, chapter (English),
  chapter (Arabic), Arabic, English, gradings, ayat quoted, ayat filed under]`.
  A grading is `[by, English, Arabic, class]`; those marked `"c"` at the end are
  al-Albānī's from [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api),
  kept only where its hadith under the number is sunnah.com's, word for word.
- `ayah/<surah>.json` — for each ayah, `[id, how]`: 1 filed under it by the
  collector, 2 quoting it, 4 brought on it by Ibn Kathīr; added together.
- `ix/a<n>.json.gz`, `ix/e<n>.json.gz` — which hadith hold each Arabic and
  English word (src/lib/sunnah/words.ts), by `shardOf`.
- `index.json` — the collections and their books, and how the rest is cut.
