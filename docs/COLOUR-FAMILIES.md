# Colour families: made distinct in every light

*Written 2026-12-18. Builds on `THEMES-SCRIPTS-BRIEF.md`, which brought in the families. Where they
disagree, this one wins for the families' colours.*

## The request

> The colours and the way they change is beautiful but it's not really noticeable that it has changed
> that much, so add more colours to help, and make the colour change distinct and noticeable in all
> stages.

## What was wrong, measured

Distances are in OKLab ×100. The least difference anyone can see is about 2 (CSS Color 4). A change
seen one colour *after* another, which is what switching family is, needs about twice that before it
is noticed (Uchikawa & Ikeda 1981; reviewed in *Kogaku* 11(6), 1982).

| light   | closest two families' pages, before | after |
|---------|-------------------------------------|-------|
| dawn    | 0.52 (royal / silver)               | 2.59  |
| day     | 0.48 (royal / rosewood)             | 1.59  |
| evening | 2.34 (garden / oasis)               | 4.24  |
| night   | 0.94 (lamplight / silver)           | 3.79  |

Before, every family's page on dawn and day was the same white to within a shade nobody can see
(OKLCH chroma 0.001–0.017), and two families' accents were the same gold (hue 74° and 80°). Only the
landing page's sky really changed. Afterwards the closest two families stand clearly apart in every
light, and the colour-blind eyes are checked as well (below).

Day stays the hardest light. Its paper is so bright that sRGB holds almost no colour there: at
OKLCH L 0.975 a blue or a rose can carry chroma of only about 0.012, a yellow-green about 0.07. So on
day paper a family is told by its ink, its accent and its strokes as much as by its page, and the
check that matters there is the *identity* one: page, surface, accent and stroke together.

## What changed

- **Families are now specified, not picked.** `scripts/colour-families.mjs` says, for each family and
  light, the page's lightness, chroma and hue, the hue and strength of its ink, accent, stroke, sky
  and lamp light, and the metal its Qur'anic letters shine in. Every colour that carries text is
  solved for contrast: its lightness moves, its hue and chroma stay, until it reads.
- **The grounds were placed by search, then drawn back by hand.** A search pushed every pair of
  families apart for all four eyes at once (typical, deutan, protan, tritan) inside bounds that keep
  each light's character: dawn L 0.928–0.952, day 0.96–0.98 (always the brightest paper), evening
  0.20–0.266, night 0.125–0.185. Left alone, the search reaches for loud colours, so chroma was
  capped (dawn ≤ ~0.05, day ≤ ~0.045, dark ≤ ~0.075) around the hand design.
- **Three new families**, chosen to fill the hue circle where nothing was: Vermilion (orange-red),
  Amethyst (violet) and Peridot (yellow-green). The nine now sit around the circle: rose 8°,
  vermilion 35°, lamplight 75°, peridot 112°, garden 155°, oasis 198°, royal 262°, amethyst 310°,
  and silver without a hue.
- **Each family's accent has its own hue.** Royal's accent on paper is lapis blue, with gold kept for
  its strokes and for the Qur'an on the dark; rosewood dropped its copper, which collided with
  vermilion, for a crimson that pales to rose; garden's olive went to Peridot and garden took
  malachite.
- **The lamp's light in the landing page takes the family's colour.** Every coloured layer of
  `LampSky` is restated inside `@supports (color: oklch(from red l c h))`, turned round the hue
  circle by `--mk-sky-h` and scaled by `--mk-sky-c`. Lamplight turns by nothing; browsers without
  relative colour see the sky as drawn. It is paint, done once on a change, so nothing that moves is
  recoloured (the compositor-only rule stands). The embers carry their colours as custom properties
  (`.ember`) for the same reason.
- **The Qur'an's letters stay ink, gold or silver.** The landing page's ayah shines on paper in the
  family's dark ink with a sheen of its metal, never in its own colour: colour in a muṣḥaf was for the
  marks, never the body of the text.
- **Meaning colours follow the deeper grounds.** The scholars' ten colours and weak / right / nearly
  were checked only on Lamplight's paper. A family now restates any that would fall below 4.5:1 on its
  page or surface, darker only as much as it needs. The colour-vision sets were re-placed to clear
  4.5:1 on every new ground while staying further apart than before.

## Reviewed

