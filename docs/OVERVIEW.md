# Mishkāt

A Qur'an reading and study site. Read the text, see every word's meaning and
transliteration light up with it, open the classical tafsir beside the ayah,
write your own notes against it, listen to the recitation, and keep your place.

> **مِشْكَاةٍ** — the niche that holds the lamp, from 24:35.

**Status: in active development.** The site is incomplete and changing; what is
described below is the shape of the work, not a finished product.

---

## What is here

**Screens.** Home · surah index (114, filterable, sortable by muṣḥaf order,
revelation order or length) · reader · an introduction to each surah · muṣḥaf
view · notes · bookmarks · settings · search overlay.

**Four languages for finding your way around.** The site's own words — its
menus, labels, buttons and messages — can be had in English, Pashto, Persian or
Spanish, chosen under **Language** at the head of the settings page. That is all
the choice changes. The translation under each ayah, the word meanings and the
tafsir are chosen where they always were and are left exactly as the reader has
them. Pashto and Persian turn the whole page to read from the right.

Outside English, a surah is named in Arabic and nothing else: الملك, not
"Al-Mulk · The Sovereignty". A reader who does not read English cannot tell
"Ta Ha" from "Al-Mulk", and can read طه and الملك whatever language the rest
of the page is in. A surah is still *found* by any of its names — typing `kahf`
or `کهف` reaches الكهف in every language.

**The landing page.** One ayah, chosen by the date and turning over once a day,
set in gold on a lit niche — a lamp above the top edge of the screen, its halo,
the shaft it throws down the page, and the embers rising past it, all of it CSS
and none of it in React's way. Each of the twelve ayat carries the state of mind
it answers, and that is printed beside it. Below the fold, deliberately far
below it, the whole muṣḥaf: 114 surahs in the order they are bound, the thirty
juz, or the order in which they were revealed.

**An introduction to every surah.** Under each surah's name in the reader is a
line and a paragraph, and a way through to a page of its own
(`/read/<n>/about/`): where and when it came down, with the scholars' words
for it in Arabic; where it falls among the 114 in the order of revelation,
drawn as a river with the Hijrah marked on it; what was happening; what it is
for, as *al-Mukhtaṣar* states it; the surah passage by passage; what is
authentically narrated about it, and what is commonly quoted and is not; its
names; and its neighbours. At the head is a medallion drawn from the surah
itself — a band for each passage, as long as the passage is, and a tick for
the end of every ayah.

What is counted on that page is generated, and what is quoted is found in the
site's copy of the book and printed as the copy has it (`npm run lock:intros`;
the deploy checks it). The English prose was written for this site from the
works each page lists, and is waiting on a reader of knowledge —
`DATA-NEEDED.md` §1.

**Word by word.** Hovering an Arabic word lights the Arabic, its transliteration
and its gloss together. So does keyboard focus, and so does a tap on a phone —
where the first tap links the three and the second opens the word study.

**Translations.** The whole of the corpus's catalogue — some 125 translations in
66 languages — rather than a fixed handful. Up to four are set under each ayah,
in the reader's order, each under its translator's name; a translation in Urdu
or Persian is set right to left in a face for it. The translators' footnotes are
kept: a mark in the text opens its note in place, under the ayah. Words a
translator supplied are in italics, as printed.

A translation is chosen by reading it. **Other translations**, under any ayah,
opens that ayah as every translator in a language rendered it, one under
another; the pin beside one sets it under every ayah from then on. The same
list is on the settings page. Changing translation changes what is under the
Arabic and leaves the Arabic where it is: the translations are their own
request, laid over the text (`useSurahTranslations`), not part of it. The
meaning under each word can be had in nine languages.

One translation is not the corpus's: The Clear Qur'an, which it stopped carrying,
is read from a `quran-json` collection published as files
(`src/lib/quran/translationFiles.ts`) and says so where it is listed.

**Getting around.** A line pinned to the top of the reader says which surah and
ayah is on screen, with a hairline under it that fills as the surah is read.
Pressing it (or `g`) opens the navigator: type `11` for an ayah, `2 255` for a
reference, `kahf 10` or `yaseen` for a surah however it is spelled, `juz 30`
for a part — or pick, with every surah listed on one side and the ayat of the
one picked laid out on the other, each a place to tap. The reader's own marks
are on it: where they are, where they stopped in each surah, and what they
bookmarked or wrote on. On a phone, where there is no rail, this is how ayah 200
is reached without scrolling past the 199 before it.

