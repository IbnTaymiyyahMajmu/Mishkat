// npm run gen:lamp
//
// The lamp on the Android home screen (android/…/LampWidget.java) shows the
// same ayah each day that the home page opens with (src/lib/quran/daily.ts),
// and shows it with the app closed and the phone offline. So the twelve ayat
// are written into the app, here, as an Android resource: their keys and their
// Arabic, word for word as the corpus gives them (public/corpus/morph) — the
// text the site already quotes the Qur'an from where it quotes it itself.
//
// Run again whenever the daily list changes; scripts/build-android.mjs runs it
// before every app build, so the two cannot drift apart.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const daily = readFileSync(join(ROOT, "src/lib/quran/daily.ts"), "utf8");
const keys = [...daily.matchAll(/\{ key: "(\d+:\d+)"/g)].map((m) => m[1]);
if (keys.length < 2) throw new Error("No daily ayat found in src/lib/quran/daily.ts");

const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "\\'").replace(/"/g, '\\"');

const texts = keys.map((key) => {
  const [surah, ayah] = key.split(":").map(Number);
  const morph = JSON.parse(readFileSync(join(ROOT, "public/corpus/morph", `${surah}.json`), "utf8"));
  const words = morph.ayat[ayah - 1];
  if (!words) throw new Error(`No ${key} in the corpus`);
  return words.map((w) => w.map((segment) => segment[0]).join("")).join(" ");
});

const out = `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by scripts/build-lamp-ayat.mjs from src/lib/quran/daily.ts and
     public/corpus/morph. Do not edit by hand. -->
<resources>
    <string-array name="lamp_keys" translatable="false">
${keys.map((k) => `        <item>${k}</item>`).join("\n")}
    </string-array>
    <string-array name="lamp_ayat" translatable="false">
${texts.map((t) => `        <item>${xml(t)}</item>`).join("\n")}
    </string-array>
</resources>
`;
const file = join(ROOT, "android/app/src/main/res/values/lamp_ayat.xml");
writeFileSync(file, out);
console.log(`${keys.length} ayat → ${file}`);
