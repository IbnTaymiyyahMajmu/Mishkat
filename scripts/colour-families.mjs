/**
 * The reader's colour families, stated as intent and worked out into colours.
 *
 * A family used to be a list of hand-picked hex colours for each light, and the
 * lists had drifted together: on dawn and day paper every family's page was
 * the same white to within a shade the eye cannot see (0.5 to 0.9 apart in
 * OKLab ×100, where 2 is the least difference anyone can see and twice that is
 * needed to notice a change seen one after the other, as a change of family
 * is), and on night several were the same black. So the families are now said
 * as what they are — the hue each is seen in, how strongly, at what lightness
 * for each light — and every colour that carries text is solved for, not
 * chosen: lightness is moved, hue and chroma kept, until the contrast it needs
 * is met. build-colours.mjs checks the result: contrast, and how far apart the
 * families stand, as a reader with typical colour vision sees them and as the
 * three colour-blind eyes do.
 *
 * How far apart, and why so far. The grounds were placed with a search that
 * pushed every pair apart in all four eyes at once, and then drawn back by
 * hand where the search reached for colours too loud to read on: a family is
 * a tint of the page, not a coloured page. The paper lights hold the least
 * colour, because sRGB holds little that bright — at the lightness of day's
 * paper, a blue or a rose can carry a third of the colour a yellow can — so
 * on paper a family is also told by its ink, its accent and its sky.
 *
 * Where the colours come from (docs/COLOUR-FAMILIES.md has the sources):
 *   royal      the lapis and burnished gold of a Mamluk muṣḥaf, and the navy
 *              of the Blue Qur'an's indigo vellum, its letters in gold
 *   garden     malachite green with shell gold, the green of Timurid and
 *              Safavid illumination
 *   oasis      Safavid turquoise, with the sand it is set in
 *   rosewood   Ottoman lac — a crimson that pales to the pink of the tezhip
 *              flowers — on cream
 *   silver     the silver of illumination, tarnished and bright, on graphite
 *   vermilion  early Kufic on parchment: brown iron-gall ink, buff vellum, and
 *              the red dots that marked the vowels
 *   amethyst   the violet of lac over lapis, and the glass (zujājah) of an-Nūr
 *              24:35, through which the lamp shines
 *   peridot    the yellow-green of orpiment over indigo, the commonest green of
 *              thirteenth- and fourteenth-century illumination, and of the oil
 *              in the same ayah that "would almost glow"
 *
 * The Qur'an's own letters stay in ink, gold or silver, as they were written:
 * colour was for the marks — the vowels, the hamzah, the ayah's end — and never
 * for the body of the text, so no family writes the Qur'an in red, pink or
 * violet.
 */
import { contrast, gamma, hexToRgb, inGamut, linear, linToOklab, mix, oklabToLin, rgbToHex } from "./colour-math.mjs";

// ── colour helpers ──────────────────────────────────────────────────────────

/** OKLCH → hex, chroma reduced until it fits sRGB, so the hue is kept. */
export function ok(L, C, h) {
  let c = C;
  while (c > 0 && !inGamut(L, c, h)) c -= 0.002;
  const r = (h * Math.PI) / 180;
  return rgbToHex(gamma(oklabToLin([L, Math.max(0, c) * Math.cos(r), Math.max(0, c) * Math.sin(r)])));
}

export function lch(hex) {
  const [L, a, b] = linToOklab(linear(hexToRgb(hex)));
  return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
}

/**
 * The colour of this hue and chroma nearest to lightness `L` that reads at
 * `ratio` or better on every ground given: lightness moves away from the
 * grounds (down on paper, up on a dark ground) until it does.
 */
export function reach(L, C, h, grounds, ratio, dir) {
  let l = L;
  for (let i = 0; i < 400; i++) {
    const hex = ok(l, C, h);
    if (Math.min(...grounds.map((g) => contrast(hex, g))) >= ratio) return hex;
    l += dir * 0.0025;
    if (l <= 0.02 || l >= 0.995) break;
  }
  return ok(l, C, h);
}

const mixHue = (a, b, t) => {
  const d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
};

// ── the lights' own shapes ──────────────────────────────────────────────────

export const LIGHTS = ["dawn", "day", "evening", "night"];
export const isPaper = (light) => light === "dawn" || light === "day";

