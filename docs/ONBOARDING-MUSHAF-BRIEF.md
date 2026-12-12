# Brief: a welcome that sets up the whole app, in the reader's own language, and every muṣḥaf print

*Written 2026-12-11 from the owner's request. This brief follows `WELCOME-BRIEF.md` and builds on what it
made. Where the two disagree, this one wins.*

## The request, as given

> The onboarding still has English when there is translation. Find all the different types of muṣḥaf — there
> is an IndoPak one, the South African print, etc. — and give the user an option between all of them. Make
> sure everything is included in the onboarding: which Qari they want, the translation of the Qur'an, which
> person they want out of the options available for that language, and many others.

## Role

You are the lead designer and engineer of Mishkāt. Your bar is that of the best Qur'an apps, and you hold
to the project's own rules: metaphors only from the niche and the lamp; no setting doubled in a toolbar;
the language setting changes the site's words and nothing else; every page can be reached; only
compositor-friendly endless animation.

## Goals

1. **Nothing in English once a language is chosen.** Every word the welcome shows is in the chosen
   language. That includes the language names' glosses ("ARABIC" under العربية), the device hint, the
   tour cards, the button labels, the ayah's note, and any alt text or `aria-label`. Proper names a reader
   of that language would write in their own script are written in it: the Qaris' names in Arabic script
   for ar/ur/ps/fa.
2. **Every muṣḥaf print that can honestly be offered.** A print is a layout: which words sit on which line
   of which page. A reader who learned from one knows an ayah by where it sits. Offer each print as itself,
   never an imitation:
   - **Madinah, 1421 (King Fahd Complex, 15 lines, 604 pages).** The one the app has now.
   - **Madinah, 1405 (the first King Fahd print, 15 lines, 604 pages).** Its own page fonts (QCF v1).
   - **IndoPak, 15 lines (610 pages)** and **IndoPak, 16 lines (548 pages; Taj Company, the common print in
     India and Pakistan).** Nastaʿlīq script with waqf lāzim marks.
   - **The 13-line IndoPak print (South Africa, Waterval Islamic Institute / Taj Company; 847 pages).** Only
     QUL (Tarteel) holds its layout, and QUL marks its licence "not yet confirmed". Open permission requests
     there (#742, #913, #1003) have had no answer. **Do not ship it without written permission.** Build the
     print setting so it can be added as data once permission is given. Say so plainly where the prints are
     chosen, and in the report.
   - Riwāyāt other than Ḥafṣ (Warsh, Qālūn) are a different text, not a different print. Out of scope here.
3. **The script follows the print.** A reader who chooses an IndoPak print reads IndoPak in the flowing
   reader too: the same words, in the IndoPak spelling (`text_indopak`) and an IndoPak Nastaʿlīq face.
4. **The welcome sets up everything a new reader would otherwise hunt for**, each step with a sensible
   default already chosen, and each skippable:
   1. Language (as now).
   2. Light (as now).
   3. **Muṣḥaf**: the prints above, each shown as a small sample of its own page in its own script.
   4. **Reciter**: the reciters with word timings, each with a few seconds' sample to play in place. One
      tap chooses, one tap plays.
   5. **Translation**: the translations in the chosen language. An Urdu reader sees the Urdu translators,
      a Persian reader the Persian ones. The full catalogue sits behind "Other languages". English readers
      see the English shelf as it stands. Also the language of the meaning under each word, where the
      corpus has it.
   6. What is here (the tour, as now).
   7. Begin (as now, with the home-screen lamp on Android).
   Skip stays where it is, after a language is chosen. Every choice made before Skip is kept, and every
   choice not reached stays at its default. Each step's choice can be changed in Settings, in the same
   words.
5. **It still feels like one gesture.** The lamp scene stays behind every step. Steps slide; nothing loads
   behind a spinner. Reciter samples and print samples load ahead of the step that shows them.

## Data and permissions

- Page layouts and words come from Quran.com's own page API, `api.qurancdn.com/api/qdc/verses/by_page`
  with `mushaf=` 1 (Madinah 1421, QCF v2), 2 (Madinah 1405, QCF v1), 6 (IndoPak 15) or 7 (IndoPak 16). It
  is read at run time and kept a week, as the corpus is now. It is never bundled at build time: the Quran
  Foundation's terms forbid build-time bundles.
- Fonts: Madinah page fonts from the Foundation's CDN, as now. The IndoPak Nastaʿlīq face is the one
  quran.com serves (`/fonts/quran/hafs/nastaleeq/indopak/…`), loaded at run time.
- Credit both where the site lists its sources.

## Definition of done

- In each of ar, ur, ps and fa, walking the welcome shows no Latin-script English word.
- Each of the four prints opens on page 1, on an inner page and on the last page, at phone width, and an
  ayah's position is right in each.
- A choice made in the welcome is the one the reader and the player use afterwards.
- tsc, eslint and the Android build pass. Checked in the browser at 412×880 and on the emulator.
