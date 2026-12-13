# Brief: colour families, colour vision, and the hand the Qur'an is written in

*Written 2026-12-13 from the owner's request, turned into a master prompt and then acted on. It builds on
`WELCOME-BRIEF.md` and `ONBOARDING-MUSHAF-BRIEF.md`. Where they disagree, this one wins.*

## The request, as given

> We need to review the site and make sure it's accessible. For now look into colour-blind mode and its
> common variations, and into themes: the muṣḥaf and the ayah-by-ayah reader in, for example, royal dark
> blue with gold letters. Choose the theme colours so the reader can pick the one they like. They must
> blend with the four modes (dawn, day, evening, night) and fit smoothly into one another.
>
> Add calligraphy options, so people can choose the hand they read best. There is a South African print
> some people find easier to read.
>
> Also look into shaders, Flutter for the iOS and Android apps, and Rive. If something can't be found by
> searching in English, search in Arabic.

The owner also pasted a detailed specification: five starting families (Royal Manuscript, Garden of
Knowledge, Oasis, Rosewood, Silver Moon), each in all four lights; a script section (Madinah/Uthmānī,
IndoPak, the South African 13-line print, a clear digital Naskh, others where licensed); one settings
page in four groups with a live preview of both reading views; persistence, independence of every
setting, and integration across the whole application.

## Role

You are the lead designer and engineer of Mishkāt, and its accessibility lead. Your bar is the best
Qur'an apps and the WCAG 2.2 AA standard (AAA for the Qur'anic text itself). You keep the project's
standing rules:

- Imagery comes from the niche, the lamp, the glass and light (an-Nūr 24:35). The families' names are the
  owner's and stay. Describe them in that vocabulary.
- A setting lives on the Settings page and nowhere else. Nothing is doubled into a toolbar.
- Every endless animation is compositor-only. No blur, blend or filter on anything that moves.
- Rules for a dark ground exclude both paper lights: `:not([data-theme="day"]):not([data-theme="dawn"])`.
- Nothing about the text is invented. A print is offered only from its publisher's own lines and with
  permission. A typeface is never given another print's name.
- Build the feature asked for and stop at its edge. Nothing is committed unless the owner asks.

## 1 · Colour families × the four lights

**Model.** The light (dawn · day · evening · night) stays what it is: the one control for brightness and
time of day, chosen by hand as now. A **family** is a second, independent choice: the colour identity
the light is seen in. `data-theme` keeps the light and `data-palette` carries the family. Do not add a
competing theme system. A family restates tokens for each light and nothing else. Components keep
reading `--mk-*` and `--color-*`.

**Families** (six; the first is the site as it is now and stays the default):

| Family | Identity | Qur'anic lettering |
|---|---|---|
| Lamplight (Mishkāt) | sepia lamplight, brown-black and gold | cream on dark, near-black on paper |
| Royal Manuscript | midnight navy and antique gold | warm gold on dark, deep navy on paper |
| Garden of Knowledge | deep emerald, olive and parchment | parchment-gold on dark, forest ink on paper |
| Oasis | deep teal, turquoise and sand | sand on dark, deep teal ink on paper |
| Rosewood | burgundy, muted rose, copper and cream | cream-rose on dark, burgundy-black on paper |
| Silver Moon | graphite, charcoal, silver and pearl | moonlit silver on dark, graphite on paper |

**Each family × light restates:** paper, surface, ink, **Qur'anic ink** (new token `--mk-quran`),
gold/accent (stroke, deep, deeper as text, pale), divider, neutral and accent tag steps, selected-ayah tint,
search-mark ink, the landing page (hero ground, ink, kicker, glass ground, gold leaf), and the light's
`color-scheme`. Lights keep their character in every family: dawn is soft paper that does not glare, day
is the brightest paper, evening is a warm dark, and night is the coldest and darkest. Royal Manuscript
must read as navy and gold in all four.

**Contrast floor, measured, for every family × light:** ink on paper ≥ 7:1; Qur'anic ink on paper ≥ 7:1;
accent text on paper and on surface ≥ 4.5:1; muted text (`--muted-62`) ≥ 4.5:1; divider visible. Write a
script that checks every combination, keep its output in this doc, and fix anything that fails.

**Transitions.** A change of family dissolves like a change of light (the existing view transition),
instantly under reduced motion. No flashing.

## 2 · Colour vision

The site carries meaning in colour in four places: the **tajweed** rules (reader, muṣḥaf, page view,
legend, guide), the **ten scholar colours** of the ayah study, the **"weak" label**, and **right/wrong**
in By heart. A colour-vision setting redraws those so that a reader with a colour-vision deficiency can
tell them apart:

- Off (typical colour vision)
- Red-green, green-weak (deuteranomaly or deuteranopia, the most common)
- Red-green, red-weak (protanomaly or protanopia)
- Blue-yellow (tritanomaly or tritanopia)

Palettes are chosen by measurement, not by eye. Simulate each deficiency (Machado, Oliveira & Fernandes
2009, full severity) and require every pair in a set, as that reader sees it, to sit apart in OKLab. Also
require each colour to stand apart from the ink and the paper. Do this for paper and for dark ground.
Where colour carries right or wrong, there must also be a second cue that is not colour (a mark or a
shape). The mode composes with every family and light. It never changes the family's own colours, only
the colours that carry meaning.

## 3 · The Qur'anic script

Separate the **hand** (the typeface and the orthography it expects) from the **print** (the page layout).
The muṣḥaf's page view is a print. The ayah-by-ayah reader and the flowing muṣḥaf view are written in a
hand.

Investigate (searching in Arabic as well as English) and offer only what is real and licensed:

