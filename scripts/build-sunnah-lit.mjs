/**
 * The lit muṣḥaf: how many hadith bear on each of the 6,236 ayat, in one small
 * file, so /hadith/ can show at a glance where the Sunnah speaks of the Qurʾān
 * — every ayah a light, brighter the more is said of it — without asking for a
 * hundred and fourteen files first.
 *
 * Read from what `gen:sunnah` and `gen:takhrij` have already written, so it is
 * run after them (package.json chains it) and never disagrees with them.
 *
 *   public/sunnah/lit.json
 *   { v, built, h: [[n, …] per surah], f: [[n, …]], k: [[n, …]] }
 *
 *   h  the hadith of the copy on the ayah: filed under it by the collector,
 *      quoting it, or brought on it by Ibn Kathīr (ayah/<s>.json), each once
 *   f  of those, the ones the collectors themselves filed under it or that
 *      quote it — what the books of hadith say of the ayah, before any tafsir
 *   k  the reports the tafsirs held here bring on it, each once however many
 *      bring it, found in the copy or not (takhrij/ayah/<s>-<k>.json.gz)
 */

import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const ROOT = new URL("../public/sunnah/", import.meta.url);
const FILED = 1;
const CITES = 2;

const takhrijIndex = JSON.parse(await readFile(new URL("takhrij/index.json", ROOT), "utf8"));
const block = takhrijIndex.ayahBlock ?? 20;

const h = [];
const f = [];
const k = [];
let lit = 0;
let total = 0;

for (let s = 1; s <= 114; s++) {
  const { ayat } = JSON.parse(await readFile(new URL(`ayah/${s}.json`, ROOT), "utf8"));
  h.push(ayat.map((list) => new Set(list.map(([id]) => id)).size));
  f.push(ayat.map((list) => new Set(list.filter(([, how]) => how & (FILED | CITES)).map(([id]) => id)).size));

  const traced = new Array(ayat.length).fill(0);
  for (let b = 0; b * block < ayat.length; b++) {
    const file = new URL(`takhrij/ayah/${s}-${b}.json.gz`, ROOT);
    if (!existsSync(file)) continue;
    const data = JSON.parse(gunzipSync(await readFile(file)).toString("utf8"));
    data.ayat.forEach((entry, i) => {
      // An ayah with nothing brought on it is a 0 in its block; any other is
      // [found, near, not found], each report gathered once already.
      if (!Array.isArray(entry)) return;
      traced[data.first - 1 + i] = entry.reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
    });
  }
  k.push(traced);

  total += ayat.length;
  lit += ayat.filter((list, i) => list.length || traced[i]).length;
}

const built = new Date().toISOString().slice(0, 10);
await writeFile(new URL("lit.json", ROOT), JSON.stringify({ v: 1, built, h, f, k }));
console.log(`lit.json: ${lit.toLocaleString()} of ${total.toLocaleString()} ayat have a hadith on them.`);