**Notes.** Written against any ayah, with ayat quoted into them and the two kept
visually distinct. Notes are grouped by surah, searchable, and exportable.

**Muṣḥaf view.** One click from the reader. The surah as continuous Uthmānī
text, no translation, no transliteration, no word rows — without changing a
single setting, and restoring nothing on the way back.

**The muṣḥaf by its pages.** `/mushaf/` (**Muṣḥaf** in the menu) is the Madīnah
muṣḥaf as printed: 604 pages, fifteen lines, every word on its printed line,
in the King Fahd Complex's own font for each page and sized to fill the screen.
A page turns the way the book does — the next is to the left. Its head says the
page, juzʾ and ḥizb, and opens an index by surah, by juzʾ with the quarters of
its two ḥizbs, or by number; `page 42` and `hizb 12` work in the way to an ayah
as well. With tajweed on, the pages are the Complex's tajweed muṣḥaf, recoloured
to the site's own tajweed colours so one key serves the reader and the page
(`src/components/mushaf/useTajweedPalette.ts`).

**Recitation.** Real audio from eleven reciters, with the word being recited lit
as it is read, using the corpus's word-timing segments.

**Memorising.** A passage can be looped from the transport: from one ayah to
another, each ayah recited a chosen number of times, the passage gone over a
chosen number of times or until stopped — and, optionally, a silence after each
ayah as long as the ayah itself, to recite it back in. The passage offered runs
from the ayah being recited to the end of its rukūʿ, and the stretch being
looped is drawn on the reader's rail.