An independent review of the contact sheets (every family in every light, phone width) led to ten
changes, all kept inside the checks: Peridot's dawn and day papers calmed (they read as highlighter
and chartreuse), Garden's day paper brought inside sRGB (its green channel was clipped), paper cards
capped at the page's chroma + 0.014, Amethyst's and Rosewood's Qur'anic ink on paper moved from violet
and wine to an indigo-black and an iron-gall brown-black, Royal's paper accent held at lapis (266°)
rather than periwinkle, Vermilion's night turned colder than its evening, Peridot's evening warmed
from olive to brass, Royal's night made less saturated so its gold letters don't shimmer, and
Oasis's Qur'an on the dark made silver rather than mint. Left as found: Rosewood's evening is a
little cooler in hue than its night, because swapping them broke colour-blind separation.

## Checks (`npm run check:colours`)

For every family in every light: ink ≥ 7 (AAA) on page and surface, the Qur'an ≥ 7, accent ≥ 4.5 (the
solver aims at 5), muted text ≥ 4.5, hero ink ≥ 7, tajweed ≥ 3. Then how far apart the families
stand, least pair, for typical vision and, at 0.6 of the floor, for each colour-blind eye:

| light   | page | identity (page, surface, accent, stroke) | accent alone |
|---------|------|------------------------------------------|--------------|
| dawn    | 2.5  | 9                                        | 8            |
| day     | 1.5  | 9                                        | 8            |
| evening | 4    | 9                                        | —            |
| night   | 2.5  | 9                                        | —            |

The accent alone is held to 0.3 of its floor for colour-blind eyes: on paper every accent is a dark
ink between L 0.37 and 0.55, and a dichromat folds their hues together. The identity check carries
the rest. On the dark grounds, accents are not checked alone, because Royal's gold on navy is meant to
be Lamplight's gold: the ground tells them apart.

## Sources

Colour science
- CSS Color 4, §14.2, the JND in OKLab (0.02): https://www.w3.org/TR/css-color-4/
- Successive vs simultaneous colour discrimination, *Kogaku* 11(6): https://www.jstage.jst.go.jp/article/kogaku1972/11/6/11_6_600/_article/-char/en
- Machado, Oliveira & Fernandes (2009), simulation of colour-vision deficiency (as in `colour-math.mjs`).
- Material Color Utilities, tonal palettes (neutral and neutral-variant chroma): https://github.com/material-foundation/material-color-utilities
- Reading grounds measured for comparison: Apple Books sepia #f8f1e3 (OKLCH C 0.020), Kindle sepia
  #fbf0d9 (0.032), Solarized base3 #fdf6e3 (0.026), Gruvbox light #fbf1c7 (0.055, the practical upper
  bound); dark: Catppuccin Mocha (0.030), Solarized base03 (0.049).
- Hunt effect (dark colours look less colourful, so dark grounds carry more chroma than paper):
  https://en.wikipedia.org/wiki/Hunt_effect_(color)

Manuscript colour
- Knipe et al. 2018, pigments of Ilkhanid, Timurid and Safavid manuscripts, *Heritage Science*:
  https://heritagesciencejournal.springeropen.com/counter/pdf/10.1186/s40494-018-0217-y
- The Blue Qur'an (indigo vellum, gold letters): https://collections.agakhanmuseum.org/collection/artifact/two-folios-from-a-manuscript-known-as-the-blue-qur-an- and https://www.metmuseum.org/toah/works-of-art/2004.88
- Early Kufic on parchment, red vowel dots: https://metmuseum.org/toah/works-of-art/62.152.2
- Coloured vocalisation in Maghribi Qur'ans (Bursi, after Dutton): https://zenodo.org/records/3989900/files/Bursi_Connecting_the_Dots_preprint.pdf
- Mamluk illumination (lapis, gold, lac pinks): https://smarthistory.org/illumination-quran
- Ottoman tezhip: https://www.sakipsabancimuzesi.org/en/exhibitions-and-events/exhibition/61/46

No colorimetric measurements of Qur'an pigments themselves were found; the pigment colours used as
starting points are estimates of how each looks on the page today.

Avoided on purpose: "saffron" as a name (a political colour in South Asia); the black and gold of the
kiswah; national-flag sets; the Qur'an's letters in red, pink or violet.

## Open

- Day is gamut-bound: its least page distance (1.6) is above the floor but below the other lights.
  If a family is ever added, day is where it will be hardest to place; check `apart` there first.
- The welcome's WebGL scene and Horizons keep their own light, not the family's.