/**
 * The landing page's sky in each light, as Lamplight draws it (globals.css),
 * in OKLCH: lightness and chroma of each of the five stops, and its hue. A
 * family keeps the light's shape — where the sky is bright, where it deepens
 * — and moves its colour: each stop turns from the light's own hue towards the
 * family's by `turn`, so dawn's warm thread at the horizon and day's white
 * round the sun stay warm and white, and the sky away from them takes the
 * family.
 */
const SKY = {
  dawn: { L: [0.964, 0.923, 0.896, 0.831, 0.733], C: [0.032, 0.028, 0.02, 0.03, 0.045], h: [78, 71, 56, 258, 255], turn: [0.15, 0.45, 0.8, 1, 1] },
  day: { L: [0.987, 0.947, 0.883, 0.806, 0.748], C: [0.012, 0.022, 0.04, 0.058, 0.072], h: [96, 217, 237, 245, 247], turn: [0, 0.7, 1, 1, 1] },
  evening: { L: [0.351, 0.278, 0.229, 0.181, 0.141], C: [0.052, 0.041, 0.026, 0.016, 0.008], h: [77, 80, 74, 76, 82], turn: [1, 1, 1, 1, 1] },
  night: { L: [0.244, 0.205, 0.172, 0.134, 0.105], C: [0.02, 0.015, 0.01, 0.005, 0.005], h: [268, 267, 256, 262, 244], turn: [1, 1, 1, 1, 1] },
};

/**
 * The hue the lamp's light has in each of LampSky's four scenes, as drawn:
 * a family turns every colour of the scene by the difference between this and
 * its own light, and scales its chroma (`--mk-sky-h`, `--mk-sky-c`).
 */
export const SCENE_HUE = { dawn: 77, day: 86, evening: 82, night: 257 };

// ── the families ────────────────────────────────────────────────────────────
//
// For each family:
//   ground    [L, C, h] of the page in each light; the surface (cards, sheets)
//             is drawn from it, a step off the page and with more colour
//   ink       hue and chroma of the body text, which is tinted with the family
//   quran     the Qur'an's letters: on paper a dark ink of the family; on the
//             dark grounds a metal — gold, shell gold, silver — or a cream
//   accent    hue and chroma of the accent on paper and on the dark grounds —
//             the eyebrows, links, ayah numbers, which is to say the colour of
//             most of what is not text
//   metal     the leaf the Qur'an's letters catch the light in on the landing
//             page: gold, or silver — never the family's own colour
//   gold      the stroke: rails, rings, the tint a chosen thing takes
//   sky       [hue, chroma ×] of the landing page's sky, per light
//   glow      [hue, chroma ×] of the lamp's light in LampSky, per light