**By heart.** What is memorised is kept (`/hifz/`, **By heart** in the menu and
under each surah's name). A sitting sets an ayah behind glass, each word its
own pane and each pane as wide as its word; the reader recites it, then
uncovers it a word at a time to check what they said against what is written,
taps any word they slipped on, and says how it went — forgot, faltered, knew
it. That decides when the ayah comes back: after a day, then two, four, a
week, two weeks, a month, and every two months after that; tomorrow if it was
faltered on; before the sitting ends if it was forgotten. A word marked as a
slip carries a dot on its glass the next time, as a teacher's pencil marks a
muṣḥaf. An ayah met for the first time is shown uncovered, to be read and
heard, and covered when the reader has it. The first letter of each word can
be asked for as a hint, and the ayah before is quoted above as the thread to
recite on from. The page's first screen is what is due today; under it, every
surah the reader holds, each ayah lit by how firmly it is held.

The page does not listen. No microphone is asked for and no recitation is sent
anywhere to be marked: the reader's own ear, checked against the text, is the
test. The record is one key in the browser (`mishkat.hifz.v1`,
`src/lib/store/hifz.ts`), and an ayah recited in a sitting counts as read that
day, for the niche and the khatm plan alike.

**Horizons: a surah recited over the signs it names.** Each surah has a film
(`/read/<n>/horizons/`, the **Watch** door under its name in the reader). It
is one unbroken flight over a land laid out from the surah itself, with the
recitation the only sound and the ayah over the picture, lit word by word. The
world turns on the word being recited: at وَٱلشَّمْسِ the sun comes into the
frame, at مَآءً sent down مِنَ ٱلسَّمَآءِ it rains, at ٱلْبَحْرِ the camera goes
out over the sea, at "two seas meeting" the barrier runs between them — and
the word itself rises into the sky with its meaning beside it, so the Qur'an's
words for creation are learned by sight. The camera obeys the Qur'an's own
"Have you not seen…?" and stops to look; it bows at an ayah of prostration; at
24:35 the niche the film opened from comes back with the lamp in it.

*What is never shown.* Nothing with a soul is drawn, and nothing of the unseen:
when an ayah speaks of the Hereafter, the angels or the Throne, the world falls
back behind the light of the lamp and the words are left to be heard. Stories
are shown as their land and sky and the landmarks standing there, never their
people. `HORIZONS-REVIEW.md` sets out every rule, with the owner's ruling on
each hard case.

*Two ayat flown as journeys.* The Night Journey (17:1) is land and sky alone —
never the Prophet ﷺ, never any figure: Makkah by night from above, the desert
road north by moonlight, a low approach from the south over al-Masjid al-Aqṣā
to the Dome of the Rock, then straight up, looking back on Jerusalem as the
real Levant spreads out beneath, into orbit. Āyat al-Kursī (2:255) shows
nothing for the Kursī and the majesty of creation instead: high over mountains
at the end of the night, the sun coming up over the peaks, then the earth from
above its air.

*Every ayah has its place.* The land ahead is the surah ahead: the stretch of
country the camera is over when a word is recited is made of what that word
names, so the coast of 16:14 is on the horizon while 16:13 is recited. An ayah
is always flown over the same stretch of land, so a passage looped from the
player to be memorised is the same country every time.

*For a reader who cannot sit still.* Words on screen as the ayah in its
breathing phrases, one word at a time, or none; motion full, gentle or still
(gentle by default where the system asks for less motion); a ribbon of the
whole surah in the colours of its sky to see how far there is to go and to
jump by; a drag across the picture to look around, which turns back by itself;
the screen kept awake while it plays. The sky begins at the hour it is where
the viewer is, under that night's moon, and only ever runs forward — every
change of light is a real dawn or dusk.

*How it is made.* `npm run gen:horizons` reads every word's lemma from the
Quranic Arabic Corpus morphology and writes a score per surah to
`public/horizons/` — positions and sign names, never text — corrected by hand
in `src/content/horizons/direction.txt`. In the browser, `lib/horizons/director.ts`
turns the score and the reciter's word timings into a sky for every moment and
a land laid out along the camera's line; `components/horizons/` draws it in a
single WebGL2 shader — a marched height field, scattered sunlight and
moonlight, volumetric cloud, sea, stars and the moon's phases, the two
sanctuaries modelled at their own scale in metres, and the eastern
Mediterranean's real coasts, seas and cities for the view from orbit — at a
resolution the frame rate decides.

**Tafsir.** Twenty-two works in one library, opened on any ayah, each under its
own book and author and never merged into one answer.

*What there is.* In English: al-Mukhtaṣar and al-Jalālayn for a short answer,
and the abridged Ibn Kathīr, Maʿārif al-Qurʾān and Tazkirul Qurʾān at length. In
Arabic, the classical library as tafsir.app arranges it, in the Arabic its
authors wrote: the four mother works — al-Ṭabarī, al-Baghawī, al-Qurṭubī and Ibn
Kathīr in full — then the works that gather the opinions, those gathered from an
author's other books, the general, the encyclopaedic, the language and rhetoric,
the contemporary, the concise and the transmitted reports; and beside them the
books on the Qurʾan's rare words and meanings, the occasions of its revelation
and its rulings — fifty-six works in Arabic in all. Every work says in a line
what it is, so one can be chosen by a reader who has never heard of it.

*Across the languages.* The library is two shelves, English and Arabic, and
shows one at a time: the one the work being read is on, until the reader turns
to the other. Three works are held in both — al-Mukhtaṣar, al-Jalālayn and Ibn
Kathīr — and each carries a switch between its Arabic and its English, and a
way to set the two side by side.

*Getting to it.* **Tafsir** in the site's menu opens the tafsir page on the
ayah last being read. And each ayah has a **Tafsir →** under its translation. That opens
the panel beside the text on the work last being read, with the others kept to
hand as tabs and the whole library behind one button. Next and previous move
the panel and the text together, stepping past a run of ayat the author took
as one. For reading at length, `/tafsir/?v=2:255` gives the ayah a page.

*The tafsir page.* The ayah stands at its head, and under it three doors to
three rooms. **Tafsir** is what the scholars said: one work read at length with
the library down the side, two or three compared with where they differ and who
wrote when, or the whole library. **The words** (`&in=words&word=7`) is any
word of the ayah, reached by touching it: what it means there, the lexicons, its
parts, its root and everywhere the root occurs, its form, grammar, rhetoric and
readings. **Go deeper** (`&in=deep`) is its occasion, the transmitted reports,
its rulings, its connections and what to draw from it. The words and the deeper
study were two pages of their own, `/study/` and `/ayah/`; those addresses still
open, on the same word or ayah in the room that has it now. `lib/tafsirHref.ts`
is where every link to the page is made.

*The light on it.* A pierced lamp hangs above the ayah, out of sight, and throws
its star lattice on the wall behind: `components/tafsir/light/`. It is drawn
with WebGPU, with WebGL 2 where there is none, and where there is neither the
stylesheet's glow is all there is. The lattice is one drawing with one angle in
it, and the angle is the room's. Behind the text the light is capped, and no
dust is drawn at all, since a speck beside an Arabic letter could be taken for a
dot. It rests when it is out of sight, when nobody has touched the page for a
while, and wherever the reader has asked for less motion.

*How it is set.* The Qurʾan being commented on is in the accent, so the phrase
under discussion is found before the discussion of it. The editors' footnotes
are folded to a numbered mark that opens them — or set out in place, if the
reader prefers — a line of poetry is centred as verse, an
author who takes several ayat together is said to, and each classical work
opens on what its author said he set out to do.

*Where it comes from.* The Arabic library is [tafsir.app](https://tafsir.app)'s
— الباحث القرآني, digitised and proofread by Nuqayah — kept on this site with
their permission as static files under `public/tafsir`; `npm run mirror:tafsir`
copies the works named in `src/lib/quran/tafsirWorks.json`, and
`npm run mirror:tafsir -- --verify` checks the copy. The two short English works
are read from the [Tafsir API](https://github.com/spa5k/tafsir_api); the rest
from the Quran.com corpus. `src/lib/quran/tafsir.ts` is where the three are made
into one library.

---

## How it is put together

Next.js 16 (App Router) · React 19 · TypeScript · plain CSS with design tokens.
No CSS framework: the handed-over "Classical" design system is the source of
truth for the look, and the Arabic typography needs direct control.

```
src/
  app/                  routes; every surah is a pre-rendered page
  components/
    reader/             the reader, its verses, and the three study panels
    mushaf/             continuous-text view
    notes/              composer, card, body renderer, notes page
    search/             the command-palette overlay
  lib/
    quran/              corpus client, types, resources, useSurah
    store/              settings, library (bookmarks + notes), chapters
    audio/              recitation with word-level following
    i18n/               the language of the site's own words: the provider,
                        the list of languages, and a file of messages for each
    highlight.ts        the word painter
    notes.ts            note bodies and their quote markers
  content/              locally authored content that overrides the corpus
```

Four decisions shape most of the code:

**The word highlight is painted onto the document, not rendered.** A long surah
is thousands of word nodes; driving the highlight through React state means
re-rendering that tree on every mouse move. `src/lib/highlight.ts` instead
inserts four CSS rules once and rewrites only their *selectors*. Hover and the
recitation both feed it, and React never hears about either.

**Type size and face are CSS custom properties on the document**, so dragging
the size slider does not re-render a verse.

**Async state is stamped with the request it answers.** `useSurah`, the muṣḥaf
loader and the search dialog each hold one state object carrying the request it
belongs to, and derive "loading" by comparing that against what is being asked
for now. Nothing is cleared before a fetch, so no screen ever shows the previous
surah under the current surah's heading.

**The language is a setting, not a route.** The site is exported as plain files
and there is no server to hand a Pashto reader a Pashto page, so the language is
kept in the browser with the reading light and is applied the same way: a script
in `<head>` turns the document to face the right way before anything is painted,
and `LocaleProvider` (`src/lib/i18n`) puts the words on it. English is part of
the application; each other language is its own file, fetched only by the
readers who read it. `messages/en.ts` is the measure — every other file is typed
as "each of those keys and nothing else", so a sentence added to a screen fails
the build until it has been said in all four. Adding a language is one entry in
`locales.ts` and one file beside it. The stylesheets state their sides as start
and end rather than left and right, which is what lets one set of them serve a
page read in either direction.

## The ayah study

The rooms **The words** and **Go deeper** of the tafsir page take any one ayah
through its sciences, section by section: its words and roots, their forms, its
grammar, its rhetoric, its readings, its occasion, the transmitted reports, its
rulings, where the muṣḥaf says it again, and what is to be drawn from it; the
commentators side by side are under **Compare**. They open from the word panel
in the reader, the hadith pages, and the doors of the tafsir page itself.

*What it stands on.* Nothing on the page is the site's own claim about the ayah.
Each chapter is the books of that science, in their Arabic, under their names,
each linked to the same place on tafsir.app, or on Shamela for the four books of
fiqh that go by chapters. `src/lib/ulum/read.ts` reads each
book's layout and sets each remark on the words it quotes, and
`npm run check:ulum` says how much of each book found its words, over the whole
Qurʾān. The site's own part is the arrangement, the counts, and the English names
of the terms (`src/components/ulum/terms.ts`).

*Where scholars differ, and what is weak.* Chapters three and eight, and the tafsir
page, set out the differences the books themselves record, each view in its own colour
with the names they give and what the book says of them (`src/lib/ulum/views.ts`). A
scholar keeps one colour across the site (`src/components/ulum/who.ts`), and his creed
and school stand beside his name (`src/lib/ulum/scholars.ts`). A report said to be weak
says so visibly, with why and on whose word (`src/lib/ulum/grades.ts`).

*Long text.* Nothing runs down the page. A passage is set on leaves that turn from right
to left, and many cards are a deck to turn through (`Leaves` and `Deck` in
`src/components/ulum/Chapter.tsx`).

*Where it comes from.* The grammars and the books of the readings are a second
shelf copied from tafsir.app (`npm run mirror:ulum`, `public/ulum`, listed in
`src/lib/quran/ulumWorks.json`). `npm run gen:ulum` works out, from the Quranic
Arabic Corpus, every word's segments, a tree for every root and the runs of words
an ayah shares with others, and takes from the open hadith-api the hadith of
al-Bukhārī, Muslim and the Sunan that Ibn Kathīr quotes, each checked against what he
quotes, with al-Albānī's gradings (`public/corpus`). `npm run gen:fiqh` takes al-Mughnī, al-Mubdiʿ, al-Mabsūṭ and
Badāʾiʿ al-ṣanāʾiʿ from OpenITI, which go by the chapters of fiqh rather than the ayat,
and gathers under each ayah the places their editions mark it as quoted, for the
Ḥanbalī and Ḥanafī columns of the rulings (`public/fiqh`, listed in
`src/lib/quran/fiqhWorks.json`). What is left for the owner
to rule on is in [ULUM-REVIEW.md](ULUM-REVIEW.md).

## The Android app

The same site, carried inside an Android app for Google Play: `android/`, built
with Capacitor. It holds a copy of the export, so every page and the tafsir
library are on the phone, and fetches the rest as the site does — including the
ayah study's grammars, readings and fiqh, which are read from the site to
keep the app under the store's limit. What it adds is
small and native — each page served as itself, the page running up under the
status bar as an app's screens do, Back that goes back, and a recitation that
goes on with the screen off, with the lock screen's controls. `npm run android -- --apk` builds one to
install; `npm run android -- --release` builds the signed bundle for the store.
[android/README.md](../android/README.md) has the rest, and
[android/STORE.md](../android/STORE.md) the listing and the answers the Play
Console asks for.

## Where the data comes from

The Uthmānī text, word data, translations, tafsir and audio come from the
Quran.com v4 corpus — the Quran Foundation's — at runtime, kept in the browser's
Cache Storage for a week so a second visit to a surah costs no network at all.
`src/lib/quran/api.ts` is the only file that knows this; everything above it
speaks in chapters, verses, words and passages.

That corpus is served at two addresses. `api.quran.com` answers anyone and is
what the site reads by default. `apis.quran.foundation` is the same corpus
behind the Foundation's developer programme, asked for with a token — and the
client secret that buys the token cannot be put in a static site. So it is held
by a relay, `scripts/qf-relay.mjs`: credentials in `.env.local` (never with a
`NEXT_PUBLIC_` prefix), `npm run relay:qf` beside `npm run dev`, and
`NEXT_PUBLIC_QF_RELAY` set to the relay's address tells the site to read through
it. The same file runs unchanged as a Cloudflare Worker. See DATA-NEEDED.md §8
for where the credentials stand.

Anything written into `src/content` overrides the corpus and is attributed to
whoever wrote it.

## Privacy

Bookmarks, notes and settings live in the browser and nowhere else. There is no
account, no analytics and no server. `src/lib/store/backend.ts` defines the
interface a sync backend would implement; every record already carries a stable
id, an `updatedAt` and a deletion tombstone, so two devices could be merged
without one silently overwriting the other.

The same is said to readers at `/privacy/`, linked from Settings: what is kept
on the device, whom the site asks for what, and what the Android app asks of a
phone. It is the policy Google Play links to, so a change to what the site
stores, or to whom it asks, is a change to that page as well.