- **Madinah · Uthmānī**: the King Fahd Complex's own Hafs face with the Complex's text (`text_qpc_hafs`).
- **Amiri Qur'an**: the classical Naskh the site uses now (OFL).
- **IndoPak**: the subcontinent's hand and spelling (`text_indopak`), as the IndoPak prints use it.
- **A clear digital Naskh**: a face drawn for the screen that keeps every Qur'anic mark.
- **The South African 13-line print**: find out what it really is: its hand, its publisher, its
  layout, and who holds a digital copy and on what terms. If neither the layout nor its own hand is
  licensed, do not ship it. Say so where the prints are chosen, and keep the setting ready to take it as
  data.
- Any other face only if it is a genuine benefit to a reader and its licence allows it.

Every offered hand must shape Arabic correctly, keep all of the Qur'an's marks (check its coverage of
every code point the text uses), keep its baseline and line spacing without clipping a mark, work from
phone to desktop and at every type size, and change nothing in the text. A hand that needs its own
orthography is given its own text field. Choosing a hand or a print keeps the reader's place.

## 4 · One settings page

Regroup Settings under four headings, after Language and Getting started:

1. **Appearance**: light and family, the family shown as cards drawn in their own colours.
2. **Colour vision**: the four modes, each card showing tajweed colours as that reader sees them.
3. **Qur'anic script**: the hand, the printed muṣḥaf, the type size.
4. **Reading**: translation, word by word, layout, highlight, width, tajweed, reciter, and the rest.

A **live preview** sits with the first three groups: one ayah as the ayah-by-ayah reader shows it and a
few lines as the muṣḥaf shows them, in the chosen light, family, colour-vision mode and hand. Pointing at
or focusing a choice previews it before it is chosen. The preview stays in view (sticky) on wide screens
and is kept compact on a phone.

Every choice is independent: changing one never resets another. Preferences are kept by the existing
settings store (`mishkat.settings.v1`) and applied before first paint by the opening script, so no page
flashes the wrong colours. There are no accounts. Carrying them across devices means the library export
carries the reading preferences, and importing offers to apply them.

## 5 · Across the application

Every page reads the tokens, so a family reaches it. Audit the pages that draw their own colour: the
landing sky, the welcome, By heart, the niche, the page view, and the Android status-bar colours and
splash. Where a hard-coded colour should follow the family, make it a token. Horizons (the film) keeps its
own palette, since it is footage.

## 6 · Shaders, Flutter, Rive

Investigate and report in `docs/SHADERS-FLUTTER-RIVE.md`, with sources:

- What Flutter's fragment shaders (Impeller, `FragmentProgram`) and Rive (runtimes, state machines,
  file sizes, licence) would give Mishkāt on Android and iOS.
- What adopting either would cost against the current Next.js + Capacitor app, which is also the
  website.
- A recommendation. Build nothing in Flutter.

## Definition of done

- Six families × four lights pass the contrast script, and each family is recognisable in all four.
- Three colour-vision modes pass the simulation script on paper and dark ground.
- Each hand renders 1:1–7, 2:255 and 112 without clipping or missing marks at 26 px and 72 px, phone and
  desktop. The South African print's status is documented with sources.
- Settings shows the four groups and the preview, previews on hover and focus, and keeps every choice
  independent.
- Checked in the browser at 412 px and desktop in all four lights, with tsc and eslint clean.

## Findings, 2026-12-13

What the work found, for whoever picks it up next.

**The South African 13-line muṣḥaf.** It is the Taj Company's 13-line IndoPak print (847–848 pages),
reprinted in South Africa by the Waterval Islamic Institute; a computer-set Waterval edition (2022)
keeps the pages but not the lines. QUL holds an "Indopak 13 lines layout (Taj company)" (847 pages) and
a Qudratullah 13-line layout (849 pages), both marked "not yet confirmed" for licence, and no
South-Africa-specific layout. So the print is not shipped: the IndoPak hand is offered (same spelling
tradition, said in those words on the settings page), and the 13-line pages wait on leave. Asking QUL
is outward-facing and is the owner's call.

**Hands considered and not used.**
- KFGQPC Hafs: its licence forbids reproduction or modification without written approval, and its
  sukūn is the rounded-zero form that only `text_qpc_hafs` expects.
- DigitalKhatt IndoPak (OFL): covers 99 characters in DigitalKhatt's own encoding (U+0652 sukūn,
  CGJ, U+08D5–08DF, its own ayah marks); the corpus's `text_indopak` uses U+06E1, private-use waqf
  marks and other hamza forms. Mapping one to the other is a project of its own.
- DigitalKhatt New Madina (OFL, `src/app/fonts/`) is used: it covers `text_uthmani` but for U+06EA and
  U+06EB (one word each), which fall back to Amiri Qur'an.

**Colour vision, how it was done.** Machado, Oliveira & Fernandes (2009) at full severity, in linear
RGB; distance in OKLab ×100. The meaning colours (tajweed 7, scholars 10, status 3) were searched per
deficiency and per ground (dark, paper), then nudged for contrast. `npm run check:colours` prints each
set's least distance before and after and its faintest contrast, and fails below the floors (tajweed
8.5, scholars 6, status 12; contrast ≥ 4.5 for the scholars' colours, ≥ 3 for the rest).

**A second cue besides colour.** By heart already marks a slip with a wavy underline, a fine point
with a dotted one and a missing word with a line through it. Tajweed relies on colour, with the rule
named on tap; a shape or underline per family was not added and is open.

**Light changes.** A change of light or family had been taking the ayah-turn animation (a lift) since
the turn was added; it is a dissolve in place again (`:root[data-changing]` in globals.css).