export const SPECS = {
  royal: {
    ground: { dawn: [0.9509, 0.0352, 256], day: [0.96, 0.0186, 262], evening: [0.2011, 0.0439, 270], night: [0.132, 0.05, 266] },
    ink: { paper: [262, 0.05], dark: [265, 0.022] },
    quran: { paper: [0.25, 0.09, 266], dark: [0.83, 0.115, 84] },
    metal: [84, 0.11],
    accent: { paper: [268, 0.135, 0.45], dark: [84, 0.115, 0.82], dawn: [266, 0.135, 0.45], day: [266, 0.135, 0.45], evening: [75, 0.115, 0.8582], night: [75, 0.115, 0.76] },
    gold: { paper: [80, 0.12, 0.6], dark: [82, 0.11, 0.73] },
    sky: { dawn: [258, 1.25], day: [255, 1.15], evening: [266, 1.35], night: [266, 2.6] },
    glow: { dawn: [258, 0.7], day: [80, 1], evening: [80, 1], night: [262, 1.4] },
  },
  garden: {
    ground: { dawn: [0.9316, 0.0431, 147], day: [0.976, 0.029, 151], evening: [0.2475, 0.044, 155], night: [0.1461, 0.0486, 153] },
    ink: { paper: [158, 0.045], dark: [140, 0.025] },
    quran: { paper: [0.26, 0.07, 158], dark: [0.86, 0.075, 98] },
    metal: [95, 0.1],
    accent: { paper: [156, 0.12, 0.45], dark: [158, 0.1, 0.8], dawn: [149, 0.12, 0.37], day: [158, 0.12, 0.4268], evening: [168, 0.1, 0.8383], night: [168, 0.1, 0.88] },
    gold: { paper: [98, 0.11, 0.58], dark: [98, 0.1, 0.74] },
    sky: { dawn: [150, 1.1], day: [150, 1.05], evening: [158, 1.3], night: [158, 3.2] },
    glow: { dawn: [140, 0.8], day: [110, 0.9], evening: [125, 0.9], night: [160, 1.6] },
  },
  oasis: {
    ground: { dawn: [0.9308, 0.0335, 206], day: [0.98, 0.0327, 197], evening: [0.266, 0.0451, 214], night: [0.185, 0.0399, 206] },
    ink: { paper: [212, 0.045], dark: [195, 0.022] },
    quran: { paper: [0.26, 0.065, 215], dark: [0.9, 0.015, 185] },
    metal: [80, 0.09],
    accent: { paper: [198, 0.11, 0.46], dark: [190, 0.1, 0.81], dawn: [191, 0.11, 0.4941], day: [198, 0.11, 0.521], evening: [186, 0.1, 0.7765], night: [188, 0.1, 0.8849] },
    gold: { paper: [192, 0.11, 0.6], dark: [188, 0.1, 0.74] },
    sky: { dawn: [200, 1.15], day: [205, 1.1], evening: [206, 1.2], night: [208, 3] },
    glow: { dawn: [195, 0.7], day: [195, 0.8], evening: [185, 0.8], night: [200, 1.4] },
  },
  rosewood: {
    ground: { dawn: [0.9511, 0.0419, 29], day: [0.96, 0.0214, 23], evening: [0.2012, 0.0461, -1], night: [0.125, 0.0466, 16] },
    ink: { paper: [8, 0.05], dark: [25, 0.025] },
    quran: { paper: [0.23, 0.035, 35], dark: [0.9, 0.03, 45] },
    metal: [72, 0.09],
    accent: { paper: [8, 0.14, 0.45], dark: [8, 0.085, 0.8], dawn: [10, 0.14, 0.4149], day: [18, 0.14, 0.4359], evening: [16, 0.085, 0.7705], night: [18, 0.085, 0.8404] },
    gold: { paper: [12, 0.13, 0.55], dark: [12, 0.1, 0.72] },
    sky: { dawn: [12, 1.2], day: [10, 1.05], evening: [6, 1.4], night: [8, 3.2] },
    glow: { dawn: [20, 0.8], day: [30, 0.8], evening: [25, 0.95], night: [10, 1.6] },
  },
  silver: {
    ground: { dawn: [0.9282, 0.0017, 256], day: [0.96, 0.0026, 252], evening: [0.2456, 0.0108, 258], night: [0.125, 0.0036, 266] },
    ink: { paper: [255, 0.012], dark: [255, 0.008] },
    quran: { paper: [0.22, 0.012, 255], dark: [0.94, 0.008, 250] },
    metal: [250, 0.02],
    accent: { paper: [255, 0.035, 0.43], dark: [252, 0.03, 0.82], dawn: [261, 0.035, 0.3569], day: [245, 0.035, 0.3879], evening: [251, 0.03, 0.8393], night: [261, 0.03, 0.7522] },
    gold: { paper: [255, 0.03, 0.6], dark: [252, 0.03, 0.74] },
    sky: { dawn: [255, 0.25], day: [250, 0.25], evening: [260, 0.2], night: [258, 0.6] },
    glow: { dawn: [255, 0.15], day: [250, 0.15], evening: [255, 0.12], night: [257, 0.35] },
  },
  vermilion: {
    ground: { dawn: [0.9322, 0.0382, 68], day: [0.9694, 0.0243, 71], evening: [0.2228, 0.0626, 46], night: [0.155, 0.042, 44] },
    ink: { paper: [55, 0.05], dark: [70, 0.03] },
    quran: { paper: [0.27, 0.06, 52], dark: [0.88, 0.065, 78] },
    metal: [78, 0.11],
    accent: { paper: [33, 0.17, 0.5], dark: [42, 0.13, 0.76], dawn: [24, 0.17, 0.5049], day: [31, 0.17, 0.5784], evening: [34, 0.13, 0.727], night: [33, 0.13, 0.6888] },
    gold: { paper: [36, 0.16, 0.57], dark: [42, 0.13, 0.7] },
    sky: { dawn: [55, 1.3], day: [70, 1.15], evening: [40, 1.4], night: [38, 3.4] },
    glow: { dawn: [50, 1.15], day: [60, 1.15], evening: [48, 1.2], night: [35, 1.7] },
  },
  amethyst: {
    ground: { dawn: [0.9250, 0.0457, 310], day: [0.9708, 0.0114, 319], evening: [0.2405, 0.0738, 308], night: [0.1709, 0.061, 311] },
    ink: { paper: [305, 0.05], dark: [305, 0.022] },
    quran: { paper: [0.23, 0.035, 295], dark: [0.85, 0.1, 86] },
    metal: [86, 0.1],
    accent: { paper: [312, 0.13, 0.46], dark: [310, 0.085, 0.8], dawn: [306, 0.13, 0.4307], day: [303, 0.13, 0.38], evening: [310, 0.085, 0.88], night: [300, 0.085, 0.724] },
    gold: { paper: [310, 0.12, 0.58], dark: [310, 0.09, 0.72] },
    sky: { dawn: [312, 1.3], day: [310, 1.1], evening: [303, 1.45], night: [304, 3.6] },
    glow: { dawn: [320, 0.8], day: [320, 0.75], evening: [315, 0.85], night: [300, 1.6] },
  },
  peridot: {
    ground: { dawn: [0.948, 0.048, 114], day: [0.972, 0.04, 116], evening: [0.258, 0.048, 100], night: [0.185, 0.0259, 108] },
    ink: { paper: [118, 0.045], dark: [105, 0.028] },
    quran: { paper: [0.26, 0.06, 118], dark: [0.87, 0.1, 96] },
    metal: [95, 0.11],
    accent: { paper: [125, 0.12, 0.46], dark: [112, 0.12, 0.83], dawn: [134, 0.12, 0.4606], day: [135, 0.12, 0.5365], evening: [104, 0.12, 0.9022], night: [122, 0.12, 0.75] },
    gold: { paper: [112, 0.13, 0.62], dark: [108, 0.12, 0.76] },
    sky: { dawn: [108, 1.3], day: [112, 1.15], evening: [110, 1.3], night: [112, 3] },
    glow: { dawn: [105, 1.05], day: [105, 1.1], evening: [100, 1.05], night: [112, 1.5] },
  },
};

/** The order the families are offered in after the site's own. */
export const FAMILY_ORDER = ["royal", "garden", "oasis", "rosewood", "silver", "vermilion", "amethyst", "peridot"];

// ── working a family out ────────────────────────────────────────────────────

function deriveLight(spec, light) {
  const paper = isPaper(light);
  const [gL, gC, gH] = spec.ground[light];
  const page = ok(gL, gC, gH);
  // The surface — cards, sheets, the bar — a step off the page, carrying more
  // of the family than the page does, as a raised surface does in Material's
  // tonal elevation.
  const surface = paper ? ok(gL - 0.02, Math.min(gC * 1.55, gC + 0.014), gH) : ok(gL + 0.04, gC * 1.25, gH);
  const neutral100 = paper ? ok(Math.min(0.985, gL + 0.018), gC * 0.6, gH) : ok(gL + 0.028, gC * 1.1, gH);
  const grounds = [page, surface];

  const [iH, iC] = paper ? spec.ink.paper : spec.ink.dark;
  let ink = paper ? reach(0.25, iC, iH, grounds, 11, -1) : reach(0.9, iC, iH, grounds, 11, 1);
  // Muted text is the ink at 62% over the page (--muted-62) and must still
  // read at 4.5:1, so the ink is taken further from the page until it does.
  for (let l = lch(ink)[0]; contrast(mix(ink, page, 0.62), page) < 4.6 && l > 0.02 && l < 0.995; ) {
    l += paper ? -0.005 : 0.005;
    ink = ok(l, iC, iH);
  }
  const q = paper ? spec.quran.paper : spec.quran.dark;
  const quran = reach(q[0], q[1], q[2], grounds, paper ? 11 : 8, paper ? -1 : 1);

  const [aH, aC, aL] = spec.accent[light] ?? (paper ? spec.accent.paper : spec.accent.dark);
  // Accent text clears AA with room to spare (5:1), on the page and on surface.
  const deeper = reach(aL, aC, aH, grounds, 5, paper ? -1 : 1);
  const [, dC] = lch(deeper);
  const dL = lch(deeper)[0];
  const deep = paper ? ok(dL + 0.06, dC * 1.05, aH) : ok(dL - 0.035, dC * 1.05, aH);
  const pale = paper ? ok(dL + 0.03, dC, aH) : ok(Math.min(0.92, dL + 0.03), dC * 0.9, aH);
  const [sH, sC, sL] = paper ? spec.gold.paper : spec.gold.dark;
  // The stroke is a mark, not a word: 3:1 is what a line needs (WCAG 1.4.11).
  const gold = reach(sL, sC, sH, [page], 3, paper ? -1 : 1);

  const accent100 = paper ? ok(gL - 0.02, Math.max(0.035, gC * 1.6), aH) : ok(gL + 0.05, 0.045, aH);
  const accent800 = paper ? reach(0.38, aC * 0.75, aH, [accent100], 7, -1) : reach(0.88, aC * 0.6, aH, [accent100], 7, 1);
  const neutral800 = paper ? ok(0.36, iC * 0.8, iH) : ok(0.86, iC * 0.9, iH);
  const markInk = paper ? ok(0.26, aC * 0.5, aH) : ok(0.975, 0.025, aH);

  // The landing page's sky: the light's own shape, in the family's colour.
  const shape = SKY[light];
  const [skyH, skyC] = spec.sky[light];
  const sky = shape.L.map((L, i) => ok(L, shape.C[i] * (shape.turn[i] ? skyC : 1), mixHue(shape.h[i], skyH, shape.turn[i])));
  const heroGround = paper ? ok(Math.min(0.975, gL + 0.01), gC * 1.1, gH) : ok(gL - 0.005, gC * 1.1, gH);
  const heroInk = paper ? reach(0.27, iC * 0.8, iH, [heroGround, sky[0], sky[2]], 9, -1) : reach(0.94, 0.018, iH, [heroGround, sky[0]], 9, 1);
  const kicker = paper ? reach(aL - 0.04, aC, aH, [heroGround, sky[0], sky[1]], 5, -1) : reach(aL, aC * 0.85, aH, [heroGround, sky[0], sky[1]], 5, 1);

  // The gold leaf the home ayah is painted through. On paper it is the
  // family's dark ink with a sheen of its metal; on a dark ground, the metal
  // the Qur'an is written in there, catching the light.
  const [qL, qC, qH] = lch(quran);
  const shine = paper
    ? [ok(qL + 0.04, qC, qH), ok(qL + 0.1, qC * 1.1, qH), ok(qL + 0.19, spec.metal[1], spec.metal[0]), ok(qL + 0.1, qC * 1.1, qH), ok(qL + 0.03, qC, qH), ok(qL + 0.07, qC, qH)]
    : [ok(qL - 0.17, qC * 1.05, qH), ok(qL - 0.05, qC, qH), ok(Math.min(0.97, qL + 0.1), qC * 0.45, qH), ok(qL - 0.05, qC, qH), ok(qL - 0.17, qC * 1.05, qH), ok(qL - 0.1, qC, qH)];

  const [glowH, glowC] = spec.glow[light];
  const skyTurn = Math.round(((glowH - SCENE_HUE[light] + 540) % 360) - 180);

  return {
    paper: page, surface, ink, quran, gold, deep, deeper, pale,
    accent100, accent800, neutral100, neutral800, markInk,
    sky, heroInk, kicker, heroGround, shine,
    skyH: skyTurn, skyC: glowC,
  };
}

/** One family in one light, for the search that tuned the specs. */
export const deriveLightForTuning = deriveLight;

/** Every family worked out into the colours of each light. */
export function deriveFamilies() {
  const out = {};
  for (const id of FAMILY_ORDER) {
    out[id] = {};
    for (const light of LIGHTS) out[id][light] = deriveLight(SPECS[id], light);
  }
  return out;
}
